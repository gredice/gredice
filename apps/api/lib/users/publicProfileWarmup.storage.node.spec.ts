import assert from 'node:assert/strict';
import { randomInt, randomUUID } from 'node:crypto';
import test from 'node:test';
import { userIdToPublicId } from '@gredice/js/publicId';
import {
    accounts,
    accountUsers,
    closeStorage,
    communityEditRequests,
    entities,
    redisFailFastClient,
    users,
} from '@gredice/storage';
import { eq } from 'drizzle-orm';
import { publicWriteFence } from '../../../../packages/storage/src/cache/publicReadCache';
import { preparePublicCache } from '../../../../packages/storage/tests/helpers/publicCache';
import routes from '../../app/api/_handlers/usersRoutes';
import { warmPopularPublicProfiles } from './publicProfileWarmup';

test('hourly misses populate the exact anonymous profile and label entries across deployments', {
    skip: !process.env.GREDICE_TEST_DB_RUN_MARKER,
}, async (t) => {
    const env = process.env;
    process.env = {
        ...env,
        VERCEL_ENV: 'production',
        VERCEL_DEPLOYMENT_ID: 'build-a',
    };
    t.after(async () => {
        process.env = env;
        await closeStorage();
    });
    const fixture = await preparePublicCache(t);
    if (!fixture) return;
    const { db, main, witness } = fixture;

    // Run the demand commands (including the real Upstash argument encoding)
    // on the same local Redis socket as the public payloads.
    process.env.GREDICE_SILO_KV_REST_API_URL = 'http://127.0.0.1:1';
    const redis = redisFailFastClient('gredice', { timeoutMs: 500 });
    assert.ok(redis);
    delete process.env.GREDICE_SILO_KV_REST_API_URL;
    redis.use(async ({ body }) => {
        assert.ok(Array.isArray(body));
        return { result: main.run(...body.map(String)) };
    });

    const id = randomUUID();
    const publicId = userIdToPublicId(id);
    const accountId = randomUUID();
    const entityId = -randomInt(1, 2 ** 30);
    await db.insert(accounts).values({ id: accountId });
    await db.insert(users).values({
        id,
        userName: 'private@example.test',
        displayName: 'Ana',
        role: 'user',
    });
    await db.insert(accountUsers).values({ userId: id, accountId });
    await db.insert(entities).values({ id: entityId, entityTypeName: 'plant' });
    await db.insert(communityEditRequests).values({
        submitterUserId: id,
        entityId,
        entityTypeName: 'plant',
        publicPath: '/biljke/test',
        status: 'applied',
        appliedAt: new Date(),
        reviewerNote: 'private',
    });

    const request = (headers?: HeadersInit) =>
        routes.getPublicByPublicIdProfile.request(
            `/public/${publicId}/profile`,
            { headers },
        );
    const warm = () => warmPopularPublicProfiles(performance.now());
    const demandKeys = () => main.run('KEYS', 'public-profile-demand:*');
    const initial = await request({ authorization: 'Bearer private' });
    assert.equal(initial.status, 200);
    const expected = await initial.json();
    assert.doesNotMatch(JSON.stringify(expected), /private|accountId/);
    await request({ cookie: 'gredice_session=private' });
    assert.deepEqual(demandKeys(), []);
    const queries = t.mock.method(db._.session, 'prepareQuery');
    await request();
    const [day] = demandKeys();
    assert.ok(typeof day === 'string');
    assert.deepEqual(main.run('ZRANGE', day, '0', '-1'), [publicId]);
    assert.ok(main.run('TTL', day) > 0 && main.run('TTL', day) <= 172800);
    // Flood this day's bounded set with one-off views, then let the
    // real route trim it and retain the repeat profile.
    main.run(
        'ZADD',
        day,
        ...Array.from({ length: 130 }, (_, i) => ['1', `one-off-${i}`]).flat(),
    );
    await request();
    assert.equal(main.run('ZCARD', day), 128);
    assert.equal(Number(main.run('ZSCORE', day, publicId)), 2);
    main.run('ZREMRANGEBYSCORE', day, '1', '1');
    main.run('ZADD', day, '1', publicId);
    const payloads = [...main.fills.values()];
    assert.equal(payloads.length, 2);
    const [profile, labels] = payloads;
    main.run('DEL', ...payloads);
    await warm();
    assert.equal(queries.mock.callCount(), 0, 'single view stays cold');
    // Simulate the other day bucket without making a second foreground fill.
    const previous = day.replace(/\d+$/, (value: string) =>
        String(Number(value) - 1),
    );
    main.run('ZADD', previous, '1', publicId);
    for (const store of [main, witness]) {
        store.unavailable = true;
        await warm();
        store.unavailable = false;
        store.paused = true;
        await warm();
        store.paused = false;
    }
    const fence = publicWriteFence();
    await fence.before(['users']);
    await warm();
    await fence.finish();
    assert.equal(
        queries.mock.callCount(),
        0,
        'uncertain cache never admits SQL',
    );
    const lease = day.replace(/\d+$/, 'warm');
    assert.equal(main.run('EXISTS', lease), 0);

    await Promise.all([warm(), warm()]);
    assert.ok(queries.mock.callCount() > 0);
    assert.ok(main.run('TTL', lease) > 0 && main.run('TTL', lease) <= 60);
    for (const key of payloads) {
        const ttl = main.run('TTL', key);
        assert.ok(ttl > 86_300 && ttl <= 86_400);
        main.run('EXPIRE', key, '120');
    }
    main.run('DEL', lease);
    process.env.VERCEL_DEPLOYMENT_ID = 'build-b';
    queries.mock.resetCalls();
    await warm();
    const response = await request();
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.equal(
        response.headers.get('server-timing'),
        'public-cache;desc="hit"',
    );
    assert.deepEqual(await response.json(), expected);
    assert.equal(queries.mock.callCount(), 0);
    assert.equal(main.run('EXISTS', lease), 0);
    assert.equal(
        Number(main.run('ZSCORE', day, publicId)),
        2,
        'warmers never vote',
    );
    for (const key of payloads) assert.ok(main.run('TTL', key) <= 120);

    main.run('DEL', labels);
    await warm();
    assert.equal(queries.mock.callCount(), 3, 'only label queries');
    assert.ok(main.run('TTL', profile) <= 120);
    assert.ok(main.run('TTL', labels) > 86_300);
    main.run('DEL', lease, profile);
    queries.mock.resetCalls();
    await warm();
    assert.ok(queries.mock.callCount() > 0);
    queries.mock.resetCalls();
    assert.deepEqual(await (await request()).json(), expected);
    assert.equal(queries.mock.callCount(), 0, 'profile eviction repaired');

    await db.delete(accountUsers).where(eq(accountUsers.userId, id));
    main.run('DEL', lease);
    await warm();
    assert.equal(
        main.run('EXISTS', day, previous),
        0,
        'missing profile retired',
    );
    assert.equal((await request()).status, 404);
    assert.equal(main.run('EXISTS', day, previous), 0);
});
