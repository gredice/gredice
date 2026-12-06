import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { open, writeFile } from 'node:fs/promises';
import { setTimeout } from 'node:timers/promises';
import { publicIdToUserId } from '@gredice/js/publicId';
import {
    closeStorage,
    gardenPreviews,
    gardens,
    grediceCacheKeys,
    storage,
    users,
} from '@gredice/storage';
import { and, eq, sql } from 'drizzle-orm';
import { assertDisposableStorageTestDatabase } from '../../../../packages/storage/tests/testDatabaseGuard';
import {
    privateName,
    seedDirectory,
    seedFieldHistory,
    temporaryName,
} from '../garden-directory/fixtures.mts';
import { startRedisRest } from '../garden-directory/redisRest.mts';

assertDisposableStorageTestDatabase();
assert.notEqual(process.env.GREDICE_TEST_DB_PROVIDER, 'pglite');
delete process.env.GREDICE_SILO_KV_REST_API_URL;
delete process.env.GREDICE_SILO_KV_REST_API_TOKEN;
const warmSamples = Number(process.env.GREDICE_FEATURED_WARM_SAMPLES ?? '96');
const rankingSamples = Number(
    process.env.GREDICE_FEATURED_RANKING_SAMPLES ?? '48',
);
const coldSamples = Number(process.env.GREDICE_FEATURED_COLD_SAMPLES ?? '30');
for (const n of [warmSamples, rankingSamples, coldSamples])
    assert(Number.isInteger(n) && n >= 6);
const port = process.env.GREDICE_FEATURED_PORT ?? '3486';
const token = randomBytes(32).toString('hex');
const prefix = `featured-benchmark-${token.slice(0, 12)}`;
const rankKey = `${prefix}:${grediceCacheKeys.featuredPublicGardenIds}`;
const countKey = `${prefix}:${grediceCacheKeys.publicGardenActivePlantCounts}`;
const redis = await startRedisRest(
    Number(process.env.GREDICE_FEATURED_REDIS_PORT ?? '56384'),
);
const logfile = await open(
    process.env.GREDICE_FEATURED_SERVER_LOG ??
        '/tmp/gredice-featured-server.log',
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
            TZ: 'UTC',
            GREDICE_DIRECTORY_CACHE_PREFIX: prefix,
            GREDICE_SILO_KV_REST_API_URL: redis.url,
            GREDICE_SILO_KV_REST_API_TOKEN: token,
            GREDICE_FEATURED_SUMMARIES_BENCHMARK_SECRET: token,
        },
        stdio: ['ignore', logfile.fd, logfile.fd],
    },
);
const app = `http://127.0.0.1:${port}`;
const path = '/api/gardens/public/featured/summaries';
const origin = 'https://www.gredice.com';
const trace = 'bb4b532e-8c47-4160-8a3a-b60cf94b5a2e';
const modes = ['baseline', 'typescript', 'go'] as const;
type Mode = (typeof modes)[number];
type Tier = 'warm' | 'ranking-miss' | 'full-miss';
type Reading = Record<Mode, number>;
type Result = {
    items: Array<{
        garden: { id: number; name: string };
        owner: {
            publicId: string;
            displayName: string;
            avatarUrl: string | null;
            achievementCount: number;
        } | null;
        dayPreviewImageUrl: string | null;
        nightPreviewImageUrl: string | null;
    }>;
};
const orders = [
    ['baseline', 'typescript', 'go'],
    ['typescript', 'go', 'baseline'],
    ['go', 'baseline', 'typescript'],
    ['go', 'typescript', 'baseline'],
    ['typescript', 'baseline', 'go'],
    ['baseline', 'go', 'typescript'],
] as const;

async function request(mode: Mode, tier: Tier, method = 'GET', traceID = '') {
    if (tier !== 'warm') {
        await redis.command(
            tier === 'full-miss'
                ? ['DEL', rankKey, countKey]
                : ['DEL', rankKey],
        );
    }
    const started = performance.now();
    const response = await fetch(app + path, {
        method,
        headers: {
            Origin: origin,
            'X-Gredice-Featured-Benchmark-Mode': mode,
            'X-Gredice-Featured-Benchmark-Token': token,
            'X-Gredice-Featured-Trace': traceID,
        },
    });
    const raw = await response.text();
    const ms = performance.now() - started;
    assert.equal(response.status, 200, `${mode}, ${tier}: ${raw}`);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.equal(response.headers.get('access-control-allow-origin'), origin);
    assert.equal(
        response.headers.get('access-control-allow-credentials'),
        'true',
    );
    assert.match(response.headers.get('vary') ?? '', /\borigin\b/i);
    assert.equal(
        response.headers.get('x-gredice-featured-trace'),
        traceID === trace ? trace : null,
    );
    assert.equal(
        response.headers.get('x-gredice-benchmark-runtime'),
        mode === 'typescript' ? 'TypeScript' : null,
    );
    const timing = response.headers.get('server-timing') ?? '';
    assert.match(timing, /^featured-summaries;dur=\d+\.\d/u);
    if (mode === 'go') {
        assert.match(
            timing,
            tier === 'warm' ? /NativeGoHit/u : /NativeGoMiss/u,
        );
    }
    assert(Buffer.byteLength(raw) < 10_000);
    for (const value of [
        privateName,
        temporaryName,
        'hidden-preview-revision',
        'accountId',
        'userName',
        'raisedBeds',
    ]) {
        assert(!raw.includes(value), `${mode} disclosed ${value}`);
    }
    return { ms, raw };
}

function parse(raw: string): Result {
    return JSON.parse(raw);
}

function percentile(values: number[], p: number) {
    const value = values.toSorted((a, b) => a - b)[
        Math.ceil(values.length * p) - 1
    ];
    assert(value !== undefined);
    return value;
}

function paired95(rounds: Reading[], p: number) {
    let state = 0x7d2c17;
    const differences: number[] = [];
    for (let bootstrap = 0; bootstrap < 3_000; bootstrap++) {
        const ts: number[] = [];
        const go: number[] = [];
        for (let draw = 0; draw < rounds.length; draw++) {
            state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
            const round = rounds[Math.floor((state / 2 ** 32) * rounds.length)];
            assert(round);
            ts.push(round.typescript);
            go.push(round.go);
        }
        differences.push(percentile(go, p) - percentile(ts, p));
    }
    return [percentile(differences, 0.025), percentile(differences, 0.975)];
}

async function checkCacheWriter(writer: Mode, expected: Result) {
    const cold = await request(writer, 'full-miss');
    assert.deepEqual(parse(cold.raw), expected);
    for (const key of [rankKey, countKey]) {
        const ttl = await redis.command(['TTL', key]);
        assert(typeof ttl === 'number' && ttl >= 2290 && ttl <= 3105);
        const payload = await redis.command(['GET', key]);
        assert(typeof payload === 'string');
        assert.match(payload, /"__grediceCacheEnvelope":"v1(?:-br)?"/u);
    }
    for (const reader of modes) {
        assert.deepEqual(parse((await request(reader, 'warm')).raw), expected);
    }
    for (const reader of modes) {
        assert.deepEqual(
            parse((await request(reader, 'ranking-miss')).raw),
            expected,
        );
    }
}

async function compare(
    fixture: string,
    fields: number,
    events: number,
    expected: Result,
) {
    for (const writer of modes) await checkCacheWriter(writer, expected);
    const summaries = [];
    for (const [tier, samples] of [
        ['warm', warmSamples],
        ['ranking-miss', rankingSamples],
        ['full-miss', coldSamples],
    ] as const) {
        const raw: Reading[] = [];
        for (let index = 0; index < samples; index++) {
            const order = orders[index % orders.length];
            assert(order);
            const round = { baseline: 0, typescript: 0, go: 0 };
            for (const mode of order) {
                const reading = await request(mode, tier);
                assert.deepEqual(
                    parse(reading.raw),
                    expected,
                    `${fixture}: ${mode}, ${tier}`,
                );
                round[mode] = reading.ms;
            }
            raw.push(round);
        }
        const metrics = Object.fromEntries(
            modes.map((mode) => {
                const readings = raw.map((round) => round[mode]);
                return [
                    mode,
                    {
                        p50: percentile(readings, 0.5),
                        p95: percentile(readings, 0.95),
                    },
                ];
            }),
        );
        const summary = {
            fixture,
            fields,
            events,
            tier,
            samples,
            metrics,
            intervals95GoMinusTypeScript: {
                p50: paired95(raw, 0.5),
                p95: paired95(raw, 0.95),
            },
        };
        console.log(JSON.stringify(summary));
        summaries.push({ ...summary, raw });
    }
    return summaries;
}

async function checkLiveMetadata(expected: Result) {
    const featured = expected.items[0];
    assert(featured && expected.items.length === 10);
    assert.equal(featured.garden.name, 'Fixture garden 0');
    assert.equal(featured.owner?.displayName, 'Korisnik Gredica');
    assert.equal(
        featured.dayPreviewImageUrl,
        'https://example.test/preview-day.webp',
    );
    assert.equal(
        featured.nightPreviewImageUrl,
        'https://example.test/preview-night.webp',
    );
    assert.match(featured.owner.publicId, /^u_[A-Za-z0-9_-]+$/u);
    const id = featured.garden.id;
    const db = storage();
    const userId = publicIdToUserId(featured.owner.publicId);
    assert(userId);

    await redis.command(['DEL', countKey]);
    for (const mode of modes)
        assert.deepEqual(parse((await request(mode, 'warm')).raw), expected);
    assert.equal(await redis.command(['GET', countKey]), null);

    await db
        .update(users)
        .set({ displayName: '\uFEFF  Vrtlar  \u00A0' })
        .where(eq(users.id, userId));
    try {
        for (const mode of modes) {
            const response = parse((await request(mode, 'warm')).raw);
            assert.deepEqual(response.items[0]?.owner, {
                ...featured.owner,
                displayName: 'Vrtlar',
            });
        }
    } finally {
        await db
            .update(users)
            .set({ displayName: privateName })
            .where(eq(users.id, userId));
    }

    await db
        .update(gardenPreviews)
        .set({ imageUrl: 'https://example.test/replacement.webp' })
        .where(
            and(
                eq(gardenPreviews.gardenId, id),
                eq(gardenPreviews.phase, 'day'),
            ),
        );
    try {
        for (const mode of modes) {
            const response = parse((await request(mode, 'warm')).raw);
            assert.equal(
                response.items[0]?.dayPreviewImageUrl,
                'https://example.test/replacement.webp',
            );
            assert.equal(
                response.items[0]?.nightPreviewImageUrl,
                featured.nightPreviewImageUrl,
            );
            assert.deepEqual(response.items[0]?.owner, featured.owner);
        }
    } finally {
        await db
            .update(gardenPreviews)
            .set({ imageUrl: featured.dayPreviewImageUrl })
            .where(
                and(
                    eq(gardenPreviews.gardenId, id),
                    eq(gardenPreviews.phase, 'day'),
                ),
            );
    }

    await db.update(gardens).set({ isPublic: false }).where(eq(gardens.id, id));
    try {
        for (const mode of modes) {
            assert.deepEqual(parse((await request(mode, 'warm')).raw), {
                items: expected.items.slice(1),
            });
        }
    } finally {
        await db
            .update(gardens)
            .set({ isPublic: true })
            .where(eq(gardens.id, id));
    }
}

async function checkFailure() {
    const db = storage();
    await db.execute(
        sql`ALTER TABLE garden_previews RENAME TO garden_previews_benchmark_unavailable`,
    );
    try {
        for (const mode of modes) {
            const response = await fetch(app + path, {
                headers: {
                    Origin: origin,
                    'X-Gredice-Featured-Benchmark-Mode': mode,
                    'X-Gredice-Featured-Benchmark-Token': token,
                    'X-Gredice-Featured-Trace': trace,
                },
            });
            assert.equal(response.status, 500);
            assert.equal(
                response.headers.get('x-gredice-featured-trace'),
                trace,
            );
            assert.equal(await response.text(), 'Internal Server Error');
        }
    } finally {
        await db.execute(
            sql`ALTER TABLE garden_previews_benchmark_unavailable RENAME TO garden_previews`,
        );
    }
}

try {
    for (let attempt = 0; attempt < 120; attempt++) {
        assert.equal(server.exitCode, null, 'Next.js exited during startup');
        if (
            await fetch(`${app}/robots.txt`)
                .then((res) => res.ok)
                .catch(() => false)
        )
            break;
        if (attempt === 119) throw new Error('Next.js did not start');
        await setTimeout(250);
    }
    const preflight = await fetch(app + path, {
        method: 'OPTIONS',
        headers: { Origin: origin, 'Access-Control-Request-Method': 'GET' },
    });
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers.get('access-control-allow-origin'), origin);
    const direct = await fetch(
        `${app}/api/internal/garden/native-featured-summaries`,
    );
    assert.equal(direct.status, 404);
    for (const mode of modes) {
        assert.deepEqual(
            parse((await request(mode, 'full-miss', 'GET', trace)).raw),
            { items: [] },
        );
        assert.equal(
            (await request(mode, 'warm', 'HEAD', 'private@example.test')).raw,
            '',
        );
    }
    const rows = await seedDirectory();
    const ordinary = await seedFieldHistory(rows, 8, 1);
    const expected = parse((await request('baseline', 'full-miss')).raw);
    await checkLiveMetadata(expected);
    const results = await compare(
        'ordinary',
        ordinary.fields,
        ordinary.events,
        expected,
    );
    if (process.env.GREDICE_FEATURED_ORDINARY_ONLY !== '1') {
        const extra = await seedFieldHistory(rows, 22, 3);
        const dense = parse((await request('baseline', 'full-miss')).raw);
        results.push(
            ...(await compare(
                'event-heavy',
                ordinary.fields + extra.fields,
                ordinary.events + extra.events,
                dense,
            )),
        );
    }
    await checkFailure();
    if (process.env.GREDICE_FEATURED_OUTPUT)
        await writeFile(
            process.env.GREDICE_FEATURED_OUTPUT,
            `${JSON.stringify(results, null, 2)}\n`,
        );
} finally {
    if (server.exitCode === null) {
        const exited = once(server, 'exit');
        server.kill();
        await exited;
    }
    redis.close();
    await logfile.close();
    await closeStorage();
}
