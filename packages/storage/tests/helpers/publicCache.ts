import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { TestContext } from 'node:test';
import { setTimeout } from 'node:timers/promises';
import { redisFailFastClient } from '@gredice/storage';
import { createTestDb } from '../testDb';

// Run the real read and write scripts against two private sockets. Neither
// Upstash nor a change to the database's cache activation setting is needed.
async function installWitness(t: TestContext, name: 'plants' | 'gredice') {
    const dir = await mkdtemp(join(tmpdir(), 'cache-'));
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
        client,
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

export async function preparePublicCache(t: TestContext) {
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
        installWitness(t, 'gredice'),
        installWitness(t, 'plants'),
    ]);
    // Only the two mocked fail-fast clients should see Redis credentials.
    delete process.env.GREDICE_SILO_KV_REST_API_URL;
    delete process.env.PLANTS_SILO_KV_REST_API_URL;
    return { db: createTestDb(), main, witness };
}
