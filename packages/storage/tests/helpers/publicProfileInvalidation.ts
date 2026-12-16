import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { TestContext } from 'node:test';
import { getAchievementDefinitions } from '@gredice/js/achievements';
import {
    accountAchievements,
    accountUsers,
    createAccount,
    getPublicGardenCard,
    getUser,
    getUserAchievementLeaderboard,
    publicProfileDataTables,
    publicProfileTables,
    publicReadCached,
    touchTemporaryUserActivity,
    updateGarden,
    updateUser,
    users,
} from '@gredice/storage';
import { eq, inArray, sql } from 'drizzle-orm';
import { publicWriteFence } from '../../src/cache/publicReadCache';
import { profileBucket } from '../../src/cache/publicUserScopes';
import { createTestDb } from '../testDb';
import { createTestGarden, ensureFarmId } from './testHelpers';

// Use the cache suite's active PostgreSQL guard and both real Redis witnesses.
export async function checkProfileInvalidation(
    t: TestContext,
    stores: { state: { unavailable: boolean } }[],
) {
    const db = createTestDb();
    const id = randomUUID();
    let other = randomUUID();
    while (profileBucket(other) === profileBucket(id)) other = randomUUID();
    const guest = randomUUID();
    const accountId = await createAccount();
    const gardenId = await createTestGarden({
        accountId,
        farmId: await ensureFarmId(),
    });
    await updateGarden({ id: gardenId, isPublic: true });
    await db.insert(users).values(
        [id, other, guest].map((userId) => ({
            id: userId,
            displayName: 'Ana',
            userName: userId,
            role: 'user',
            isTemporary: userId === guest,
            createdAt: new Date('1900-01-01'),
        })),
    );
    await db.insert(accountUsers).values({ accountId, userId: id });
    await db
        .insert(accountAchievements)
        .values(
            getAchievementDefinitions().map(({ key }) => ({
                accountId,
                achievementKey: key,
                status: 'approved' as const,
            })),
        )
        .onConflictDoUpdate({
            target: [
                accountAchievements.accountId,
                accountAchievements.achievementKey,
            ],
            set: { status: 'approved' },
        });
    t.after(async () => {
        for (const store of stores) store.state.unavailable = false;
        await db
            .delete(accountAchievements)
            .where(eq(accountAchievements.accountId, accountId));
        await db
            .delete(accountUsers)
            .where(eq(accountUsers.accountId, accountId));
        await db.delete(users).where(inArray(users.id, [id, other, guest]));
        await updateGarden({ id: gardenId, isPublic: false });
    });

    const profile = (userId: string, version = 3) =>
        publicReadCached(
            `profile:v${version}:${userId}`,
            async () => (await getUser(userId))?.displayName,
            version === 3 ? publicProfileDataTables : publicProfileTables,
        );
    const leaders = () =>
        publicReadCached(
            'users:public-leaderboard:v1',
            async () =>
                (await getUserAchievementLeaderboard()).find(
                    (user) => user.id === id,
                )?.displayName,
            publicProfileTables,
        );
    const owner = async () =>
        (await getPublicGardenCard(gardenId))?.owner?.displayName;
    const all = () =>
        Promise.all([
            profile(id),
            profile(other),
            profile(id, 1),
            leaders(),
            owner(),
        ]);
    assert.deepEqual(await all(), Array(5).fill('Ana'));
    const reads = t.mock.method(db._.session, 'prepareQuery');
    assert.equal(
        await touchTemporaryUserActivity(guest, { force: true }),
        true,
    );
    assert.equal(await touchTemporaryUserActivity(guest), false);
    await updateUser({ id, birthdayDay: 4, whatsNewPopupDisabled: true });
    await updateUser({ id: randomUUID(), displayName: 'Missing' });
    reads.mock.resetCalls();
    assert.deepEqual(await all(), Array(5).fill('Ana'));
    assert.equal(
        reads.mock.callCount(),
        0,
        'private and zero-row writes keep all reads warm',
    );

    await updateUser({ id, displayName: 'Maja', birthdayDay: 5 });
    reads.mock.resetCalls();
    assert.equal(await profile(other), 'Ana');
    assert.equal(reads.mock.callCount(), 0, 'unrelated profile stays warm');
    assert.deepEqual(await all(), ['Maja', 'Ana', 'Maja', 'Maja', 'Maja']);
    await assert.rejects(
        updateUser({
            id,
            displayName: 'Invalid',
            birthdayDay: 99999,
        }).execute(),
    );
    reads.mock.resetCalls();
    assert.deepEqual(await all(), ['Maja', 'Ana', 'Maja', 'Maja', 'Maja']);
    assert.equal(
        reads.mock.callCount(),
        0,
        'rolled-back standalone update releases its mark',
    );

    // A broad writer (including a legacy writer) can overlap the scoped
    // update. Its UUID must survive the subsequent scoped completion.
    const legacy = publicWriteFence();
    await legacy.before(['users']);
    await db.execute(
        sql`update "users" set "display_name" = ${'Iva'} where "users"."id" = ${other}`,
    );
    await updateUser({ id, displayName: 'Petra' });
    reads.mock.resetCalls();
    assert.equal(await profile(id), 'Petra');
    assert.ok(reads.mock.callCount() > 0);
    await legacy.finish();
    assert.equal(await profile(other), 'Iva');
    assert.equal(await profile(id), 'Petra');

    await assert.rejects(
        db.transaction(async (tx) => {
            await tx
                .update(users)
                .set({ displayName: 'Rollback' })
                .where(eq(users.id, id));
            await tx.transaction(async (nested) => {
                await nested.execute(
                    sql`update users set display_name = 'Rollback' where id = ${other}`,
                );
            });
            assert.equal(await profile(id), 'Petra');
            throw new Error('rollback profile');
        }),
        /rollback profile/,
    );
    assert.equal(await profile(id), 'Petra');
    assert.equal(await profile(other), 'Iva');

    // Race a cold fill against two commits. Neither bucket may be lost,
    // and a late fill must not overwrite the updated profile.
    const raced = (read: () => Promise<string>) =>
        publicReadCached(`profile:v3:${id}`, read, publicProfileDataTables, 60);
    const started = Promise.withResolvers<void>();
    const resume = Promise.withResolvers<void>();
    const fill = raced(async () => {
        started.resolve();
        await resume.promise;
        return 'stale';
    });
    await started.promise;
    await Promise.all([
        updateUser({ id, displayName: 'Lucija' }),
        updateUser({ id: other, displayName: 'Marija' }),
    ]);
    resume.resolve();
    await fill;
    assert.equal(await raced(async () => 'fresh'), 'fresh');
    assert.equal(await profile(id), 'Lucija');
    assert.equal(await profile(other), 'Marija');

    for (const [index, store] of stores.entries()) {
        store.state.unavailable = true;
        await updateUser({ id, displayName: `Name ${index}` });
        assert.equal(await profile(id), `Name ${index}`);
        store.state.unavailable = false;
        assert.equal(await profile(id), `Name ${index}`);
        assert.equal(await owner(), `Name ${index}`);
    }
    for (const store of stores) store.state.unavailable = true;
    await assert.rejects(
        touchTemporaryUserActivity(guest, { force: true }),
        /active cache fence/,
    );
    await assert.rejects(
        updateUser({ id, displayName: 'Blocked' }).execute(),
        /active cache fence/,
    );
    for (const store of stores) store.state.unavailable = false;
    assert.equal((await getUser(id))?.displayName, 'Name 1');
    await db.delete(accountUsers).where(eq(accountUsers.userId, id));
    assert.equal(await owner(), undefined);
    await db.delete(users).where(eq(users.id, id));
    assert.equal(await profile(id), undefined);
}
