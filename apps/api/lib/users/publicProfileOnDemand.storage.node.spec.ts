import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { getAchievementDefinitions } from '@gredice/js/achievements';
import { userIdToPublicId } from '@gredice/js/publicId';
import {
    accountAchievements,
    accounts,
    accountUsers,
    closeStorage,
    gardens,
    publicProfileDataTables,
    publicProfileDataTtlSeconds,
    publicProfileLabelTables,
    publicProfileTables,
    publicReadCached,
    users,
} from '@gredice/storage';
import { eq } from 'drizzle-orm';
import { preparePublicCache } from '../../../../packages/storage/tests/helpers/publicCache';
import { ensureFarmId } from '../../../../packages/storage/tests/helpers/testHelpers';
import routes from '../../app/api/_handlers/usersRoutes';
import { readProfileProjection } from './publicProfileCache';

test('profile requests only fill the requested public projection', {
    skip: !process.env.GREDICE_TEST_DB_PROVIDER,
}, async (t) => {
    const fixture = await preparePublicCache(t);
    if (!fixture) return;
    t.after(closeStorage);
    const { db, main, witness } = fixture;
    const ids = Array.from({ length: 5 }, () => randomUUID());
    const accountId = randomUUID();
    const second = randomUUID();
    const createdAt = new Date('2025-11-16T13:21:02.321Z');
    await db.insert(accounts).values([{ id: accountId }, { id: second }]);
    await db.insert(users).values(
        ids.map((id) => ({
            id,
            userName: 'secret@example.test',
            displayName: 'Ana',
            role: 'user',
        })),
    );
    await db
        .insert(accountUsers)
        .values([
            ...ids.map((userId) => ({ userId, accountId, createdAt })),
            { userId: ids[0], accountId: second, createdAt },
        ]);
    const farmId = await ensureFarmId();
    const [garden] = await db
        .insert(gardens)
        .values([
            { accountId, farmId, name: 'First', isPublic: true },
            { accountId: second, farmId, name: 'Second', isPublic: true },
        ])
        .returning();
    await db.insert(accountAchievements).values([
        {
            accountId,
            achievementKey: getAchievementDefinitions()[0].key,
            status: 'approved',
            metadata: { privateNote: 'secret' },
        },
        { accountId, achievementKey: 'unrecognized', status: 'approved' },
        {
            accountId: second,
            achievementKey: getAchievementDefinitions()[1].key,
            status: 'denied',
        },
    ]);

    const read = async (id: string, status = 200) => {
        const response = await routes.getPublicByPublicIdProfile.request(
            `/public/${userIdToPublicId(id)}/profile`,
        );
        assert.equal(response.status, status);
        assert.equal(response.headers.get('cache-control'), 'no-store');
        return response.json();
    };
    const queries = t.mock.method(db._.session, 'prepareQuery');
    const measure = async (
        name: string,
        expected: number,
        run: () => Promise<unknown>,
    ) => {
        queries.mock.resetCalls();
        await run();
        assert.equal(queries.mock.callCount(), expected, name);
        t.diagnostic(`${name} SQL: ${queries.mock.callCount()}`);
    };
    const payloads = (): string[] => main.run('KEYS', '*:payload:*');
    const first = await read(ids[0]);
    assert.equal(queries.mock.callCount(), 2);
    t.diagnostic(`cold SQL: ${queries.mock.callCount()}`);
    assert.equal(first.user.achievementCount, 1);
    assert.deepEqual(
        first.gardens.map((g: { name: string }) => g.name),
        ['First'],
    );
    assert.equal(first.achievements.length, 2);
    assert.equal(payloads().length, 1);
    const [key] = payloads();
    const day = 86_400;
    const ttl = main.run('TTL', key);
    assert.ok(ttl > 7 * day - 60 && ttl <= 7 * day);
    assert.doesNotMatch(
        main.run('HGET', key, 'data'),
        /secret|accountId|userName|metadata/,
    );
    assert.deepEqual(witness.run('KEYS', '*:payload:*'), []);
    await measure('warm', 0, async () =>
        assert.deepEqual(await read(ids[0]), first),
    );
    await measure('distinct', 8, () =>
        Promise.all(ids.slice(1).map((id) => read(id))),
    );
    // Advance the fixed expiry by one day without waiting overnight.
    const remaining = main.run('TTL', key) - day;
    main.run('EXPIRE', key, String(remaining));
    await measure('next day', 0, async () =>
        assert.deepEqual(await read(ids[0]), first),
    );
    assert.ok(main.run('TTL', key) <= remaining, 'no sliding expiry');
    main.run('EXPIRE', key, '0');
    await measure('concurrent', 2, async () => {
        const results = await Promise.all(
            Array.from({ length: 8 }, () => read(ids[0])),
        );
        for (const result of results) assert.deepEqual(result, first);
    });
    for (const isPublic of [false, true]) {
        await db
            .update(gardens)
            .set({ isPublic })
            .where(eq(gardens.id, garden.id));
        await measure('visibility change', 2, async () => {
            const updated = await read(ids[0]);
            assert.deepEqual(updated.gardens, isPublic ? first.gardens : []);
        });
    }
    // Hold a cold fill across a visibility change. The waiter must probe
    // both stores again, never receive the first reader's result directly.
    main.run('DEL', key);
    const started = Promise.withResolvers<void>();
    const resume = Promise.withResolvers<void>();
    const profileKey = `profile:v3:${ids[0]}`;
    const leader = readProfileProjection(
        profileKey,
        async () => {
            started.resolve();
            await resume.promise;
            return first;
        },
        publicProfileDataTables,
        publicProfileDataTtlSeconds,
    );
    await started.promise;
    // A write marked only on the secondary leaves the primary revision
    // unchanged, so checking just the primary would accept a stale fill.
    main.unavailable = true;
    await db
        .update(gardens)
        .set({ isDeleted: true })
        .where(eq(gardens.id, garden.id));
    main.unavailable = false;
    const follower = read(ids[0]);
    await setImmediate();
    resume.resolve();
    await leader;
    assert.deepEqual((await follower).gardens, []);
    assert.deepEqual((await read(ids[0])).gardens, []);

    await db.delete(accountUsers).where(eq(accountUsers.accountId, accountId));
    const switched = await read(ids[0]);
    assert.equal(switched.user.achievementCount, 0);
    assert.equal(switched.gardens[0].name, 'Second');
    assert.equal(switched.achievements[0].status, 'denied');
    const count = payloads().length;
    await measure('unknown', 3, () =>
        Promise.all(Array.from({ length: 3 }, () => read(randomUUID(), 404))),
    );
    assert.equal(payloads().length, count);
    await measure('malformed ID', 0, async () => {
        const response = await routes.getPublicByPublicIdProfile.request(
            '/public/invalid/profile',
        );
        assert.equal(response.status, 404);
        assert.equal(response.headers.get('cache-control'), 'no-store');
    });
    for (const store of [main, witness]) {
        store.unavailable = true;
        await measure('lost witness', 2, async () =>
            assert.deepEqual(await read(ids[0]), switched),
        );
        store.unavailable = false;
    }

    await db
        .delete(accountAchievements)
        .where(eq(accountAchievements.accountId, second));
    assert.deepEqual((await read(ids[0])).achievements, []);
    await db.delete(accountUsers).where(eq(accountUsers.userId, ids[0]));
    await db.delete(users).where(eq(users.id, ids[0]));
    await measure('deleted user', 2, async () => {
        await read(ids[0], 404);
        await read(ids[0], 404);
    });

    // The longer retention is opt-in. The old v3 key and all other
    // projections keep the one-day cap, even when passed a longer TTL.
    for (const [name, tables, seconds] of [
        [profileKey, publicProfileDataTables, undefined],
        [`profile:v2:${ids[1]}`, publicProfileTables, 7 * day],
        ['profile-labels:v1:1', publicProfileLabelTables, 7 * day],
        [`profile:v3:${ids[1]}`, publicProfileTables, 7 * day],
        ['users:public-leaderboard:v1', publicProfileTables, 7 * day],
    ] as const) {
        const before = new Set(payloads());
        await publicReadCached(name, async () => true, tables, seconds);
        const additions = payloads().filter((k) => !before.has(k));
        assert.equal(additions.length, 1);
        const expiry = main.run('TTL', additions[0]);
        assert.ok(expiry > day - 60 && expiry <= day);
    }
});
