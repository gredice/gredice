import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { setTimeout } from 'node:timers/promises';
import { eq, inArray, sql } from 'drizzle-orm';
import {
    cleanupInactiveTemporaryAccounts,
    createAccount,
    createRefreshToken,
    createTemporaryUserAndAccount,
    deleteInactiveTemporaryAccount,
    getRefreshTokenUserId,
    getUser,
} from '../src';
import { accountUsers, farmUsers, users } from '../src/schema';
import { ensureFarmId } from './helpers/testHelpers';
import { createTestDb } from './testDb';

// Keep the cutoff before ordinary fixtures from other storage specs.
const now = new Date('2002-01-01T00:00:00Z');
const stale = new Date('2000-01-01T00:00:00Z');
const cutoff = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

async function candidate(withAccount: boolean) {
    const db = createTestDb();
    const temporary = withAccount
        ? await createTemporaryUserAndAccount()
        : undefined;
    const userId = temporary?.userId ?? randomUUID();
    if (temporary) {
        await db
            .update(users)
            .set({ lastActiveAt: stale })
            .where(eq(users.id, userId));
    } else {
        await db.insert(users).values({
            id: userId,
            role: 'user',
            userName: userId,
            isTemporary: true,
            lastActiveAt: stale,
        });
    }
    const token = await createRefreshToken(userId);
    return { userId, accountId: temporary?.accountId, token };
}

test('cleanup waits for a concurrent promotion or activity touch and skips stale candidates', {
    skip:
        process.env.GREDICE_TEST_DB_PROVIDER === 'pglite' &&
        'Requires independent database connections',
}, async () => {
    const db = createTestDb();
    await ensureFarmId();
    const promoted = [await candidate(true), await candidate(false)];
    const reactivated = [await candidate(true), await candidate(false)];
    const all = [...promoted, ...reactivated];

    // All four changes are uncommitted during the candidate scan. Wait until
    // cleanup has taken that snapshot and is waiting on this transaction.
    const { pending } = await db.transaction(async (tx) => {
        await tx
            .update(users)
            .set({ isTemporary: false })
            .where(
                inArray(
                    users.id,
                    promoted.map((c) => c.userId),
                ),
            );
        await tx
            .update(users)
            .set({ lastActiveAt: cutoff })
            .where(
                inArray(
                    users.id,
                    reactivated.map((c) => c.userId),
                ),
            );
        const pending = cleanupInactiveTemporaryAccounts({ now });
        const deadline = Date.now() + 5000;
        while (Date.now() < deadline) {
            const { rows } = await tx.execute<{ waiting: boolean }>(sql`
                select exists (
                    select from pg_locks
                    where not granted and pg_backend_pid() = any(pg_blocking_pids(pid))
                ) as waiting
            `);
            if (rows[0].waiting) return { pending };
            await setTimeout(10);
        }
        assert.fail('Cleanup never waited on the candidate lock');
    });
    const report = await pending;
    assert.deepEqual(report, {
        checkedUsers: 4,
        cutoff,
        deletedUsers: 0,
        deletedAccounts: 0,
        failedUserIds: [],
    });
    for (const { userId, accountId, token } of all) {
        assert.equal((await getRefreshTokenUserId(token))?.userId, userId);
        assert.equal(
            (await getUser(userId))?.accounts[0]?.accountId,
            accountId,
        );
    }

    await db
        .update(users)
        .set({ isTemporary: true, lastActiveAt: stale })
        .where(
            inArray(
                users.id,
                all.map((c) => c.userId),
            ),
        );
    for (const { userId, accountId } of all) {
        await deleteInactiveTemporaryAccount(userId, cutoff, accountId);
    }
});

test('an unassigned candidate who joined an account retains the new membership and login', async () => {
    const db = createTestDb();
    const { userId, token } = await candidate(false);
    const accountId = await createAccount();
    await db.insert(accountUsers).values({ accountId, userId });
    assert.equal(
        await deleteInactiveTemporaryAccount(userId, cutoff),
        undefined,
    );
    assert.equal((await getRefreshTokenUserId(token))?.userId, userId);
    assert.equal((await getUser(userId))?.accounts[0]?.accountId, accountId);
    assert.deepEqual(
        await deleteInactiveTemporaryAccount(userId, cutoff, accountId),
        { deletedUser: true },
    );
});

test('two cleanup workers count each removed account and user just once', async () => {
    const db = createTestDb();
    await ensureFarmId();
    const { userId } = await candidate(true);
    const unassigned = await candidate(false);
    await db
        .insert(accountUsers)
        .values({ accountId: await createAccount(), userId });
    const [first, second] = await Promise.all([
        cleanupInactiveTemporaryAccounts({ now }),
        cleanupInactiveTemporaryAccounts({ now }),
    ]);
    assert.deepEqual([...first.failedUserIds, ...second.failedUserIds], []);
    assert.equal(first.deletedAccounts + second.deletedAccounts, 2);
    assert.equal(first.deletedUsers + second.deletedUsers, 2);
    assert.equal(await getUser(userId), undefined);
    assert.equal(await getUser(unassigned.userId), undefined);
});

test('a late dependency failure for a user without accounts preserves authentication until retry', async (t) => {
    const db = createTestDb();
    const farmId = await ensureFarmId();
    const { userId, token } = await candidate(false);
    await db.insert(farmUsers).values({ farmId, userId });
    const log = t.mock.method(console, 'error', () => {});
    const report = await cleanupInactiveTemporaryAccounts({ now });
    assert.deepEqual(report, {
        checkedUsers: 1,
        cutoff,
        deletedUsers: 0,
        deletedAccounts: 0,
        failedUserIds: [userId],
    });
    assert.equal(log.mock.callCount(), 1);
    assert.equal((await getRefreshTokenUserId(token))?.userId, userId);
    await db.delete(farmUsers).where(eq(farmUsers.userId, userId));
    const retry = await cleanupInactiveTemporaryAccounts({ now });
    assert.deepEqual(retry, {
        checkedUsers: 1,
        cutoff,
        deletedUsers: 1,
        deletedAccounts: 0,
        failedUserIds: [],
    });
    assert.equal(await getUser(userId), undefined);
});
