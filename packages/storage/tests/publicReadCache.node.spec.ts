import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { setTimeout } from 'node:timers/promises';
import { sql } from 'drizzle-orm';
import {
    managePublicReadCache,
    publicReadCached,
    publicWriteFence,
} from '../src/cache/publicReadCache';
import { publicMutationTables } from '../src/cache/publicWriteFence';
import { createTestDb } from './testDb';

test('detects tracked Drizzle writes, raw CTEs, and bulk operations', () => {
    assert.deepEqual(
        publicMutationTables('select 1', {
            type: 'update',
            tables: ['gardens'],
        }),
        ['gardens'],
    );
    assert.deepEqual(
        publicMutationTables(
            'WITH changed AS (UPDATE "public"."garden_previews" SET x=1) DELETE FROM public.gardens',
        ),
        ['garden_previews', 'gardens'],
    );
    assert.deepEqual(
        publicMutationTables('select * from gardens for update'),
        [],
    );
    assert.deepEqual(
        publicMutationTables('insert into status_live_events values (1)'),
        [],
    );
    assert.ok(
        publicMutationTables('truncate table gardens, users').includes(
            'gardens',
        ),
    );
    const insert =
        'insert into "events" ("id", "type", "data") values (default, $1, $2) returning "id"';
    assert.deepEqual(
        publicMutationTables(insert, undefined, [
            'delivery.request.created',
            '{}',
        ]),
        ['events'],
    );
    assert.ok(
        publicMutationTables(insert, undefined, [
            'raisedBedField.plantPlace',
            '{}',
        ]).includes('events:garden'),
    );
    assert.ok(
        publicMutationTables('delete from events where id=1').includes(
            'events:plant-placements',
        ),
    );
});

test('public reads, committed writes, cold-fill races, and unavailable Redis', async (t) => {
    if (
        spawnSync('redis-server', ['--version']).status !== 0 ||
        spawnSync('redis-cli', ['--version']).status !== 0
    ) {
        t.skip('A disposable redis-server and redis-cli are required.');
        return;
    }
    const dir = await mkdtemp(join(tmpdir(), 'public-cache-'));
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
    function command(args: (string | number)[]) {
        return JSON.parse(
            execFileSync(
                'redis-cli',
                ['--json', '-s', socket, ...args.map(String)],
                { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
            ),
        );
    }
    for (let i = 0; ; i++) {
        try {
            command(['PING']);
            break;
        } catch {
            assert.ok(i < 100);
            await setTimeout(10);
        }
    }

    let unavailable = false;
    const server = createServer(async (req, res) => {
        if (unavailable) {
            res.writeHead(503).end();
            return;
        }
        let raw = '';
        for await (const chunk of req) raw += chunk;
        try {
            const input = JSON.parse(raw);
            const payload = Array.isArray(input[0])
                ? input.map((args: (string | number)[]) => ({
                      result: command(args),
                  }))
                : { result: command(input) };
            res.setHeader('content-type', 'application/json');
            res.end(JSON.stringify(payload));
        } catch {
            res.writeHead(500).end();
        }
    });
    await new Promise<void>((resolve) =>
        server.listen(0, '127.0.0.1', resolve),
    );
    const address = server.address();
    assert.ok(address && typeof address === 'object');
    process.env.GREDICE_TEST_PUBLIC_CACHE = '1';
    process.env.GREDICE_SILO_KV_REST_API_URL = `http://127.0.0.1:${address.port}`;
    process.env.GREDICE_SILO_KV_REST_API_TOKEN = 'test-only';
    const db = createTestDb();
    await managePublicReadCache('enable');
    t.after(async () => {
        unavailable = false;
        try {
            await managePublicReadCache('pause');
        } finally {
            delete process.env.GREDICE_TEST_PUBLIC_CACHE;
            server.closeAllConnections();
            server.close();
            redis.kill();
            await rm(dir, { recursive: true, force: true });
        }
    });
    let count = 0;
    const read = () =>
        publicReadCached('garden-1-test', async () => ++count, ['gardens']);
    assert.equal(await read(), 1);
    assert.equal(await read(), 1);
    // Raw SQL, even a zero-row change, takes its fence before the statement.
    await db.execute(sql`update gardens set is_public = false where false`);
    assert.equal(await read(), 2);
    assert.equal(await read(), 2);
    const started = Promise.withResolvers<void>();
    const resumed = Promise.withResolvers<void>();
    const fill = publicReadCached('race', async () => {
        started.resolve();
        await resumed.promise;
        return 'old';
    }, ['gardens']);
    await started.promise;
    await db.transaction(async (tx) => {
        await tx.execute(sql`update gardens set is_public = false where false`);
        assert.equal(
            await publicReadCached('garden-1-test', async () => 99, [
                'gardens',
            ]),
            99,
        );
    });
    resumed.resolve();
    await fill;
    assert.equal(
        await publicReadCached('race', async () => 'new', ['gardens']),
        'new',
    );
    const first = publicWriteFence(),
        second = publicWriteFence();
    await Promise.all([first.before(['gardens']), second.before(['gardens'])]);
    await first.finish();
    assert.equal(await read(), 3);
    assert.equal(await read(), 4);
    await second.finish();
    assert.equal(await read(), 5);
    assert.equal(await read(), 5);
    unavailable = true;
    assert.equal(await read(), 6);
    await assert.rejects(
        db.execute(sql`update gardens set is_public = false where false`),
        /active cache fence/,
    );
    unavailable = false;
    await managePublicReadCache('pause');
    unavailable = true;
    await db.execute(sql`update gardens set is_public = false where false`);
});
