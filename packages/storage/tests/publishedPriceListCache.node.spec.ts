import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import test, { type TestContext } from 'node:test';
import {
    events,
    getPublishedPriceList,
    getPublishedPriceListArchive,
    redisFailFastClient,
} from '@gredice/storage';
import { eq, inArray } from 'drizzle-orm';
import {
    isSharedPublicProjection,
    publicReadDependencies,
} from '../src/cache/publicReadProjections';
import { createTestDb } from './testDb';

test('price list sharing requires the reviewed version, parameters and event family', () => {
    const deps = publicReadDependencies(['events:price-list']);
    const archive = 'published-price-list-archive:v2:2026-02-01T00:00:00.000Z';
    for (const key of [
        'published-price-list:v1:latest',
        'published-price-list:v1:42',
        'published-price-list:v1:1999999999',
        'published-price-list:v1:2000000000',
        'published-price-list:v1:2147483647',
        archive,
    ]) {
        assert.ok(isSharedPublicProjection(key, deps));
        for (const tables of [
            ['events:garden'],
            ['events:price-list', 'users'],
        ]) {
            assert.ok(
                !isSharedPublicProjection(key, publicReadDependencies(tables)),
            );
        }
        assert.ok(!isSharedPublicProjection(`${key}:draft`, deps));
    }
    for (const key of [
        'published-price-list:42',
        'published-price-list:latest',
        'published-price-list:v2:42',
        'published-price-list:v1:2147483648',
        'published-price-list:v1:0',
        'published-price-list:v1:012',
        'published-price-list:v1:12345678901',
        'published-price-list:v1:-42',
        archive.replace('v2', 'v3'),
        archive.replace('T00', 'T01'),
    ])
        assert.ok(!isSharedPublicProjection(key, deps), key);
});

// Retain the real Drizzle write fences, deployment keys, TTL and codec. Each
// store can independently miss a write, just as during a partial outage.
function installStores(t: TestContext) {
    const env = process.env;
    t.after(() => {
        process.env = env;
    });
    process.env = {
        ...env,
        GREDICE_TEST_PUBLIC_CACHE: '1',
        VERCEL_ENV: 'production',
        VERCEL_DEPLOYMENT_ID: 'price-a',
    };
    const offline = new Set<string>();
    const payloads = new Map<string, string[]>();
    const fills: number[] = [];
    for (const store of ['gredice', 'plants'] as const) {
        const prefix = store.toUpperCase();
        process.env[`${prefix}_SILO_KV_REST_API_URL`] = 'http://127.0.0.1:1';
        process.env[`${prefix}_SILO_KV_REST_API_TOKEN`] = 'test';
        const client = redisFailFastClient(store, { timeoutMs: 2000 });
        assert.ok(client);
        let revision = 'epoch/-';
        t.mock.method(
            client,
            'eval',
            async (script: string, [, key]: string[], args: string[]) => {
                if (offline.has(store)) throw new Error('Offline');
                if (args.length === 2) {
                    if (
                        script.includes('HSETNX') &&
                        JSON.parse(args[0]).includes('events:price-list')
                    )
                        revision = `epoch/${args[1]}`;
                    return ['epoch'];
                }
                if (args[0] !== '["events:price-list"]') return [];
                if (args.length === 5) {
                    fills.push(Number(args[4]));
                    payloads.set(key, args.slice(1, 4));
                    return 1;
                }
                const hit = payloads.get(key);
                return hit?.[0] === revision ? hit : [revision];
            },
        );
    }
    return { offline, payloads, fills };
}

test('published CSVs, latest and the daily archive survive builds and follow publication changes', async (t) => {
    const { offline, payloads, fills } = installStores(t);
    const db = createTestDb();
    const aggregateId = 'public-service-price-list';
    const publication = {
        type: 'pricing.catalog.published',
        aggregateId,
        version: 1,
        createdAt: new Date('2190-03-01T12:00:00Z'),
        data: { csv: '\uFEFF"Čili";"2.50"\r\n', day: '2190-03-01' },
    };
    const [other, privateEvent, first] = await db
        .insert(events)
        .values([
            { ...publication, aggregateId: 'other' },
            { ...publication, type: 'account.private' },
            publication,
        ])
        .returning();
    const queries = t.mock.method(db._.session, 'prepareQuery');
    for (const id of [-1, 0, 0.1, NaN, Infinity, 2147483648]) {
        assert.equal(await getPublishedPriceList(id), null);
    }
    assert.equal(queries.mock.callCount(), 0);
    for (const id of [other.id, privateEvent.id, 2147483647, 2147483647]) {
        assert.equal(await getPublishedPriceList(id), null);
    }
    assert.equal(queries.mock.callCount(), 4);
    assert.equal(payloads.size, 0);

    const archive = (at = '2190-03-01T12:00:00Z') =>
        getPublishedPriceListArchive(new Date(at));
    const historical = () => getPublishedPriceList(first.id);
    const original = await historical();
    assert.equal(original?.csv, publication.data.csv);
    assert.deepEqual(await getPublishedPriceList(), original);
    const index = await archive();
    assert.equal(index[0].id, first.id);
    assert.deepEqual(fills, [86400, 86400, 86400]);

    process.env.VERCEL_DEPLOYMENT_ID = 'price-b';
    queries.mock.resetCalls();
    assert.deepEqual(await historical(), original);
    assert.deepEqual(await getPublishedPriceList(), original);
    assert.deepEqual(await archive(), index);
    assert.ok(
        !(await archive('2190-03-01T11:59:59Z')).some(
            (row) => row.id === first.id,
        ),
    );
    assert.equal(queries.mock.callCount(), 0);
    assert.equal(fills.length, 3);

    // A decodable but mismatched payload must never be served as immutable.
    const [download, , daily] = payloads.values();
    const saved = download[2];
    const wrong = JSON.parse(saved);
    wrong.value.id = other.id;
    download[2] = JSON.stringify(wrong);
    daily[2] = JSON.stringify({ __grediceCacheEnvelope: 'v1', value: [{}] });
    assert.deepEqual(await historical(), original);
    assert.deepEqual(await archive(), index);
    assert.equal(queries.mock.callCount(), 2);
    download[2] = saved;

    queries.mock.resetCalls();
    process.env.VERCEL_ENV = 'preview';
    await historical();
    assert.equal(queries.mock.callCount(), 1);
    process.env.VERCEL_ENV = 'production';
    for (const store of ['plants', 'gredice']) {
        offline.add(store);
        queries.mock.resetCalls();
        assert.deepEqual(await historical(), original);
        assert.equal(queries.mock.callCount(), 1);
        offline.delete(store);
    }

    offline.add('gredice');
    const [next] = await db
        .insert(events)
        .values({
            ...publication,
            version: 2,
            data: { ...publication.data, csv: 'new' },
        })
        .returning();
    offline.clear();
    queries.mock.resetCalls();
    assert.equal((await getPublishedPriceList())?.id, next.id);
    assert.deepEqual(await historical(), original);
    assert.deepEqual(
        (await archive()).slice(0, 2).map((row) => row.id),
        [next.id, first.id],
    );
    assert.equal(queries.mock.callCount(), 3);

    await db
        .update(events)
        .set({ aggregateId: 'other' })
        .where(eq(events.id, next.id));
    assert.equal((await getPublishedPriceList())?.id, first.id);
    assert.deepEqual(await archive(), index);
    assert.equal(await getPublishedPriceList(next.id), null);

    const csv = randomBytes(600 * 1024).toString('base64');
    const [large] = await db
        .insert(events)
        .values({
            ...publication,
            data: { ...publication.data, csv },
        })
        .returning();
    const before = fills.length;
    assert.ok((await getPublishedPriceList(large.id))?.csv === csv);
    assert.equal(fills.length, before, 'oversize CSVs stay live');
    await db
        .delete(events)
        .where(
            inArray(events.id, [
                other.id,
                privateEvent.id,
                first.id,
                next.id,
                large.id,
            ]),
        );
});
