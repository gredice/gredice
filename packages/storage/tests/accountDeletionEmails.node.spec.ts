import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { eq } from 'drizzle-orm';
import {
    type CreateEmailMessageLog,
    createEmailMessageLog,
    createOrUpdateUserWithOauth,
    deleteAccountWithDependencies,
    getAccountDeletionDetails,
    getEmailMessage,
    type OAuthUserData,
} from '../src';
import { accounts, accountUsers, userLogins, users } from '../src/schema';
import { ensureFarmId } from './helpers/testHelpers';
import { createTestDb } from './testDb';

test('a provider subject alone cannot authorize an email or follow a changed profile address', async () => {
    const db = createTestDb();
    await ensureFarmId();
    const google: OAuthUserData = {
        email: `${randomUUID()}@example.test`,
        emailVerified: true,
        providerUserId: randomUUID(),
        provider: 'google',
    };
    const { userId, loginId } = await createOrUpdateUserWithOauth(google);
    const membership = await db.query.accountUsers.findFirst({
        where: eq(accountUsers.userId, userId),
    });
    assert.ok(membership);
    const { accountId } = membership;
    async function check(available: boolean) {
        const result = await getAccountDeletionDetails(accountId, userId);
        assert.ok(result);
        if (available) {
            assert.ok('email' in result);
            assert.equal(result.email, google.email);
        } else {
            assert.ok('code' in result);
            assert.equal(result.code, 'unavailable');
        }
    }
    await check(true);
    await db.insert(userLogins).values({
        userId,
        loginType: 'facebook',
        loginId: randomUUID(),
        loginData: JSON.stringify({ isVerified: true }),
    });
    await db
        .update(userLogins)
        .set({ loginData: JSON.stringify({ isVerified: true }) })
        .where(eq(userLogins.id, loginId));
    await check(false);
    await createOrUpdateUserWithOauth(google);
    await check(true);
    await createOrUpdateUserWithOauth({ ...google, emailVerified: false });
    await check(false);
    await createOrUpdateUserWithOauth(google);
    await db
        .update(users)
        .set({ userName: 'changed@example.test' })
        .where(eq(users.id, userId));
    await check(false);
    await createOrUpdateUserWithOauth(google);
    await check(false);
    await db
        .update(users)
        .set({ userName: google.email })
        .where(eq(users.id, userId));
    await check(false);
    await db.insert(userLogins).values({
        userId,
        loginType: 'password',
        loginId: google.email,
        loginData: JSON.stringify({ isVerified: true }),
    });
    await check(true);
});

test('deletion removes only owned account mail and waits for the last membership to remove login mail', async () => {
    const db = createTestDb();
    const userId = randomUUID();
    const first = randomUUID();
    const last = randomUUID();
    const email = `${userId}@example.test`;
    const unrelated = `${randomUUID()}@example.test`;
    await db
        .insert(users)
        .values({ id: userId, userName: unrelated, role: 'user' });
    await db.insert(accounts).values([{ id: first }, { id: last }]);
    await db.insert(accountUsers).values([
        { userId, accountId: first },
        { userId, accountId: last },
    ]);
    await db.insert(userLogins).values([
        {
            userId,
            loginType: 'password',
            loginId: email,
            loginData: JSON.stringify({ isVerified: true }),
        },
        {
            userId,
            loginType: 'password',
            loginId: unrelated,
            loginData: JSON.stringify({ isVerified: false }),
        },
    ]);
    const recipients = { to: [{ address: email.toUpperCase() }] };
    async function log(values: Partial<CreateEmailMessageLog>) {
        return createEmailMessageLog({
            fromAddress: 'sender@example.test',
            subject: 'Test',
            status: 'sent',
            messageType: 'account',
            recipients,
            htmlBody: '<p>Legacy HTML</p>',
            textBody: 'Legacy message',
            ...values,
        });
    }

    const confirmation = await log({
        templateName: 'account-delete-confirmation',
        metadata: { accountId: first },
    });
    const personal = [
        await log({ metadata: { accountId: last } }),
        await log({ metadata: { userId } }),
        await log({ templateName: 'account-email-verify' }),
        await log({
            templateName: 'account-reset-password',
            messageType: null,
        }),
        await log({ templateName: 'account-welcome' }),
        await log({ messageType: 'notifications' }),
    ];
    const protectedLogs = [
        await log({ metadata: { accountId: randomUUID() } }),
        await log({ metadata: { userId: randomUUID() } }),
        await log({ recipients: { to: [{ address: unrelated }] } }),
        await log({
            recipients: { ...recipients, cc: [{ address: unrelated }] },
        }),
        await log({ messageType: 'commerce', metadata: { accountId: first } }),
        await log({
            metadata: { outboxKind: 'order_confirmation', accountId: last },
        }),
        await log({ messageType: 'admin-manual' }),
        await log({ provider: 'unrelated' }),
    ];

    await deleteAccountWithDependencies(first, userId);
    assert.equal(await getEmailMessage(confirmation.id), undefined);
    for (const row of personal)
        assert.deepEqual(await getEmailMessage(row.id), row);

    await deleteAccountWithDependencies(last, userId);
    for (const row of personal)
        assert.equal(await getEmailMessage(row.id), undefined);
    for (const row of protectedLogs)
        assert.deepEqual(await getEmailMessage(row.id), row);
});
