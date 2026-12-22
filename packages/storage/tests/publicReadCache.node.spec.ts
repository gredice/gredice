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
    getCmsPages,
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
    type PublicReadCacheObservation,
    publicReadCached,
    publicWriteFence,
} from '../src/cache/publicReadCache';
import {
    publicCatalogTables,
    publicGardenTables,
    publicLeaderboardTables,
    publicProfileTables,
} from '../src/cache/publicReadTables';
import { publicMutationTables } from '../src/cache/publicWriteFence';
import { checkProfileInvalidation } from './helpers/publicProfileInvalidation';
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
        publicMutationTables('insert into live_domain_outbox default values'),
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
        const state = {
            unavailable: false,
            rejectActivation: false,
            requests: 0,
            bytes: 0,
        };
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
                const reply = JSON.stringify(payload);
                state.requests++;
                state.bytes +=
                    Buffer.byteLength(raw) + Buffer.byteLength(reply);
                res.end(reply);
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
            keyCount: () => command(['DBSIZE']),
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
                        /^cmdstat_(eval|hget|hmget|hsetnx|hexists|hset|expire|pttl|hincrby|hdel):calls=(\d+)/gm,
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
    const env = process.env;
    process.env = { ...env, VERCEL_ENV: 'production' };
    function deploy(build: string) {
        process.env.VERCEL_GIT_COMMIT_SHA = `commit-${build}`;
        process.env.VERCEL_DEPLOYMENT_ID = `deploy-${build}`;
    }
    deploy('a');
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
            process.env = env;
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
    let count = 0;
    const observation: PublicReadCacheObservation = { outcome: 'fallback' };
    const read = (origin = async () => ++count) =>
        publicReadCached(
            'garden:featured-ids:v1',
            origin,
            publicGardenTables,
            undefined,
            undefined,
            observation,
        );
    assert.equal(await read(), 1);
    assert.equal(observation.outcome, 'miss');
    const afterCold = commandCounts();
    deploy('b');
    assert.equal(
        await read(),
        1,
        'a compatible build must reuse the warm entry',
    );
    const afterWarm = commandCounts();
    assert.equal(observation.outcome, 'hit');
    const cold = afterCold.map((calls, i) => calls - beforeCold[i]);
    const warm = afterWarm.map((calls, i) => calls - afterCold[i]);
    assert.deepEqual(cold, [8, 3]);
    assert.deepEqual(warm, [4, 3]);
    t.diagnostic(
        JSON.stringify({
            dependencies: publicGardenTables.length,
            originReadsAcrossTwoBuilds: count,
            coldCommands: cold,
            warmCommands: warm,
        }),
    );
    // Raw SQL, even a zero-row change, takes its fence before the statement.
    await db.execute(sql`update gardens set is_public = false where false`);
    assert.equal(await read(), 2);
    assert.equal(await read(), 2);
    const started = Promise.withResolvers<void>();
    const resumed = Promise.withResolvers<void>();
    const raced = (origin: () => Promise<string>) =>
        publicReadCached(
            'garden:featured-summaries:v1',
            origin,
            publicGardenTables,
        );
    const fill = raced(async () => {
        started.resolve();
        await resumed.promise;
        return 'old';
    });
    await started.promise;
    deploy('a');
    await db.transaction(async (tx) => {
        await tx.execute(sql`update gardens set is_public = false where false`);
        assert.equal(await read(async () => 99), 99);
        assert.equal(observation.outcome, 'fallback');
    });
    resumed.resolve();
    await fill;
    assert.equal(await raced(async () => 'new'), 'new');
    deploy('b');
    assert.equal(await raced(async () => 'unexpected miss'), 'new');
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
        await assert.rejects(
            read(async () => {
                throw new Error('origin failed');
            }),
            /origin failed/,
        );
        await db.execute(sql`update gardens set is_public = false where false`);
        assert.equal(await read(), before + 1);
        assert.equal(observation.outcome, 'fallback');
        failed.state.unavailable = false;
        assert.equal(await read(), before + 2);
        assert.equal(observation.outcome, 'miss');
        assert.equal(await read(), before + 2);
        assert.equal(observation.outcome, 'hit');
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
    deploy('a');
    assert.equal(await sitemapContainsGarden(), true);
    assert.equal(
        stats.mock.callCount(),
        0,
        'warm directory and cross-build sitemap must not touch Postgres',
    );
    stats.mock.restore();
    await updateGarden({ id: gardenId, isPublic: false });
    deploy('b');
    assert.equal(await pageContainsGarden(), false);
    assert.equal(await sitemapContainsGarden(), false);
    await updateGarden({ id: gardenId, isPublic: true });
    assert.equal(await sitemapContainsGarden(), true);
    await deleteGarden(gardenId);
    assert.equal(await sitemapContainsGarden(), false);

    await t.test(
        'a deployment and preview write save fills without extra probes or traffic',
        async (t) => {
            // Replay the old key and dependency selection with the same scripts,
            // values, writes and two production builds as the reviewed projections.
            const replay = async (legacy: boolean) => {
                const before = stores.map(({ state }) => ({ ...state }));
                const commands = commandCounts();
                let loads = 0;
                const load = async () => {
                    loads++;
                    return ['published'];
                };
                const read = () =>
                    Promise.all([
                        publicReadCached(
                            'users:public-leaderboard:v1',
                            load,
                            legacy
                                ? publicProfileTables
                                : publicLeaderboardTables,
                        ),
                        publicReadCached(
                            legacy
                                ? '["directory-search","rajcica",[],[],21,null]'
                                : '["directory-search","v1","rajcica",[],[],21,null,null]',
                            load,
                            publicCatalogTables,
                        ),
                    ]);
                deploy('a');
                const coldResult = await read();
                deploy('b');
                assert.deepEqual(await read(), coldResult);
                const fence = publicWriteFence();
                await fence.before(['garden_previews']);
                await fence.finish();
                assert.deepEqual(await read(), coldResult);
                return {
                    loads,
                    requests: stores.map(
                        ({ state }, i) => state.requests - before[i].requests,
                    ),
                    bytes: stores.map(
                        ({ state }, i) => state.bytes - before[i].bytes,
                    ),
                    commands: commandCounts().map((n, i) => n - commands[i]),
                };
            };
            const legacy = await replay(true);
            const current = await replay(false);
            t.diagnostic(JSON.stringify({ legacy, current }));
            assert.equal(legacy.loads, 4);
            assert.equal(current.loads, 2);
            for (const [i] of stores.entries()) {
                assert.ok(current.requests[i] <= legacy.requests[i]);
                assert.ok(current.commands[i] <= legacy.commands[i]);
                assert.ok(current.bytes[i] <= legacy.bytes[i]);
            }
        },
    );

    await t.test(
        'both legacy public user projections follow every reviewed revision across builds',
        async () => {
            const keys = [
                `profile:v2:${randomUUID()}`,
                'users:public-leaderboard:v1',
            ];
            const readUsers = (value: string) =>
                Promise.all(
                    keys.map((key) =>
                        publicReadCached(
                            key,
                            async () => value,
                            publicProfileTables,
                        ),
                    ),
                );
            await readUsers('initial');
            for (const table of publicProfileTables) {
                // Even a zero-row statement must fence this dependency in both builds.
                await db.execute(
                    sql`delete from ${sql.identifier(table)} where false`,
                );
                deploy('a');
                assert.deepEqual(await readUsers(table), [table, table]);
                deploy('b');
                assert.deepEqual(await readUsers('stale'), [table, table]);
            }
            for (const failed of stores) {
                failed.state.unavailable = true;
                try {
                    assert.deepEqual(await readUsers('live'), ['live', 'live']);
                } finally {
                    failed.state.unavailable = false;
                }
            }
        },
    );

    await t.test(
        'profile updates narrow only reviewed standalone writes',
        (t) => checkProfileInvalidation(t, stores),
    );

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
    const publishedPage = async () =>
        (await getCmsPages({ state: 'published' })).find(
            (page) => page.id === pageId,
        );
    assert.ok((await publishedPage())?.publishedAt instanceof Date);
    assert.equal((await getPublishedCmsPageBySlug(slug))?.id, pageId);
    const warmCms = t.mock.method(db._.session, 'prepareQuery');
    assert.equal((await getPublishedCmsPageBySlug(slug))?.id, pageId);
    deploy('a');
    assert.ok((await publishedPage())?.publishedAt instanceof Date);
    assert.equal(
        warmCms.mock.callCount(),
        0,
        'warm public CMS must not touch Postgres',
    );
    warmCms.mock.restore();
    await updateCmsPageState(pageId, 'draft');
    deploy('b');
    assert.equal(await publishedPage(), undefined);
    assert.equal(await getPublishedCmsPageBySlug(slug), null);

    await t.test(
        'unique CMS misses share one index and follow publication changes',
        async (t) => {
            const { getCmsPageBySlug, softDeleteCmsPage, updateCmsPage } =
                await import('@gredice/storage');
            const suffix = randomUUID();
            const path = `vodici/${suffix}`;
            const id = await createCmsPage({
                slug: path,
                title: 'Guide',
                content: JSON.stringify([
                    { component: 'Heading1', header: 'Guide' },
                ]),
                metaTitle: 'Guide',
                metaDescription: 'Test guide',
            });
            const reads = t.mock.method(db._.session, 'prepareQuery');
            assert.equal(await getPublishedCmsPageBySlug(path), null);
            assert.equal(
                reads.mock.callCount(),
                1,
                'only the slug projection on cold miss',
            );
            const keys = main.keyCount();
            reads.mock.resetCalls();
            for (let i = 0; i < 20; i++) {
                assert.equal(
                    await getPublishedCmsPageBySlug(`${path}/unknown-${i}`),
                    null,
                );
            }
            assert.equal(
                reads.mock.callCount(),
                0,
                'unique misses must not touch Postgres',
            );
            assert.equal(
                main.keyCount(),
                keys,
                'no Redis key per missing slug',
            );
            assert.equal((await getCmsPageBySlug(path))?.state, 'draft');

            await updateCmsPageState(id, 'published');
            const normalized = ` /Vodiči//${suffix}/ `;
            assert.equal((await getPublishedCmsPageBySlug(normalized))?.id, id);
            const renamed = `${path}/unknown-0`;
            await updateCmsPage({ id, slug: renamed });
            assert.equal(await getPublishedCmsPageBySlug(path), null);
            assert.equal((await getPublishedCmsPageBySlug(renamed))?.id, id);

            witness.state.unavailable = true;
            try {
                reads.mock.resetCalls();
                assert.equal(await getPublishedCmsPageBySlug(path), null);
                assert.ok(
                    reads.mock.callCount() > 0,
                    'a lost witness requires a live read',
                );
            } finally {
                witness.state.unavailable = false;
            }
            await updateCmsPageState(id, 'draft');
            reads.mock.mockImplementationOnce(() => {
                throw new Error('Slug projection unavailable');
            });
            await assert.rejects(
                getPublishedCmsPageBySlug(renamed),
                /Slug projection unavailable/,
            );
            assert.equal(await getPublishedCmsPageBySlug(renamed), null);
            await softDeleteCmsPage(id);
            assert.equal(await getPublishedCmsPageBySlug(renamed), null);
            assert.equal(await getCmsPageBySlug(renamed), undefined);
        },
    );

    await t.test(
        'an oversized CMS index falls back to exact lookups',
        async (t) => {
            const prefix = `index-limit-${randomUUID()}-`;
            await db.execute(sql`
                insert into cms_pages (slug, title, state, published_at, updated_at)
                select ${prefix} || i, 'Page', 'published', now(), now()
                from generate_series(1, 4097) i
            `);
            try {
                assert.equal(await getPublishedCmsPageBySlug(prefix), null);
                const reads = t.mock.method(db._.session, 'prepareQuery');
                const last = `${prefix}4097`;
                assert.equal(
                    (await getPublishedCmsPageBySlug(last))?.slug,
                    last,
                );
                assert.equal(
                    reads.mock.callCount(),
                    1,
                    'no repeat index scan on overflow',
                );
            } finally {
                await db.execute(
                    sql`delete from cms_pages where slug like ${`${prefix}%`}`,
                );
            }
        },
    );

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
    assert.equal(await read(async () => 42), 42);
    assert.equal(observation.outcome, 'fallback');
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
