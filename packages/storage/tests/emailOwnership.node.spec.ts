import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { setTimeout } from 'node:timers/promises';
import { eq, sql } from 'drizzle-orm';
import { createEmailMessageLog, deleteAccountWithDependencies } from '../src';
import { accounts, accountUsers, emailMessages, users } from '../src/schema';
import { createTestDb } from './testDb';

test('late account email cannot recreate logs after deletion or address reuse', async () => {
    const db = createTestDb();
    const userId = randomUUID();
    const accountId = randomUUID();
    const address = `${randomUUID()}@example.test`;
    const subject = randomUUID();
    await db
        .insert(users)
        .values({ id: userId, userName: address, role: 'user' });
    await db.insert(accounts).values({ id: accountId });
    await db.insert(accountUsers).values({ accountId, userId });

    const message = {
        fromAddress: 'sender@example.test',
        subject,
        messageType: 'account',
        recipients: { to: [{ address }] },
    };
    const mail = [
        {
            templateName: 'account-delete-confirmation',
            metadata: { accountId },
        },
        { templateName: 'account-invitation', metadata: { accountId } },
        { templateName: 'account-email-verify', metadata: { userId } },
        { templateName: 'account-reset-password', metadata: { userId } },
        { templateName: 'account-welcome', metadata: { userId } },
    ];
    const logs = () =>
        db.query.emailMessages.findMany({
            where: eq(emailMessages.subject, subject),
        });

    for (const item of mail)
        await createEmailMessageLog({ ...message, ...item });
    assert.equal((await logs()).length, mail.length);
    await deleteAccountWithDependencies(accountId, userId);
    assert.deepEqual(await logs(), []);

    const newId = randomUUID();
    await db
        .insert(users)
        .values({ id: newId, userName: address, role: 'user' });
    for (const item of mail) {
        await assert.rejects(
            createEmailMessageLog({ ...message, ...item }),
            /account was not found|owner no longer exists/,
        );
    }
    assert.deepEqual(await logs(), []);
    const fresh = await createEmailMessageLog({
        ...message,
        templateName: 'account-email-verify',
        metadata: { userId: newId },
    });
    assert.deepEqual(await logs(), [fresh]);
});

test('account and login mail wait for an in-flight deletion before logging', {
    skip:
        process.env.GREDICE_TEST_DB_PROVIDER === 'pglite' &&
        'Requires independent database connections',
}, async () => {
    const db = createTestDb();
    const accountId = randomUUID();
    const userId = randomUUID();
    const address = `${randomUUID()}@example.test`;
    const message = {
        fromAddress: 'sender@example.test',
        subject: randomUUID(),
        messageType: 'account',
        recipients: { to: [{ address }] },
    };
    await db.insert(accounts).values({ id: accountId });
    await db
        .insert(users)
        .values({ id: userId, userName: address, role: 'user' });
    const { pending } = await db.transaction(async (tx) => {
        await tx.delete(accounts).where(eq(accounts.id, accountId));
        await tx.delete(users).where(eq(users.id, userId));
        const pending = Promise.allSettled([
            createEmailMessageLog({
                ...message,
                templateName: 'account-delete-confirmation',
                metadata: { accountId },
            }),
            createEmailMessageLog({
                ...message,
                templateName: 'account-reset-password',
                metadata: { userId },
            }),
        ]);
        const deadline = Date.now() + 5000;
        while (Date.now() < deadline) {
            const { rows } = await tx.execute<{ waiting: boolean }>(sql`
                select count(distinct pid) = 2 as waiting from pg_locks
                where not granted and pg_backend_pid() = any(pg_blocking_pids(pid))
            `);
            if (rows[0].waiting) return { pending };
            await setTimeout(10);
        }
        assert.fail('Expected both email inserts to wait for deletion');
    });
    for (const result of await pending) assert.equal(result.status, 'rejected');
    assert.deepEqual(
        await db.query.emailMessages.findMany({
            where: eq(emailMessages.subject, message.subject),
        }),
        [],
    );
});
