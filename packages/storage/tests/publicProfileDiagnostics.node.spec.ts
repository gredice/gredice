import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test, { type TestContext } from 'node:test';
import { sql } from 'drizzle-orm';
import {
    type PublicReadCacheObservation,
    publicProfileDataTtlSeconds,
    publicReadCached,
    publicReadDatabaseIdentity,
} from '../src/cache/publicReadCache';
import { publicProfileDataTables } from '../src/cache/publicReadTables';
import { redisFailFastClient } from '../src/cache/redisCache';
import { preparePublicCache } from './helpers/publicCache';

function capture(t: TestContext, year: number) {
    const env = process.env;
    t.after(() => {
        process.env = env;
    });
    process.env = {
        ...env,
        VERCEL_ENV: 'production',
        VERCEL_DEPLOYMENT_ID: 'private-deployment',
        VERCEL_GIT_COMMIT_SHA: 'private-commit',
    };
    t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(year, 0) });
    const logs = t.mock.method(console, 'log', () => {});
    function report() {
        const [name, json] = logs.mock.calls.at(-1)?.arguments ?? [];
        assert.equal(name, 'storage.publicRead');
        assert.equal(typeof json, 'string');
        return JSON.parse(json);
    }
    return {
        logs,
        report,
        advance: (seconds = 60) => t.mock.timers.tick(seconds * 1000),
    };
}

function counts(
    reads: number,
    withQueries = 0,
    completedQueries = withQueries,
) {
    return { reads, withQueries, completedQueries };
}

const week = publicProfileDataTtlSeconds;
const profile = () => `profile:v3:${randomUUID()}`;

test('checks one-day metadata on a seven-day miss without serving or renewing it', async (t) => {
    const { logs, report, advance } = capture(t, 2035);
    const fixture = await preparePublicCache(t);
    if (!fixture) return;
    const { main, witness, db } = fixture;
    const primary = t.mock.method(main.client, 'eval');
    const secondary = t.mock.method(witness.client, 'eval');
    const queries = t.mock.method(db._.session, 'prepareQuery');
    const observation: PublicReadCacheObservation = { outcome: 'fallback' };
    const key = profile();
    const read = () =>
        publicReadCached(
            key,
            async () => {
                await db.execute(sql`select 1`);
                await db.execute(sql`select 2`);
                return 'new';
            },
            publicProfileDataTables,
            week,
            undefined,
            observation,
        );

    await publicReadCached(
        key,
        async () => 'private-data',
        publicProfileDataTables,
    );
    const [old] = main.run('KEYS', '*:payload:*');
    const expiry = main.run('PEXPIRETIME', old);
    assert.deepEqual(report(), {
        'profile.cold': {
            ...counts(1),
            signals: { 'shared.firstSeen': counts(1) },
        },
    });
    assert.equal(await read(), 'new');
    assert.equal(observation.outcome, 'miss');
    assert.deepEqual(report(), {
        'profile.cold': {
            ...counts(1, 1, 2),
            signals: { 'shared.oneDayCurrent': counts(1, 1, 2) },
        },
    });
    process.env.VERCEL_DEPLOYMENT_ID = 'private-next';
    assert.equal(await read(), 'new');
    assert.equal(observation.outcome, 'hit');
    assert.equal(logs.mock.callCount(), 2);
    assert.equal(primary.mock.callCount(), 5, 'three probes and two fills');
    assert.equal(secondary.mock.callCount(), 3);
    assert.equal(queries.mock.callCount(), 2);
    assert.equal(main.run('PEXPIRETIME', old), expiry);
    assert.equal(main.run('DBSIZE'), 3, 'two payloads and control only');
    assert.equal(witness.run('DBSIZE'), 1);
    const current = main
        .run('KEYS', '*:payload:*')
        .find((k: string) => k !== old);
    assert.ok(main.run('TTL', current) > week - 60);
    assert.doesNotMatch(
        JSON.stringify(logs.mock.calls),
        /private|profile:|public-read|[a-f0-9]{32}|select /i,
    );

    // Only the secondary revision changed. Both payloads now have an
    // obsolete witness, even though their primary versions still match.
    const control = `public-read:v2:{${publicReadDatabaseIdentity()}}`;
    witness.run('HSET', control, 'rev:gardens', 'private-change');
    advance();
    assert.equal(await read(), 'new');
    assert.deepEqual(report(), {
        'profile.hit': counts(1),
        'profile.stale': {
            ...counts(1, 1, 2),
            signals: { 'shared.witnessChanged': counts(1, 1, 2) },
            changes: { gardens: 1 },
        },
    });
    main.run('DEL', current);
    advance();
    await read();
    assert.deepEqual(report()['profile.cold'].signals, {
        'shared.unknown': counts(1, 1, 2),
    });
    main.run('HSET', control, 'rev:gardens', 'private-change');
    advance();
    await read();
    assert.deepEqual(report()['profile.stale'].signals, {
        'shared.primaryChanged': counts(1, 1, 2),
    });
    assert.deepEqual(report()['profile.stale'].changes, { gardens: 1 });
    main.run(
        'HSET',
        control,
        'rev:account_users',
        'private-change',
        'rev:users',
        'private-change',
        'rev:garden_previews',
        'private-change',
    );
    advance();
    await read();
    assert.deepEqual(report()['profile.stale'].changes, {
        account_users: 1,
        users: 1,
        garden_previews: 1,
    });
    main.run('HDEL', current, 'witness');
    advance();
    await read();
    assert.deepEqual(report()['profile.stale'].signals, {
        'shared.unknown': counts(1, 1, 2),
    });

    // A malformed legacy key cannot turn a valid miss into a fallback.
    main.run('DEL', current);
    main.run('SET', old, 'private-wrong-type');
    advance();
    await read();
    assert.equal(observation.outcome, 'miss');
    assert.deepEqual(report()['profile.cold'].signals, {
        'shared.unknown': counts(1, 1, 2),
    });
    witness.unavailable = true;
    advance();
    await read();
    assert.equal(observation.outcome, 'fallback');
    assert.deepEqual(report(), { 'profile.unavailable': counts(1, 1, 2) });
    assert.doesNotMatch(
        JSON.stringify(logs.mock.calls),
        /private|profile:|public-read|[a-f0-9]{32}/i,
    );
});

test('observes fixed deadlines on confirmed fills and hits, consumes them on misses', async (t) => {
    const { report, advance } = capture(t, 2036);
    const fixture = await preparePublicCache(t);
    if (!fixture) return;
    const { main } = fixture;
    const key = profile();
    const read = (value: string | null) =>
        publicReadCached(key, async () => value, publicProfileDataTables, week);
    assert.equal(await read('first'), 'first');
    const [payload] = main.run('KEYS', '*:payload:*');
    main.run('EXPIRE', payload, '0');
    advance(week);
    assert.equal(await read('second'), 'second');
    assert.deepEqual(report()['profile.cold'].signals, {
        'shared.ttlElapsed': counts(1),
    });

    // Simulate a hit near expiry followed by a cold lookup after the
    // remaining TTL. The hit must not restart a seven-day clock.
    main.run('EXPIRE', payload, '30');
    assert.equal(await read('unused'), 'second');
    assert.ok(main.run('TTL', payload) <= 30);
    main.run('EXPIRE', payload, '0');
    advance();
    assert.equal(await read(null), null);
    assert.deepEqual(report(), {
        'profile.hit': counts(1),
        'profile.cold': {
            ...counts(1),
            signals: { 'shared.ttlElapsed': counts(1) },
        },
    });
    advance(week);
    await read(null);
    assert.deepEqual(report()['profile.cold'].signals, {
        'shared.unknown': counts(1),
    });
});

test('separates build scopes, bounds history and never infers expiry from refused fills', async (t) => {
    const { report, logs, advance } = capture(t, 2037);
    Object.assign(process.env, {
        TEST_ENV: '1',
        GREDICE_TEST_PUBLIC_CACHE: '1',
        POSTGRES_URL: 'postgres://fixture.invalid/test',
        GREDICE_SILO_KV_REST_API_URL: 'http://127.0.0.1:1',
        GREDICE_SILO_KV_REST_API_TOKEN: 'test',
        PLANTS_SILO_KV_REST_API_URL: 'http://127.0.0.1:2',
        PLANTS_SILO_KV_REST_API_TOKEN: 'test',
    });
    const main = redisFailFastClient('gredice', { timeoutMs: 2000 });
    const witness = redisFailFastClient('plants', { timeoutMs: 2000 });
    assert.ok(main && witness);
    t.mock.method(
        main,
        'eval',
        async (_script: string, _keys: string[], args: unknown[]) =>
            args.length === 5 ? 0 : ['epoch/current'],
    );
    t.mock.method(witness, 'eval', async () => ['epoch/witness']);
    const read = (key: string) =>
        publicReadCached(key, async () => 'private', ['gardens']);
    const first = 'profile:v4:private-user';
    await read(first);
    assert.deepEqual(report()['profile.cold'].signals, {
        'deployment.firstSeen': counts(1),
    });
    advance(week);
    await read(first);
    assert.deepEqual(report()['profile.cold'].signals, {
        'deployment.unknown': counts(1),
    });
    process.env.POSTGRES_URL = 'postgres://fixture.invalid/other';
    advance();
    await read(first);
    assert.deepEqual(report()['profile.cold'].signals, {
        'deployment.firstSeen': counts(1),
    });
    process.env.VERCEL_DEPLOYMENT_ID = 'private-next';
    advance();
    await read(first);
    assert.deepEqual(report()['profile.cold'].signals, {
        'deployment.firstSeen': counts(1),
    });
    delete process.env.VERCEL_DEPLOYMENT_ID;
    delete process.env.VERCEL_GIT_COMMIT_SHA;
    delete process.env.VERCEL;
    for (let i = 0; i < 600; i++) await read(`profile:private-${i}`);
    assert.equal(logs.mock.callCount(), 4);
    advance();
    await read('profile:private-0');
    const row = report()['profile.cold'];
    assert.equal(row.reads, 601);
    assert.ok(row.signals['instance.firstSeen'].reads <= 512);
    assert.ok(row.signals['instance.unknown'].reads >= 89);
    assert.equal(Object.keys(row.signals).length, 2);
    assert.doesNotMatch(
        JSON.stringify(logs.mock.calls),
        /private|profile:|public-read|[a-f0-9]{32}/i,
    );
});
