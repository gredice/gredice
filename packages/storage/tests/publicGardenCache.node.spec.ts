import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { type TestContext } from 'node:test';
import { setTimeout } from 'node:timers/promises';
import {
    getPublicGardenCard,
    getPublicGardensPage,
    getPublicGardenWithRaisedBeds,
    knownEventTypes,
    redisFailFastClient,
} from '@gredice/storage';
import { eq, sql } from 'drizzle-orm';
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
    t.mock.method(
        client,
        'eval',
        async (script: string, keys: string[], args: string[]) => {
            run('HSETNX', keys[0], 'epoch', 'test-epoch');
            return run(
                'EVAL',
                script,
                String(keys.length),
                ...keys,
                ...args.map(String),
            );
        },
    );
}

test('public garden cards and field counts fence only their own inputs', async (t) => {
    if (
        ['redis-server', 'redis-cli'].some(
            (bin) => spawnSync(bin, ['--version']).status !== 0,
        )
    ) {
        t.skip('Requires disposable local Redis witnesses');
        return;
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
    delete process.env.GREDICE_SILO_KV_REST_API_URL;
    delete process.env.PLANTS_SILO_KV_REST_API_URL;
    process.env.GREDICE_TEST_PUBLIC_CACHE = '1';
    const db = createTestDb();
    // Set up the regular cache clients without credentials before substituting
    // the two fail-fast clients. The fixture writes need no shared caches.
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
    await Promise.all([
        installGardenWitness(t, 'gredice'),
        installGardenWitness(t, 'plants'),
    ]);
    const list = () => getPublicGardensPage({ limit: 100 });
    const detail = async () =>
        (await getPublicGardensPage({ gardenId, limit: 100 })).items[0];
    const queries = t.mock.method(db._.session, 'prepareQuery');
    const cold = await list();
    const first = await detail();
    assert.ok(first);
    assert.deepEqual(first, cold.items[0]);
    assert.equal(first.activePlantCount, 1);
    assert.equal(first.owner?.displayName, 'Ana');
    assert.doesNotMatch(
        JSON.stringify(first),
        /accountId|private@|sourceRevision|userName|raisedBeds|stacks/,
    );
    const coldReads = queries.mock.callCount();
    assert.ok(coldReads > 0);
    queries.mock.resetCalls();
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
