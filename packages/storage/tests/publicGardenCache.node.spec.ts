import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { type TestContext } from 'node:test';
import { setTimeout } from 'node:timers/promises';
import {
    getFeaturedPublicGardenSummaries,
    getFeaturedPublicGardens,
    getPublicGardenCard,
    getPublicGardenSummaries,
    getPublicGardens,
    getPublicGardensPage,
    getPublicGardenWithRaisedBeds,
    knownEventTypes,
    redisFailFastClient,
    warmPublicGardenCache,
} from '@gredice/storage';
import { eq, inArray, sql } from 'drizzle-orm';
import { publicWriteFence } from '../src/cache/publicReadCache';
import {
    accountUsers,
    events,
    gardenLikes,
    gardenPreviews,
    gardens,
    raisedBedFields,
    raisedBeds,
    users,
} from '../src/schema';
import {
    createTestAccount,
    createTestGarden,
    ensureFarmId,
} from './helpers/testHelpers';
import { createTestDb } from './testDb';

// Run the real read and write scripts against two private sockets. Neither
// Upstash nor a change to the database's cache activation setting is needed.
async function installGardenWitness(
    t: TestContext,
    name: 'plants' | 'gredice',
) {
    const dir = await mkdtemp(join(tmpdir(), 'garden-'));
    const socket = join(dir, 'r.sock');
    const redis = spawn(
        'redis-server',
        [
            '--port',
            '0',
            '--unixsocket',
            socket,
            '--save',
            '',
            '--appendonly',
            'no',
        ],
        { stdio: 'ignore' },
    );
    t.after(async () => {
        redis.kill();
        await rm(dir, { recursive: true, force: true });
    });
    const run = (...args: string[]) =>
        JSON.parse(
            execFileSync('redis-cli', ['--json', '-s', socket, ...args], {
                encoding: 'utf8',
                stdio: ['ignore', 'pipe', 'ignore'],
            }),
        );
    for (let attempt = 0; ; attempt++) {
        try {
            run('PING');
            break;
        } catch {
            assert.ok(attempt < 100);
            await setTimeout(10);
        }
    }
    const prefix = name.toUpperCase();
    process.env[`${prefix}_SILO_KV_REST_API_URL`] = 'http://127.0.0.1:1';
    process.env[`${prefix}_SILO_KV_REST_API_TOKEN`] = 'local-test';
    const client = redisFailFastClient(name, { timeoutMs: 2000 });
    assert.ok(client);
    const state = {
        unavailable: false,
        paused: false,
        fills: new Map<string, string>(),
        run,
    };
    t.mock.method(
        client,
        'eval',
        async (script: string, keys: string[], args: string[]) => {
            if (state.unavailable) throw new Error('test witness unavailable');
            if (state.paused) run('HDEL', keys[0], 'epoch');
            else run('HSETNX', keys[0], 'epoch', 'test-epoch');
            if (args.length === 5) state.fills.set(args[0], keys[1]);
            return run(
                'EVAL',
                script,
                String(keys.length),
                ...keys,
                ...args.map(String),
            );
        },
    );
    return state;
}

async function prepareGardenCache(t: TestContext) {
    if (
        ['redis-server', 'redis-cli'].some(
            (bin) => spawnSync(bin, ['--version']).status !== 0,
        )
    ) {
        t.skip('Requires disposable local Redis witnesses');
        return false;
    }
    const environment = { ...process.env };
    t.after(() => {
        for (const key of [
            'GREDICE_TEST_PUBLIC_CACHE',
            'GREDICE_SILO_KV_REST_API_URL',
            'GREDICE_SILO_KV_REST_API_TOKEN',
            'PLANTS_SILO_KV_REST_API_URL',
            'PLANTS_SILO_KV_REST_API_TOKEN',
        ]) {
            if (environment[key] === undefined) delete process.env[key];
            else process.env[key] = environment[key];
        }
    });
    // The test database installs the mutation hooks once, at creation.
    process.env.GREDICE_TEST_PUBLIC_CACHE = '1';
    const [main, witness] = await Promise.all([
        installGardenWitness(t, 'gredice'),
        installGardenWitness(t, 'plants'),
    ]);
    // Only the two mocked fail-fast clients should see Redis credentials.
    delete process.env.GREDICE_SILO_KV_REST_API_URL;
    delete process.env.PLANTS_SILO_KV_REST_API_URL;
    return { db: createTestDb(), main, witness };
}

test('public garden cards and field counts fence only their own inputs', async (t) => {
    const fixture = await prepareGardenCache(t);
    if (!fixture) return;
    const { db } = fixture;
    const accountId = await createTestAccount();
    const gardenId = await createTestGarden({
        accountId,
        farmId: await ensureFarmId(),
    });
    const userId = randomUUID();
    await db.insert(users).values({
        id: userId,
        userName: 'private@example.test',
        displayName: 'Ana',
        role: 'user',
    });
    await db.insert(accountUsers).values({ accountId, userId });
    const [bed] = await db
        .insert(raisedBeds)
        .values({ gardenId, accountId, name: 'Bed' })
        .returning();
    await db
        .insert(raisedBedFields)
        .values({ raisedBedId: bed.id, positionIndex: 0 });
    await db.insert(events).values({
        type: knownEventTypes.raisedBedFields.plantPlace,
        aggregateId: `${bed.id}|0`,
        data: { plantSortId: '101' },
        version: 1,
    });
    await db
        .update(gardens)
        .set({ updatedAt: new Date('2199-01-01') })
        .where(eq(gardens.id, gardenId));
    const list = () => getPublicGardensPage({ limit: 100 });
    const detail = async () =>
        (await getPublicGardensPage({ gardenId, limit: 100 })).items[0];
    const queries = t.mock.method(db._.session, 'prepareQuery');
    const cold = await list();
    const coldReads = queries.mock.callCount();
    assert.ok(coldReads > 0);
    queries.mock.resetCalls();
    const first = await detail();
    assert.equal(
        queries.mock.callCount(),
        0,
        'list primes the very first detail',
    );
    assert.ok(first);
    assert.deepEqual(first, cold.items[0]);
    assert.equal(first.activePlantCount, 1);
    assert.equal(first.owner?.displayName, 'Ana');
    assert.doesNotMatch(
        JSON.stringify(first),
        /accountId|private@|sourceRevision|userName|raisedBeds|stacks/,
    );
    assert.deepEqual(await list(), cold);
    assert.deepEqual(await detail(), first);
    assert.equal((await getPublicGardenCard(gardenId))?.name, first.name);
    assert.equal(queries.mock.callCount(), 0);
    t.diagnostic(
        JSON.stringify({ coldReads, warmReads: queries.mock.callCount() }),
    );

    await db.execute(
        sql`update garden_blocks set is_deleted = true where false`,
    );
    await db.execute(sql`update operations set is_deleted = true where false`);
    queries.mock.resetCalls();
    assert.deepEqual(await list(), cold);
    assert.deepEqual(await detail(), first);
    assert.equal(
        queries.mock.callCount(),
        0,
        'scene writes leave summaries hot',
    );

    await db.insert(gardenLikes).values({ gardenId, userId });
    await db
        .update(users)
        .set({ displayName: 'Maja' })
        .where(eq(users.id, userId));
    await db.insert(gardenPreviews).values({
        gardenId,
        phase: 'day',
        imageUrl: 'https://example.test/day.webp',
        pathname: 'day.webp',
        capturedAt: new Date(),
        captureRequestedAt: new Date(),
        captureRequestId: randomUUID(),
        rendererVersion: 'private-renderer',
        sourceRevision: 'private-revision',
        width: 1200,
        height: 630,
        byteSize: 100,
        contentType: 'image/webp',
    });
    queries.mock.resetCalls();
    const changed = await detail();
    assert.equal(changed?.likeCount, 1);
    assert.equal(changed?.owner?.displayName, 'Maja');
    assert.equal(changed?.previewImage?.url, 'https://example.test/day.webp');
    assert.doesNotMatch(
        JSON.stringify(changed),
        /private|sourceRevision|rendererVersion/,
    );
    assert.deepEqual((await list()).items[0], changed);
    const featured = (await getFeaturedPublicGardenSummaries()).find(
        ({ garden }) => garden.id === gardenId,
    );
    assert.equal(featured?.owner?.displayName, 'Maja');
    assert.equal(featured?.dayPreviewImageUrl, 'https://example.test/day.webp');
    assert.ok(
        queries.mock.calls.every(
            ({ arguments: [query] }) =>
                !query.sql.includes('raised_bed_fields'),
        ),
        'metadata edits do not replay history',
    );
    await db
        .update(users)
        .set({ isTemporary: true })
        .where(eq(users.id, userId));
    assert.deepEqual((await detail())?.members, []);
    await db
        .delete(gardenPreviews)
        .where(eq(gardenPreviews.gardenId, gardenId));
    assert.equal((await detail())?.previewImage, null);
    const refreshed = (await getFeaturedPublicGardenSummaries()).find(
        ({ garden }) => garden.id === gardenId,
    );
    assert.equal(refreshed?.owner, null);
    assert.equal(refreshed?.dayPreviewImageUrl, null);
    await db.insert(events).values({
        type: knownEventTypes.raisedBedFields.plantUpdate,
        aggregateId: `${bed.id}|0`,
        data: { status: 'removed' },
        version: 1,
    });
    queries.mock.resetCalls();
    assert.equal((await detail())?.activePlantCount, 0);
    assert.equal(
        queries.mock.callCount(),
        1,
        'a field event refreshes only the count',
    );

    await db
        .update(gardens)
        .set({ isPublic: false })
        .where(eq(gardens.id, gardenId));
    queries.mock.resetCalls();
    assert.equal(await detail(), undefined);
    assert.equal(
        queries.mock.callCount(),
        1,
        'cold miss checks visibility only',
    );
    queries.mock.resetCalls();
    assert.equal(await getPublicGardenCard(gardenId), null);
    assert.equal(await detail(), undefined);
    assert.equal(
        queries.mock.callCount(),
        0,
        'cached miss serves the API and WWW',
    );
    assert.ok(!(await list()).items.some(({ id }) => id === gardenId));
    await db
        .update(gardens)
        .set({ isPublic: true })
        .where(eq(gardens.id, gardenId));
    assert.equal((await detail())?.id, gardenId);
    await db
        .update(gardens)
        .set({ isDeleted: true })
        .where(eq(gardens.id, gardenId));
    assert.equal(await detail(), undefined);
    assert.equal(await getPublicGardenCard(gardenId), null);
    assert.ok(!(await list()).items.some(({ id }) => id === gardenId));
    assert.ok(
        !(await getFeaturedPublicGardenSummaries()).some(
            ({ garden }) => garden.id === gardenId,
        ),
    );
});

test('featured, detail and cursor pages share the complete public collection', async (t) => {
    const fixture = await prepareGardenCache(t);
    if (!fixture) return;
    const { db } = fixture;
    const accountId = await createTestAccount();
    const farmId = await ensureFarmId();
    const rows = await db
        .insert(gardens)
        .values(
            Array.from({ length: 12 }, (_, i) => ({
                name: `Shared ${i}`,
                accountId,
                farmId,
                updatedAt: sql`'2299-01-02T03:04:05.123456Z'::timestamp`,
            })),
        )
        .returning({ id: gardens.id });
    const ids = rows.map(({ id }) => id);
    t.after(async () => {
        await db.delete(gardens).where(inArray(gardens.id, ids));
    });
    const detail = async (gardenId: number) =>
        (await getPublicGardensPage({ gardenId, limit: 100 })).items[0];
    const expected = await getPublicGardenSummaries(
        (await getFeaturedPublicGardens()).map(({ id }) => id),
    );
    const queries = t.mock.method(db._.session, 'prepareQuery');
    assert.deepEqual(await getFeaturedPublicGardenSummaries(), expected);
    const cold = queries.mock.callCount();
    assert.ok(cold > 0);
    queries.mock.resetCalls();
    const lastId = ids[11];
    assert.ok(!expected.some(({ garden }) => garden.id === lastId));
    const last = await detail(lastId);
    assert.equal(last?.id, lastId);
    assert.equal(last?.activePlantCount, 0);
    assert.ok(!('sortAt' in last));
    const first = await getPublicGardensPage({ limit: 2 });
    assert.deepEqual(
        first.items.map(({ id }) => id),
        ids.slice(0, 2),
    );
    assert.deepEqual(first.nextCursor, {
        id: ids[1],
        sortAt: '2299-01-02T03:04:05.123456Z',
    });
    const next = await getPublicGardensPage({
        limit: 3,
        cursor: first.nextCursor,
    });
    assert.deepEqual(
        next.items.map(({ id }) => id),
        ids.slice(2, 5),
    );
    assert.deepEqual(
        (await getPublicGardens()).find(({ id }) => id === lastId),
        last,
    );
    assert.equal(await getPublicGardenCard(lastId + 1_000_000), null);
    assert.equal(await detail(lastId + 2_000_000), undefined);
    assert.equal(queries.mock.callCount(), 0);
    t.diagnostic(
        JSON.stringify({
            featuredColdReads: cold,
            unseenDetailAndPageReads: queries.mock.callCount(),
        }),
    );

    await db
        .update(gardens)
        .set({ isPublic: false })
        .where(eq(gardens.id, ids[1]));
    queries.mock.resetCalls();
    assert.equal(await detail(ids[1]), undefined);
    assert.equal(queries.mock.callCount(), 1);
    queries.mock.resetCalls();
    assert.equal(await detail(lastId + 3_000_000), undefined);
    assert.equal(
        queries.mock.callCount(),
        0,
        'different missing IDs reuse the visibility check',
    );
    assert.equal((await detail(ids[0]))?.id, ids[0]);
    assert.ok(
        queries.mock.callCount() > 0,
        'a cold miss never stores an empty card index',
    );
    queries.mock.resetCalls();
    assert.equal((await detail(lastId))?.id, lastId);
    assert.equal(
        queries.mock.callCount(),
        0,
        'a first detail primes a different garden',
    );
    assert.equal(
        (await getPublicGardensPage({ limit: 1, cursor: first.nextCursor }))
            .items[0]?.id,
        ids[2],
    );
    assert.ok(
        !(await getFeaturedPublicGardenSummaries()).some(
            ({ garden }) => garden.id === ids[1],
        ),
    );

    const fence = publicWriteFence();
    assert.ok(await fence.before(['gardens']));
    try {
        for (const _ of [1, 2]) {
            queries.mock.resetCalls();
            assert.ok(await detail(lastId));
            assert.ok(
                queries.mock.callCount() > 0,
                'pending writes force live reads',
            );
        }
    } finally {
        await fence.finish();
    }
    await detail(lastId);
    for (const store of [fixture.main, fixture.witness]) {
        store.unavailable = true;
        queries.mock.resetCalls();
        assert.ok(await detail(lastId));
        assert.ok(
            queries.mock.callCount() > 0,
            'lost witness forces a live read',
        );
        store.unavailable = false;
    }
});

test('hourly warmup fills only missing public garden projections, independently of featured', async (t) => {
    const fixture = await prepareGardenCache(t);
    if (!fixture) return;
    const { db, main, witness } = fixture;
    const accountId = await createTestAccount();
    const gardenId = await createTestGarden({
        accountId,
        farmId: await ensureFarmId(),
    });
    const [bed] = await db
        .insert(raisedBeds)
        .values({ gardenId, accountId, name: 'Bed' })
        .returning();
    await db
        .insert(raisedBedFields)
        .values({ raisedBedId: bed.id, positionIndex: 0 });
    await db.insert(events).values({
        type: knownEventTypes.raisedBedFields.plantPlace,
        aggregateId: `${bed.id}|0`,
        data: { plantSortId: '101' },
        version: 1,
    });
    const detail = async () =>
        (await getPublicGardensPage({ gardenId, limit: 1 })).items[0];
    const queries = t.mock.method(db._.session, 'prepareQuery');
    const warmReads = async () => {
        queries.mock.resetCalls();
        await warmPublicGardenCache();
        return queries.mock.calls.map(({ arguments: [query] }) => query.sql);
    };

    delete process.env.GREDICE_TEST_PUBLIC_CACHE;
    assert.deepEqual(await warmReads(), []);
    process.env.GREDICE_TEST_PUBLIC_CACHE = '1';
    main.paused = witness.paused = true;
    assert.deepEqual(await warmReads(), []);
    main.paused = witness.paused = false;
    for (const store of [main, witness]) {
        store.unavailable = true;
        assert.deepEqual(await warmReads(), []);
        store.unavailable = false;
    }
    const fence = publicWriteFence();
    assert.ok(await fence.before(['gardens']));
    try {
        assert.deepEqual(await warmReads(), []);
    } finally {
        await fence.finish();
    }

    const cold = await warmReads();
    assert.ok(cold.some((sql) => sql.includes('raised_bed_fields')));
    assert.equal(main.fills.size, 3);
    const visibility = main.fills.get('["gardens"]');
    assert.ok(visibility);
    for (const key of main.fills.values()) {
        const ttl = main.run('TTL', key);
        assert.ok(ttl > 0 && ttl <= 86400);
        main.run('EXPIRE', key, '600');
    }
    assert.deepEqual(await warmReads(), []);
    assert.equal((await detail())?.activePlantCount, 1);
    assert.ok((await getPublicGardens()).some(({ id }) => id === gardenId));
    assert.equal(queries.mock.callCount(), 0);
    for (const key of main.fills.values())
        assert.ok(main.run('TTL', key) <= 600);

    const cards = [...main.fills].find(([tables]) =>
        tables.includes('garden_previews'),
    )?.[1];
    assert.ok(cards);
    const featured = await getFeaturedPublicGardenSummaries();
    main.run('DEL', visibility);
    const missing = await warmReads();
    assert.equal(missing.length, 1);
    assert.ok(main.run('EXISTS', visibility));
    assert.deepEqual(await getFeaturedPublicGardenSummaries(), featured);
    assert.equal(queries.mock.callCount(), 1);
    assert.deepEqual(await warmReads(), []);
    main.run('DEL', cards);
    const cardReads = await warmReads();
    assert.ok(cardReads.some((sql) => sql.includes('garden_previews')));
    assert.ok(cardReads.every((sql) => !sql.includes('raised_bed_fields')));
    assert.deepEqual(await warmReads(), []);

    const pendingCounts = publicWriteFence();
    assert.ok(await pendingCounts.before(['events:garden']));
    try {
        assert.deepEqual(await warmReads(), []);
    } finally {
        await pendingCounts.finish();
    }
    await db.insert(events).values({
        type: knownEventTypes.raisedBedFields.plantUpdate,
        aggregateId: `${bed.id}|0`,
        data: { status: 'removed' },
        version: 1,
    });
    const updated = await warmReads();
    assert.equal(updated.length, 1);
    assert.match(updated[0], /raised_bed_fields/);
    queries.mock.resetCalls();
    assert.equal((await detail())?.activePlantCount, 0);
    assert.equal(queries.mock.callCount(), 0);

    await db
        .update(gardens)
        .set({ isPublic: false })
        .where(eq(gardens.id, gardenId));
    assert.equal(await detail(), undefined);
    await warmPublicGardenCache();
    queries.mock.resetCalls();
    assert.equal(await getPublicGardenCard(gardenId), null);
    assert.ok(!(await getPublicGardens()).some(({ id }) => id === gardenId));
    assert.equal(queries.mock.callCount(), 0);
});

test('overflow uses exact public queries and cannot hide later IDs or cache private gardens', async (t) => {
    const fixture = await prepareGardenCache(t);
    if (!fixture) return;
    const { db } = fixture;
    const accountId = await createTestAccount();
    const farmId = await ensureFarmId();
    const rows = await db
        .insert(gardens)
        .values([
            {
                accountId,
                farmId,
                name: 'Older garden',
                updatedAt: new Date('2000-01-01'),
            },
            { accountId, farmId, name: 'x'.repeat(481 * 1024) },
        ])
        .returning({ id: gardens.id });
    const ids = rows.map(({ id }) => id);
    t.after(async () => {
        await db.delete(gardens).where(inArray(gardens.id, ids));
    });
    const [older, large] = ids;
    const queries = t.mock.method(db._.session, 'prepareQuery');
    await warmPublicGardenCache();
    assert.ok(
        queries.mock.calls.every(
            ({ arguments: [query] }) =>
                !query.sql.includes('raised_bed_fields'),
        ),
    );
    assert.equal((await getPublicGardenCard(older))?.id, older);
    queries.mock.resetCalls();
    assert.equal((await getPublicGardenCard(older))?.id, older);
    assert.equal(queries.mock.callCount(), 0);
    await db
        .update(gardens)
        .set({ name: 'Normal' })
        .where(eq(gardens.id, large));
    ids.push(
        ...(
            await db
                .insert(gardens)
                .values(
                    Array.from({ length: 513 }, (_, i) => ({
                        accountId,
                        farmId,
                        name: `Extra ${i}`,
                    })),
                )
                .returning({ id: gardens.id })
        ).map(({ id }) => id),
    );
    const detail = async () =>
        (await getPublicGardensPage({ gardenId: older, limit: 100 })).items[0];
    queries.mock.resetCalls();
    await warmPublicGardenCache();
    assert.equal(
        queries.mock.callCount(),
        1,
        'over 512 gardens only checks IDs',
    );
    queries.mock.resetCalls();
    await warmPublicGardenCache();
    assert.equal(queries.mock.callCount(), 0);
    assert.equal((await detail())?.id, older);
    queries.mock.resetCalls();
    assert.equal((await detail())?.id, older);
    assert.equal(queries.mock.callCount(), 0);
    await db
        .update(gardens)
        .set({ isPublic: false })
        .where(eq(gardens.id, older));
    assert.equal(await detail(), undefined);
    assert.equal(await getPublicGardenCard(older), null);
});

test('missing garden stops before bed, preview and profile hydration without Redis', async (t) => {
    const db = createTestDb();
    const beds = t.mock.fn(async () => []);
    const selects = t.mock.method(db, 'select');
    assert.equal(
        await getPublicGardenWithRaisedBeds(2_147_483_647, beds),
        null,
    );
    assert.equal(beds.mock.callCount(), 0);
    assert.equal(selects.mock.callCount(), 0);
});
