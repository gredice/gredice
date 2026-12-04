import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { open, writeFile } from 'node:fs/promises';
import { setTimeout } from 'node:timers/promises';
import { grediceCacheKeys } from '@gredice/storage';
import { Pool } from 'pg';
import { assertDisposableStorageTestDatabase } from '../../../../packages/storage/tests/testDatabaseGuard';
import { startRedisRest } from '../garden-directory/redisRest.mts';

const samples = Number(process.env.GREDICE_PLANT_STATISTICS_SAMPLES ?? '180');
const output = process.env.GREDICE_PLANT_STATISTICS_OUTPUT;
const port = process.env.GREDICE_PLANT_STATISTICS_PORT ?? '3488';
const redisPort = Number(
    process.env.GREDICE_PLANT_STATISTICS_REDIS_PORT ?? '56382',
);
assert(Number.isInteger(samples) && samples >= 6);
assertDisposableStorageTestDatabase();
assert.notEqual(process.env.GREDICE_TEST_DB_PROVIDER, 'pglite');

const token = randomBytes(32).toString('hex');
const cachePrefix = `plant-statistics-benchmark-${token.slice(0, 12)}`;
const key = `${cachePrefix}:${grediceCacheKeys.publicPlantStatistics}`;
const redis = await startRedisRest(redisPort);
const pool = new Pool({ connectionString: process.env.POSTGRES_URL });
const logfile = await open(
    process.env.GREDICE_PLANT_STATISTICS_SERVER_LOG ??
        '/tmp/gredice-plant-statistics-server.log',
    'w',
);
const server = spawn(
    process.execPath,
    [
        'node_modules/next/dist/bin/next',
        'start',
        '--hostname',
        '127.0.0.1',
        '--port',
        port,
    ],
    {
        env: {
            ...process.env,
            VERCEL_ENV: '',
            GREDICE_DIRECTORY_CACHE_PREFIX: cachePrefix,
            GREDICE_SILO_KV_REST_API_URL: redis.url,
            GREDICE_SILO_KV_REST_API_TOKEN: token,
            GREDICE_PLANT_STATISTICS_BENCHMARK_SECRET: token,
        },
        stdio: ['ignore', logfile.fd, logfile.fd],
    },
);
const origin = 'https://www.gredice.com';
const url = `http://127.0.0.1:${port}/api/data/statistics/plants`;
const orders = [
    ['baseline', 'typescript', 'go'],
    ['typescript', 'go', 'baseline'],
    ['go', 'baseline', 'typescript'],
    ['go', 'typescript', 'baseline'],
    ['typescript', 'baseline', 'go'],
    ['baseline', 'go', 'typescript'],
] as const;
const modes = orders[0];
type Mode = (typeof modes)[number];
type CacheTier = 'Hit' | 'Miss';
type Round = Record<Mode, number>;
type Counts = {
    totalPlants: number;
    totalPlantSorts: number;
    totalPlantedPlants: number;
};

async function request(
    mode: Mode,
    tier: CacheTier,
    method = 'GET',
    removeCache = true,
) {
    if (tier === 'Miss' && removeCache) await redis.command(['DEL', key]);
    const start = performance.now();
    const response = await fetch(url, {
        method,
        headers: {
            Origin: origin,
            'X-Gredice-Plant-Statistics-Mode': mode,
            'X-Gredice-Plant-Statistics-Token': token,
        },
    });
    const raw = await response.text();
    const ms = performance.now() - start;
    assert.equal(response.status, 200, `${mode}, ${tier}: ${raw}`);
    assert.equal(response.headers.get('access-control-allow-origin'), origin);
    assert.equal(
        response.headers.get('access-control-allow-credentials'),
        'true',
    );
    assert.match(response.headers.get('vary') ?? '', /\bOrigin\b/i);
    assert.match(
        response.headers.get('content-type') ?? '',
        /^application\/json\b/,
    );
    const timing = response.headers.get('server-timing');
    if (mode === 'baseline') {
        assert.doesNotMatch(timing ?? '', /plant-statistics/);
    } else {
        const runtime = mode === 'go' ? 'NativeGo' : 'TypeScript';
        assert.equal(timing, `plant-statistics;desc=${runtime}${tier}`);
    }
    return { ms, raw };
}

async function addEvents(plantCount: number, fillerCount: number) {
    for (const [type, count] of [
        ['raisedBedField.plantPlace', plantCount],
        ['raisedBedField.plantStatus', fillerCount],
    ] as const) {
        await pool.query(
            `INSERT INTO events (type, version, aggregate_id, data)
            SELECT $1, 1, 'fixture-field-' || (sample % 1000), '{"source":"benchmark"}'::jsonb
            FROM generate_series(1, $2::integer) AS samples(sample)`,
            [type, count],
        );
    }
    await pool.query('ANALYZE events');
}

async function addEntities() {
    for (const [type, state, deleted, count] of [
        ['plant', 'published', false, 49],
        ['plantSort', 'published', false, 122],
        ['plant', 'draft', false, 11],
        ['plantSort', 'draft', false, 20],
        ['plant', 'published', true, 4],
        ['plantSort', 'published', true, 7],
        ['informationPage', 'published', false, 1200],
    ] as const) {
        await pool.query(
            `INSERT INTO entities (entity_type, state, is_deleted, updated_at)
            SELECT $1, $2, $3, now() FROM generate_series(1, $4::integer)`,
            [type, state, deleted, count],
        );
    }
    await pool.query('ANALYZE entities');
}

function percentile(values: number[], p: number) {
    const value = values.toSorted((a, b) => a - b)[
        Math.ceil(values.length * p) - 1
    ];
    assert(value !== undefined);
    return value;
}

function pairedInterval(rounds: Round[], p: number) {
    let state = 0x7d2c17;
    const differences: number[] = [];
    for (let bootstrap = 0; bootstrap < 4_000; bootstrap++) {
        const go: number[] = [];
        const typescript: number[] = [];
        for (let draw = 0; draw < rounds.length; draw++) {
            state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
            const round = rounds[Math.floor((state / 2 ** 32) * rounds.length)];
            assert(round);
            go.push(round.go);
            typescript.push(round.typescript);
        }
        differences.push(percentile(go, p) - percentile(typescript, p));
    }
    return [percentile(differences, 0.025), percentile(differences, 0.975)];
}

async function checkSharedCache(expected: Counts) {
    for (const writer of modes) {
        const miss = await request(writer, 'Miss');
        assert.deepEqual(JSON.parse(miss.raw), expected);
        const payload = await redis.command(['GET', key]);
        assert.equal(typeof payload, 'string');
        assert.deepEqual(JSON.parse(String(payload)), {
            __grediceCacheEnvelope: 'v1',
            value: [
                expected.totalPlants,
                expected.totalPlantSorts,
                expected.totalPlantedPlants,
            ],
        });
        const ttl = await redis.command(['TTL', key]);
        assert(typeof ttl === 'number' && ttl >= 2294 && ttl <= 3105);
        for (const reader of modes) {
            const hit = await request(reader, 'Hit');
            assert.deepEqual(JSON.parse(hit.raw), expected);
        }
    }
}

async function compare(fixture: string, expected: Counts) {
    await checkSharedCache(expected);
    const results = [];
    for (const tier of ['Hit', 'Miss'] as const) {
        const raw: Round[] = [];
        for (let sample = 0; sample < samples; sample++) {
            const order = orders[sample % orders.length];
            assert(order);
            const round = { baseline: 0, typescript: 0, go: 0 };
            for (const mode of order) {
                const result = await request(mode, tier);
                assert.deepEqual(
                    JSON.parse(result.raw),
                    expected,
                    `${fixture}: ${mode}, ${tier}`,
                );
                round[mode] = result.ms;
            }
            raw.push(round);
        }
        const metrics = Object.fromEntries(
            modes.map((mode) => {
                const values = raw.map((round) => round[mode]);
                return [
                    mode,
                    {
                        p50: percentile(values, 0.5),
                        p95: percentile(values, 0.95),
                    },
                ];
            }),
        );
        const summary = {
            fixture,
            expected,
            tier,
            samples,
            metrics,
            goMinusTypeScriptPaired95Interval: {
                p50: pairedInterval(raw, 0.5),
                p95: pairedInterval(raw, 0.95),
            },
        };
        console.log(JSON.stringify(summary));
        results.push({ ...summary, raw });
    }
    return results;
}

try {
    for (let attempt = 0; attempt < 120; attempt++) {
        assert.equal(server.exitCode, null, 'Next.js exited during startup');
        if (
            await fetch(new URL('/robots.txt', url))
                .then((res) => res.ok)
                .catch(() => false)
        )
            break;
        if (attempt === 119) throw new Error('Next.js did not start');
        await setTimeout(250);
    }

    const preflight = await fetch(url, {
        method: 'OPTIONS',
        headers: { Origin: origin, 'Access-Control-Request-Method': 'GET' },
    });
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers.get('access-control-allow-origin'), origin);
    const unauthorized = await fetch(
        new URL('/api/internal/data/native-plant-statistics', url),
    );
    assert.equal(unauthorized.status, 404);
    await checkSharedCache({
        totalPlants: 0,
        totalPlantSorts: 0,
        totalPlantedPlants: 0,
    });
    for (const mode of modes)
        assert.equal((await request(mode, 'Hit', 'HEAD')).raw, '');

    await addEntities();
    await addEvents(866, 20_000);
    const observed = {
        totalPlants: 49,
        totalPlantSorts: 122,
        totalPlantedPlants: 866,
    };
    const results = await compare('production-count fixture', observed);
    await addEvents(24_134, 80_000);
    // The existing value is shared until the publication/event path invalidates it.
    for (const mode of modes) {
        const older = await request(mode, 'Hit');
        assert.deepEqual(JSON.parse(older.raw), observed);
    }
    results.push(
        ...(await compare('25,000 placements', {
            ...observed,
            totalPlantedPlants: 25_000,
        })),
    );
    await redis.command(['DEL', key]);
    await pool.query(
        'ALTER TABLE events RENAME TO events_benchmark_unavailable',
    );
    try {
        for (const mode of modes) {
            const failure = await fetch(url, {
                headers: {
                    Origin: origin,
                    'X-Gredice-Plant-Statistics-Mode': mode,
                    'X-Gredice-Plant-Statistics-Token': token,
                },
            });
            assert.equal(failure.status, 500);
            assert.equal(
                failure.headers.get('access-control-allow-origin'),
                origin,
            );
            assert.deepEqual(await failure.json(), {
                error: 'Failed to fetch plant statistics',
            });
        }
        assert.equal(await redis.command(['GET', key]), null);
    } finally {
        await pool.query(
            'ALTER TABLE events_benchmark_unavailable RENAME TO events',
        );
    }
    if (output)
        await writeFile(output, `${JSON.stringify(results, null, 2)}\n`);
} finally {
    if (server.exitCode === null) {
        const exited = once(server, 'exit');
        server.kill();
        await exited;
    }
    redis.close();
    await logfile.close();
    await pool.end();
}
