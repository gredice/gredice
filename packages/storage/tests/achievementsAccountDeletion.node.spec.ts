import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import {
    accountAchievements,
    accounts,
    deleteAccountWithDependencies,
    evaluateAchievements,
    events,
    fenceAccountShoppingCartsForDeletion,
    getAccount,
    getAccountAchievements,
    getSunflowersHistory,
    storage,
} from '@gredice/storage';
import { inArray } from 'drizzle-orm';
import type { PreparedQueryConfig } from 'drizzle-orm/pg-core';
import { createTestDb } from './testDb';

test('achievement evaluation skips deleted and deleting accounts and rewards a later account once', async (t) => {
    createTestDb();
    const db = storage();
    // createAccount already grants registration. Raw rows model accounts that
    // still need the registration award from the evaluator.
    const fixtureIds: string[] = [randomUUID(), randomUUID(), randomUUID()];
    await db.insert(accounts).values(fixtureIds.map((id) => ({ id })));
    t.after(async () => {
        await db
            .delete(accountAchievements)
            .where(inArray(accountAchievements.accountId, fixtureIds));
        await db.delete(events).where(inArray(events.aggregateId, fixtureIds));
        await db.delete(accounts).where(inArray(accounts.id, fixtureIds));
    });

    const session = db._.session;
    const prepareQuery = session.prepareQuery.bind(session);
    let interruptedAccounts: string[] | undefined;
    const snapshotRead = t.mock.method(
        session,
        'prepareQuery',
        <T extends PreparedQueryConfig>(
            ...args: Parameters<typeof prepareQuery>
        ) => {
            const query = prepareQuery<T>(...args);
            const fields = args[1];
            if (
                fields?.[0]?.field === accounts.id &&
                fields[1]?.field === accounts.createdAt
            ) {
                snapshotRead.mock.restore();
                const execute = query.execute.bind(query);
                t.mock.method(
                    query,
                    'execute',
                    async (values?: Record<string, unknown>) => {
                        const rows = await execute(values);
                        assert.ok(Array.isArray(rows));
                        const orderedFixtureIds = rows
                            .map((row: unknown) => {
                                assert.ok(
                                    row &&
                                        typeof row === 'object' &&
                                        'id' in row &&
                                        typeof row.id === 'string',
                                );
                                return row.id;
                            })
                            .filter((id) => fixtureIds.includes(id));
                        const [deletedId, deletingId, survivingId] =
                            orderedFixtureIds;
                        assert.ok(deletedId && deletingId && survivingId);
                        // Finish and start deletions after the evaluator read the
                        // accounts, before it creates any award. Select fixtures
                        // in the actual scan order so the final one runs later.
                        await deleteAccountWithDependencies(
                            deletedId,
                            randomUUID(),
                        );
                        assert.equal(
                            await fenceAccountShoppingCartsForDeletion(
                                deletingId,
                            ),
                            true,
                        );
                        interruptedAccounts = orderedFixtureIds;
                        return rows;
                    },
                );
            }
            return query;
        },
    );

    const result = await evaluateAchievements();
    assert.ok(result.attempts >= fixtureIds.length);
    assert.ok(result.created > 0);
    assert.ok(interruptedAccounts);
    const [deletedId, deletingId, survivingId] = interruptedAccounts;
    assert.equal(await getAccount(deletedId), undefined);
    assert.ok(await getAccount(deletingId));
    for (const id of [deletedId, deletingId]) {
        assert.deepEqual(await getAccountAchievements(id), []);
        assert.deepEqual(await getSunflowersHistory(id), []);
    }

    const awards = await getAccountAchievements(survivingId);
    assert.equal(awards.length, 1);
    const [award] = awards;
    assert.equal(award.achievementKey, 'registration');
    assert.equal(award.status, 'approved');
    assert.ok(award.rewardGrantedAt);
    const rewards = await getSunflowersHistory(survivingId);
    assert.deepEqual(
        rewards.map(({ amount, reason }) => [amount, reason]),
        [[1_000, 'achievement:registration']],
    );

    assert.equal((await evaluateAchievements()).created, 0);
    assert.deepEqual(await getAccountAchievements(survivingId), awards);
    assert.deepEqual(await getSunflowersHistory(survivingId), rewards);
    assert.deepEqual(await getAccountAchievements(deletingId), []);
});
