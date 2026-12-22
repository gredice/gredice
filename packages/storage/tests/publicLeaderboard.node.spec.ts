import assert from 'node:assert/strict';
import test from 'node:test';
import {
    publicLeaderboardTables,
    publicProfileTables,
    publicReadCached,
    publicReadDatabaseIdentity,
} from '@gredice/storage';
import {
    isSharedPublicProjection,
    publicReadDependencies,
} from '../src/cache/publicReadProjections';
import { preparePublicCache } from './helpers/publicCache';

const key = 'users:public-leaderboard:v1';

test('only the reviewed leaderboard dependencies and key share results', () => {
    const tables = [
        'accounts',
        'users',
        'account_users',
        'account_achievements',
        'community_edit_requests',
    ];
    const deps = publicReadDependencies(tables);
    assert.equal(publicReadDependencies(publicLeaderboardTables), deps);
    assert.ok(isSharedPublicProjection(key, deps));
    assert.ok(!isSharedPublicProjection(`${key}:private`, deps));
    for (const omitted of tables) {
        const partial = tables.filter((table) => table !== omitted);
        assert.ok(
            !isSharedPublicProjection(key, publicReadDependencies(partial)),
        );
    }
});

test('leaderboard uses two probes, preserves legacy isolation and follows either witness', async (t) => {
    const env = process.env;
    t.after(() => {
        process.env = env;
    });
    process.env = {
        ...env,
        VERCEL_ENV: 'production',
        VERCEL_DEPLOYMENT_ID: 'deploy-a',
    };
    const fixture = await preparePublicCache(t);
    if (!fixture) return;
    const { main, witness } = fixture;
    const control = `public-read:v2:{${publicReadDatabaseIdentity()}}`;
    const primary = t.mock.method(main.client, 'eval');
    const secondary = t.mock.method(witness.client, 'eval');
    const read = (
        value: string,
        tables: readonly string[] = publicLeaderboardTables,
    ) => publicReadCached(key, async () => value, tables);

    assert.equal(await read('legacy', publicProfileTables), 'legacy');
    assert.equal(await read('current'), 'current');
    process.env.VERCEL_DEPLOYMENT_ID = 'deploy-b';
    assert.equal(await read('miss'), 'current');
    assert.equal(await read('miss', publicProfileTables), 'legacy');
    assert.equal(primary.mock.callCount(), 6, 'four probes and two fills');
    assert.equal(secondary.mock.callCount(), 4);
    assert.equal(main.run('DBSIZE'), 3, 'two payloads and control');
    assert.equal(witness.run('DBSIZE'), 1);
    const revisionBytes = (tables: readonly string[]) => {
        const payload = main.fills.get(publicReadDependencies(tables));
        assert.ok(payload);
        return (
            main.run('HSTRLEN', payload, 'version') +
            main.run('HSTRLEN', payload, 'witness')
        );
    };
    assert.ok(
        revisionBytes(publicLeaderboardTables) <
            revisionBytes(publicProfileTables),
    );

    for (const store of [main, witness]) {
        for (const table of publicLeaderboardTables) {
            const value = `${store === main ? 'main' : 'witness'}-${table}`;
            store.run('HSET', control, `rev:${table}`, value);
            assert.equal(await read(value), value);
            assert.equal(await read('miss'), value);
        }
        store.unavailable = true;
        assert.equal(await read('live'), 'live');
        store.unavailable = false;
    }
    assert.equal(await read('rollback', publicProfileTables), 'rollback');
});
