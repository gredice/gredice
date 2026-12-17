import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { gardens } from '@gredice/storage';
import { sql } from 'drizzle-orm';
import {
    type PublicReadCacheObservation,
    publicReadCached,
    publicWriteFence,
} from '../src/cache/publicReadCache';
import { recordPublicReadHit } from '../src/cache/publicReadDiagnostics';
import { preparePublicCache } from './helpers/publicCache';
import { createTestDb } from './testDb';

const privateValue = 'https://private.invalid/secret@example.test';
const tables = ['gardens'];

function capture(t: TestContext, year: number) {
    const env = process.env;
    t.after(() => {
        process.env = env;
    });
    process.env = {
        ...env,
        VERCEL_ENV: 'production',
        GREDICE_TEST_PUBLIC_CACHE: '1',
    };
    t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(year, 0) });
    const logs = t.mock.method(console, 'log', () => {});
    function report() {
        const [name, json] = logs.mock.calls.at(-1)?.arguments ?? [];
        assert.equal(name, 'storage.publicRead');
        assert.equal(typeof json, 'string');
        return JSON.parse(json);
    }
    return { logs, report, advance: () => t.mock.timers.tick(60_000) };
}

function counts(
    reads: number,
    withQueries = 0,
    completedQueries = withQueries,
) {
    return { reads, withQueries, completedQueries };
}

test('isolates nested, overlapping and lazy SQL, even without Redis', async (t) => {
    const { logs, report, advance } = capture(t, 2030);
    delete process.env.GREDICE_SILO_KV_REST_API_URL;
    delete process.env.PLANTS_SILO_KV_REST_API_URL;
    const db = createTestDb();
    const query = () => db.execute(sql`select ${privateValue}::text as secret`);
    const statement = db
        .select({ id: gardens.id })
        .from(gardens)
        .limit(1)
        .prepare('fixture');

    process.env.VERCEL_ENV = 'preview';
    await publicReadCached('garden:preview', query, tables);
    assert.equal(logs.mock.callCount(), 0);
    process.env.VERCEL_ENV = 'production';
    await publicReadCached(
        'statistics:plants:v1',
        () => statement.execute(),
        tables,
    );
    assert.deepEqual(report(), { 'plantStats.unavailable': counts(1, 1) });

    const started = Promise.withResolvers<void>();
    const resume = Promise.withResolvers<void>();
    const profile = publicReadCached(
        `profile:v3:${privateValue}`,
        async () => {
            await query();
            started.resolve();
            await resume.promise;
            // A nested query belongs solely to the inner projection.
            await publicReadCached(
                'profile-labels:v1:42',
                () => statement.execute(),
                tables,
            );
            await query();
        },
        tables,
    );
    await started.promise;
    await query(); // Unrelated concurrent SQL, outside any public read.
    await Promise.all([
        publicReadCached(
            'delivery-slots:v1:private',
            () => db.select().from(gardens).limit(1),
            tables,
        ),
        publicReadCached('cms:news-list:v2', async () => 'blob', tables),
        publicReadCached(
            '["directory-page","private",null,101]',
            async () => undefined,
            tables,
        ),
        publicReadCached(
            'directory-page:v1:["operation",101,75]',
            async () => null,
            tables,
        ),
        publicReadCached(
            'entities:formatted:private',
            async () => {
                db.select().from(gardens).prepare('unused');
                return publicReadCached(
                    'garden:public-card:v1:42',
                    query,
                    tables,
                );
            },
            tables,
        ),
    ]);
    resume.resolve();
    await profile;
    await assert.rejects(
        publicReadCached(
            privateValue,
            () => db.execute(sql`select 1/0`),
            tables,
        ),
    );
    assert.equal(logs.mock.callCount(), 1);
    advance();
    await publicReadCached(
        'cms:news-article:v1:private',
        async () => null,
        tables,
    );
    assert.deepEqual(report(), {
        'profile.unavailable': counts(1, 1, 2),
        'profileLabels.unavailable': counts(1, 1),
        'delivery.unavailable': counts(1, 1),
        'news.unavailable': counts(2),
        'directoryPage.unavailable': counts(2),
        'directory.unavailable': counts(1),
        'gardens.unavailable': counts(1, 1),
        'other.unavailable': counts(1),
    });
    assert.doesNotMatch(
        JSON.stringify(logs.mock.calls),
        /private|secret|select |division by zero/i,
    );

    const failure = new Error(privateValue);
    logs.mock.mockImplementation(() => {
        throw new Error('logger failed');
    });
    advance();
    let calls = 0;
    await assert.rejects(
        publicReadCached(
            privateValue,
            async () => {
                calls++;
                await query();
                throw failure;
            },
            tables,
        ),
        (error) => error === failure,
    );
    assert.equal(calls, 1);
    assert.deepEqual(report(), { 'other.unavailable': counts(1, 1) });
    advance();
    assert.equal(
        await publicReadCached(privateValue, async () => 42, tables),
        42,
    );
    assert.equal(logs.mock.callCount(), 4);
    assert.doesNotMatch(JSON.stringify(logs.mock.calls), /private|secret/i);
});

test('distinguishes hits, invalidation, skips and fallbacks with bounded output', async (t) => {
    const { logs, report, advance } = capture(t, 2031);
    const fixture = await preparePublicCache(t);
    if (!fixture) return;
    const { main, witness, db } = fixture;
    const lookup: PublicReadCacheObservation = { outcome: 'fallback' };
    let calls = 0;
    const read = () =>
        publicReadCached(
            'garden:featured-ids:v1',
            async () => {
                await db.execute(sql`select 1`);
                return ++calls;
            },
            tables,
            60,
            async () => -1,
            lookup,
        );

    await publicReadCached('cms:news-list:v2', async () => undefined, [
        'cms_pages',
    ]);
    assert.deepEqual(report(), { 'news.cold': counts(1) });
    assert.equal(await read(), 1);
    assert.equal(lookup.outcome, 'miss');
    assert.deepEqual(report(), { 'gardens.cold': counts(1, 1) });
    advance();
    for (let i = 0; i < 99; i++) recordPublicReadHit('profile:v3:private');
    assert.equal(logs.mock.callCount(), 2);
    logs.mock.mockImplementationOnce(() => {
        throw new Error('logger failed');
    });
    assert.equal(await read(), 1);
    assert.equal(
        calls,
        1,
        'a logging failure on a hit cannot invoke the loader',
    );
    assert.deepEqual(report(), {
        'profile.hit': counts(99),
        'gardens.hit': counts(1),
    });
    for (let i = 0; i < 5; i++) assert.equal(await read(), 1);
    assert.equal(lookup.outcome, 'hit');

    const fence = publicWriteFence();
    await fence.before(tables);
    assert.equal(await read(), 2);
    assert.equal(lookup.outcome, 'fallback');
    assert.deepEqual(report(), {
        'gardens.hit': counts(5),
        'gardens.unavailable': counts(1, 1),
    });
    await fence.finish();
    assert.equal(await read(), 3);
    assert.equal(lookup.outcome, 'miss');
    assert.equal(await read(), 3);
    const key = main.fills.get(JSON.stringify(tables));
    assert.ok(key);
    main.run('HSET', key, 'data', 'invalid JSON');
    assert.equal(await read(), 4);
    assert.equal(lookup.outcome, 'fallback');
    witness.unavailable = true;
    assert.equal(await read(), 5);
    witness.unavailable = false;
    main.paused = witness.paused = true;
    assert.equal(await read(), -1);
    assert.equal(lookup.outcome, 'fallback');
    for (let i = 0; i < 500; i++)
        await publicReadCached(
            `unknown:${privateValue}/${i}`,
            async () => undefined,
            [],
        );
    assert.equal(logs.mock.callCount(), 4);
    advance();
    assert.equal(await read(), -1);
    assert.equal(logs.mock.callCount(), 5);
    assert.deepEqual(report(), {
        'gardens.hit': counts(1),
        'gardens.unavailable': counts(2, 2),
        'gardens.stale': counts(1, 1),
        'gardens.paused': counts(2),
        'other.bypass': counts(500),
    });
});
