import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { setTimeout } from 'node:timers/promises';
import {
    applyFarmSnow,
    createAccount,
    createCmsPage,
    createFarm,
    deleteGarden,
    deleteSetting,
    getPublicGardenSitemapSources,
    getPublicGardensPage,
    getPublishedCmsPageBySlug,
    getWeatherForecastFarm,
    getWeatherForecastFarms,
    SettingsKeys,
    updateCmsPageState,
    updateGarden,
} from '@gredice/storage';
import { sql } from 'drizzle-orm';
import {
    managePublicReadCache,
    publicReadCached,
    publicWriteFence,
} from '../src/cache/publicReadCache';
import { publicGardenTables } from '../src/cache/publicReadTables';
import { publicMutationTables } from '../src/cache/publicWriteFence';
import { createTestGarden, ensureFarmId } from './helpers/testHelpers';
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
        ['garden_previews', 'gardens', 'users', 'garden_likes'],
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
        [],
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
    async function startStore(name: string) {
        const socket = join(dir, `${name}.sock`);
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
        let lastEnable: (string | number)[] | undefined;
        function command(args: (string | number)[]) {
            if (args.at(-3) === 'enable') lastEnable = args;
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
        const state = { unavailable: false, rejectActivation: false };
        const server = createServer(async (req, res) => {
            if (state.unavailable) {
                res.writeHead(503).end();
                return;
            }
            let raw = '';
            for await (const chunk of req) raw += chunk;
            try {
                const input = JSON.parse(raw);
                if (state.rejectActivation && input.at(-3) === 'enable') {
                    res.writeHead(503).end();
                    return;
                }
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
        return {
            url: `http://127.0.0.1:${address.port}`,
            state,
            cacheCommandCount() {
                // Count cache commands including EVAL's subcommands, excluding
                // redis-cli connection setup and the INFO measurement itself.
                const stats = execFileSync(
                    'redis-cli',
                    ['--raw', '-s', socket, 'INFO', 'commandstats'],
                    { encoding: 'utf8' },
                );
                return [
                    ...stats.matchAll(
                        /^cmdstat_(eval|hget|hmget|hsetnx|hexists|hset|expire):calls=(\d+)/gm,
                    ),
                ].reduce((sum, match) => sum + Number(match[2]), 0);
            },
            replayEnable() {
                assert.ok(lastEnable);
                return command(lastEnable);
            },
            close() {
                server.closeAllConnections();
                server.close();
                redis.kill();
            },
        };
    }
    const [main, witness] = await Promise.all([
        startStore('a'),
        startStore('b'),
    ]);
    process.env.GREDICE_TEST_PUBLIC_CACHE = '1';
    process.env.GREDICE_SILO_KV_REST_API_URL = main.url;
    process.env.GREDICE_SILO_KV_REST_API_TOKEN = 'test-only';
    process.env.PLANTS_SILO_KV_REST_API_URL = witness.url;
    process.env.PLANTS_SILO_KV_REST_API_TOKEN = 'test-only';
    const db = createTestDb();
    t.after(async () => {
        main.state.unavailable = false;
        witness.state.unavailable = false;
        try {
            await managePublicReadCache('pause');
        } finally {
            delete process.env.GREDICE_TEST_PUBLIC_CACHE;
            main.close();
            witness.close();
            await rm(dir, { recursive: true, force: true });
        }
    });
    // Stop one read activation after the SQL guard commits. Either store must
    // still independently authorize legitimate writes while reads use Postgres.
    main.state.rejectActivation = true;
    await assert.rejects(
        managePublicReadCache('enable'),
        /activation requires both witnesses/,
    );
    main.state.rejectActivation = false;
    const interrupted = await managePublicReadCache('status');
    assert.equal(interrupted.enabled, false);
    assert.equal(interrupted.writerProtection, true);
    assert.ok(interrupted.witnesses.every((w) => w.canFenceCurrent));
    for (const failed of [main, witness]) {
        failed.state.unavailable = true;
        await db.execute(sql`update gardens set is_public = false where false`);
        failed.state.unavailable = false;
    }
    const enabled = await managePublicReadCache('enable');
    assert.ok(enabled.enabled);
    assert.ok(enabled.writerProtection);
    t.after(() => deleteSetting(SettingsKeys.FarmSnowHour));
    const farmId = await createFarm({
        name: 'Weather projection',
        latitude: 46,
        longitude: 17,
    });
    const prepares = t.mock.method(db._.session, 'prepareQuery');
    await getWeatherForecastFarms();
    assert.equal(prepares.mock.callCount(), 1);
    assert.equal(
        (await getWeatherForecastFarm(String(farmId)))?.snowAccumulation,
        0,
    );
    await getWeatherForecastFarm('unknown');
    await getWeatherForecastFarms();
    assert.equal(
        prepares.mock.callCount(),
        1,
        'one cold farm read shared by cron, now and alerts',
    );
    await applyFarmSnow(new Date('2026-01-01T00:00Z'), [
        { farmId, previousSnow: 0, newSnow: 1 },
    ]);
    prepares.mock.resetCalls();
    await getWeatherForecastFarms({ warmOnly: true });
    assert.equal(
        (await getWeatherForecastFarm(String(farmId)))?.snowAccumulation,
        1,
    );
    assert.equal(
        prepares.mock.callCount(),
        1,
        'one refill after the snow write fence closes',
    );
    prepares.mock.restore();

    const stores = [main, witness];
    const commandCounts = () =>
        stores.map((store) => store.cacheCommandCount());
    const beforeCold = commandCounts();
    let originReads = 0;
    const wideProjection = () =>
        publicReadCached(
            'garden-command-count',
            async () => ++originReads,
            publicGardenTables,
        );
    assert.equal(await wideProjection(), 1);
    const afterCold = commandCounts();
    assert.equal(await wideProjection(), 1);
    const afterWarm = commandCounts();
    const cold = afterCold.map((calls, i) => calls - beforeCold[i]);
    const warm = afterWarm.map((calls, i) => calls - afterCold[i]);
    assert.deepEqual(cold, [8, 3]);
    assert.deepEqual(warm, [4, 3]);
    t.diagnostic(
        JSON.stringify({
            dependencies: publicGardenTables.length,
            coldCommands: cold,
            warmCommands: warm,
        }),
    );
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
    // Writers with disjoint reachable stores still invalidate every warm copy.
    main.state.unavailable = true;
    const left = publicWriteFence();
    assert.equal(await left.before(['gardens']), true);
    main.state.unavailable = false;
    witness.state.unavailable = true;
    const right = publicWriteFence();
    assert.equal(await right.before(['gardens']), true);
    witness.state.unavailable = false;
    const pending = await managePublicReadCache('status');
    assert.deepEqual(
        pending.witnesses.map((s) => s.pendingWriters?.gardens),
        [1, 1],
    );
    await left.finish();
    assert.equal(await read(), 6);
    await right.finish();
    assert.equal(await read(), 7);
    assert.equal(await read(), 7);

    for (const failed of [main, witness]) {
        failed.state.unavailable = true;
        const before = count;
        await db.execute(sql`update gardens set is_public = false where false`);
        assert.equal(await read(), before + 1);
        failed.state.unavailable = false;
        assert.equal(await read(), before + 2);
        assert.equal(await read(), before + 2);
    }
    const accountId = await createAccount();
    const gardenId = await createTestGarden({
        accountId,
        farmId: await ensureFarmId(),
    });
    await updateGarden({ id: gardenId, isPublic: true });
    const pageContainsGarden = async () =>
        (await getPublicGardensPage({ limit: 100 })).items.some(
            (garden) => garden.id === gardenId,
        );
    const sitemapContainsGarden = async () =>
        (await getPublicGardenSitemapSources()).some(
            (garden) => garden.id === gardenId,
        );
    assert.equal(await pageContainsGarden(), true);
    assert.equal(await sitemapContainsGarden(), true);
    const stats = t.mock.method(db._.session, 'prepareQuery');
    assert.equal(await pageContainsGarden(), true);
    assert.equal(await sitemapContainsGarden(), true);
    assert.equal(
        stats.mock.callCount(),
        0,
        'warm public directory and sitemap must not touch Postgres',
    );
    stats.mock.restore();
    await updateGarden({ id: gardenId, isPublic: false });
    assert.equal(await pageContainsGarden(), false);
    assert.equal(await sitemapContainsGarden(), false);
    await updateGarden({ id: gardenId, isPublic: true });
    assert.equal(await sitemapContainsGarden(), true);
    await deleteGarden(gardenId);
    assert.equal(await sitemapContainsGarden(), false);

    const slug = `novosti/dual-witness-${randomUUID()}`;
    const pageId = await createCmsPage({
        slug,
        title: 'Cache smoke',
        contentKind: 'blog',
        category: 'Vodiči',
        state: 'published',
        content: JSON.stringify([
            { component: 'Heading1', header: 'Published' },
        ]),
        metaTitle: 'Cache smoke',
        metaDescription: 'Public description',
    });
    assert.equal((await getPublishedCmsPageBySlug(slug))?.id, pageId);
    const warmCms = t.mock.method(db._.session, 'prepareQuery');
    assert.equal((await getPublishedCmsPageBySlug(slug))?.id, pageId);
    assert.equal(
        warmCms.mock.callCount(),
        0,
        'warm public CMS must not touch Postgres',
    );
    warmCms.mock.restore();
    await updateCmsPageState(pageId, 'draft');
    assert.equal(await getPublishedCmsPageBySlug(slug), null);

    // A worker killed after its pre-write mark leaves a visible pending scope.
    const orphan = publicWriteFence();
    assert.ok(await orphan.before(['cms_pages']));
    main.state.unavailable = true;
    witness.state.unavailable = true;
    await assert.rejects(
        db.execute(sql`update gardens set is_public = false where false`),
        /active cache fence/,
    );
    main.state.unavailable = false;
    const paused = await managePublicReadCache('pause');
    assert.equal(paused.enabled, false);
    assert.equal(paused.writerProtection, false);
    main.state.unavailable = true;
    await db.execute(sql`update gardens set is_public = false where false`);
    main.state.unavailable = false;
    witness.state.unavailable = false;
    assert.equal(
        main.replayEnable(),
        0,
        'a delayed enable cannot overtake the partial pause',
    );
    const bothPaused = await managePublicReadCache('pause');
    assert.ok(
        bothPaused.witnesses.every(
            (w) => w.hasEpoch === false && w.pendingWriters?.cms_pages === 1,
        ),
    );
    const recovered = await managePublicReadCache('recover');
    assert.ok(
        recovered.witnesses.every(
            (w) =>
                w.hasEpoch === false &&
                Object.keys(w.pendingWriters ?? {}).length === 0,
        ),
    );
    assert.equal(
        witness.replayEnable(),
        0,
        'recovery does not resurrect older activations',
    );
    assert.equal((await managePublicReadCache('enable')).enabled, true);
});
