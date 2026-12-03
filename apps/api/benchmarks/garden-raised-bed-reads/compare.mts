import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { access, readFile, writeFile } from 'node:fs/promises';
import { createConnection, createServer } from 'node:net';
import { arch, cpus, platform, release } from 'node:os';
import { join } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { getAchievementDefinitions } from '@gredice/js/achievements';
import { closeStorage } from '@gredice/storage';
import { publicGardenRaisedBedsQuery } from '../../../../packages/storage/src/repositories/publicGardenRaisedBedsQuery';
import { assertDisposableStorageTestDatabase } from '../../../../packages/storage/tests/testDatabaseGuard';
import { type Fixture, makeFixtures, privateValues } from './fixtures.mts';

const { values } = parseArgs({
    options: {
        samples: { type: 'string', default: '60' },
        'cold-restarts': { type: 'string', default: '3' },
        'concurrent-rounds': { type: 'string', default: '12' },
        output: { type: 'string' },
        'seed-only': { type: 'boolean' },
    },
});
const samples = boundedInteger(values.samples, 20, 200);
const coldRestarts = boundedInteger(values['cold-restarts'], 0, 10);
const concurrentRounds = boundedInteger(values['concurrent-rounds'], 0, 40);
const apiRoot = fileURLToPath(new URL('../..', import.meta.url));
const directRoute = '/api/internal/garden/native-public';

const orders = [
    ['baseline', 'typescript', 'go'],
    ['baseline', 'go', 'typescript'],
    ['typescript', 'go', 'baseline'],
    ['typescript', 'baseline', 'go'],
    ['go', 'baseline', 'typescript'],
    ['go', 'typescript', 'baseline'],
] as const;
type Mode = (typeof orders)[number][number];
type Reading = { totalMs: number; raisedBedsMs: number; nativeMs?: number };
type Round = Record<Mode, Reading>;
const expectedMarkers = {
    baseline: 'Baseline',
    typescript: 'TypeScript',
    go: 'NativeGo',
};

function boundedInteger(value: string, minimum: number, maximum: number) {
    const number = Number(value);
    assert(Number.isInteger(number) && number >= minimum && number <= maximum);
    return number;
}

function percentile(values: number[], fraction: number) {
    assert(values.length > 0);
    return values.toSorted((left, right) => left - right)[
        Math.ceil(values.length * fraction) - 1
    ];
}

function summarize(values: number[]) {
    return { p50: percentile(values, 0.5), p95: percentile(values, 0.95) };
}

function pairedP95Interval(
    rounds: Round[],
    metric: 'totalMs' | 'raisedBedsMs',
) {
    // Reproducible percentile bootstrap. Draw paired rounds so the TS and Go
    // observations still carry the same time and service conditions.
    let state = 0xfe1821;
    const randomIndex = () => {
        state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
        return Math.floor((state / 2 ** 32) * rounds.length);
    };
    const differences = Array.from({ length: 1_500 }, () => {
        const sample = rounds.map(() => rounds[randomIndex()]);
        return (
            percentile(
                sample.map((row) => row.go[metric]),
                0.95,
            ) -
            percentile(
                sample.map((row) => row.typescript[metric]),
                0.95,
            )
        );
    });
    return {
        goMinusTypeScriptMs:
            percentile(
                rounds.map((row) => row.go[metric]),
                0.95,
            ) -
            percentile(
                rounds.map((row) => row.typescript[metric]),
                0.95,
            ),
        lower95: percentile(differences, 0.025),
        upper95: percentile(differences, 0.975),
    };
}

function summarizeRounds(rounds: Round[], paired = true) {
    const summary = Object.fromEntries(
        orders[0].map((mode) => [
            mode,
            {
                totalMs: summarize(rounds.map((row) => row[mode].totalMs)),
                raisedBedsMs: summarize(
                    rounds.map((row) => row[mode].raisedBedsMs),
                ),
            },
        ]),
    );
    const nativeTimes = rounds.flatMap(({ go }) =>
        go.nativeMs === undefined ? [] : [go.nativeMs],
    );
    return {
        ...summary,
        ...(nativeTimes.length > 0
            ? { nativeGoProjectionMs: summarize(nativeTimes) }
            : {}),
        ...(paired
            ? {
                  pairedTotalP95Interval: pairedP95Interval(rounds, 'totalMs'),
                  pairedRaisedBedsP95Interval: pairedP95Interval(
                      rounds,
                      'raisedBedsMs',
                  ),
              }
            : {}),
    };
}

async function startServer() {
    await access(join(apiRoot, '.next', 'BUILD_ID')).catch(() => {
        throw new Error(
            'Build the production API with its Go toolchain first.',
        );
    });
    const portHolder = createServer().listen(0, '127.0.0.1');
    await once(portHolder, 'listening');
    const address = portHolder.address();
    assert(address && typeof address !== 'string');
    const { port } = address;
    await new Promise<void>((resolve, reject) => {
        portHolder.close((error) => (error ? reject(error) : resolve()));
    });

    const origin = `http://127.0.0.1:${port}`;
    const token = randomBytes(32).toString('hex');
    const server = spawn(
        process.execPath,
        [
            'node_modules/next/dist/bin/next',
            'start',
            '--hostname',
            '127.0.0.1',
            '--port',
            String(port),
        ],
        {
            cwd: apiRoot,
            env: {
                ...process.env,
                NEXT_TELEMETRY_DISABLED: '1',
                GREDICE_GARDEN_BEDS_BENCHMARK_SECRET: token,
            },
            stdio: ['ignore', 'ignore', 'inherit'],
        },
    );
    const closed = once(server, 'close');
    const stop = async () => {
        server.kill();
        await closed;
    };
    try {
        await once(server, 'spawn');
        const deadline = performance.now() + 15_000;
        while (server.exitCode === null && performance.now() < deadline) {
            // A TCP readiness check leaves HTTP handlers unloaded for the cold series.
            const socket = createConnection({ port, host: '127.0.0.1' });
            const listening = await once(socket, 'connect').then(
                () => true,
                () => false,
            );
            socket.destroy();
            if (listening) return { origin, token, stop };
            await setTimeout(30);
        }
        throw new Error('The local API did not start.');
    } catch (error) {
        await stop();
        throw error;
    }
}

type Server = Awaited<ReturnType<typeof startServer>>;
const requestOrigin = 'https://www.gredice.com';
function url({ origin }: Server, id: number | string) {
    return new URL(`/api/gardens/${id}/public`, origin);
}
function headers({ token }: Server, mode: Mode) {
    return {
        Origin: requestOrigin,
        'x-gredice-garden-beds-benchmark-token': token,
        'x-gredice-garden-beds-benchmark-mode':
            mode === 'go' ? 'native-direct' : mode,
    };
}

function assertScene(body: unknown, fixture: Fixture) {
    assert(typeof body === 'object' && body !== null && 'raisedBeds' in body);
    assert(Array.isArray(body.raisedBeds));
    assert.equal(body.raisedBeds.length, fixture.publicBeds);
    const fields = body.raisedBeds.flatMap((bed) => {
        assert(Array.isArray(bed.fields));
        assert(!('plantings' in bed) && !('latestPhotoOperation' in bed));
        return bed.fields;
    });
    assert.equal(fields.length, fixture.publicFields);
    const cycles = fields.flatMap((field) => {
        assert(Array.isArray(field.plantCycles));
        return field.plantCycles;
    });
    assert.equal(cycles.length, fixture.plantCycles);
    for (const field of [...fields, ...cycles]) {
        for (const key of [
            'assignedUserId',
            'assignedUserIds',
            'assignedAt',
            'assignedBy',
        ]) {
            assert(
                !(key in field),
                `Private assignment field ${key} was returned`,
            );
        }
    }
    assert('previewImage' in body);
    assert.deepEqual(body.previewImage, {
        url: `https://example.test/garden-preview-${fixture.gardenId}.webp`,
        width: 2_400,
        height: 1_260,
        capturedAt: '2025-03-01T00:00:01.000Z',
    });
}

type ExpectedScene = {
    body?: unknown;
    bodyBytes?: number;
    headerValues?: (string | null)[];
    bodyDigests: Partial<Record<Mode, string>>;
};
async function readScene(
    server: Server,
    fixture: Fixture,
    mode: Mode,
    expected: ExpectedScene,
    marker: string = expectedMarkers[mode],
): Promise<Reading> {
    const started = performance.now();
    const response = await fetch(url(server, fixture.gardenId), {
        headers: headers(server, mode),
        signal: AbortSignal.timeout(10_000),
    });
    const bytes = Buffer.from(await response.arrayBuffer());
    const totalMs = performance.now() - started;
    assert.equal(
        response.status,
        200,
        `${fixture.name} ${mode} returned status ${response.status}`,
    );
    const timing = response.headers.get('server-timing');
    assert(timing, 'Garden Server-Timing header missing');
    const raisedBeds =
        /(?:^|,\s*)garden-raised-beds;dur=([0-9.]+);desc=(\w+)/.exec(timing);
    assert(raisedBeds, `Raised-bed timings missing from ${timing}`);
    assert.equal(
        raisedBeds[2],
        marker,
        `${fixture.name} did not use ${mode}: ${timing}`,
    );

    const responseHeaders = [
        'content-type',
        'cache-control',
        'access-control-allow-origin',
        'vary',
    ].map((key) => response.headers.get(key));
    assert.equal(responseHeaders[2], requestOrigin);
    // The TS App Router transport adds RSC Vary keys even for pure JSON.
    // Check the Vary keys that apply to both HTTP implementations.
    responseHeaders[3] =
        responseHeaders[3]
            ?.toLowerCase()
            .split(',')
            .map((key) => key.trim())
            .filter((key) => key !== 'rsc' && !key.startsWith('next-router-'))
            .sort()
            .join(', ') ?? null;
    assert(responseHeaders[3]?.includes('origin'));
    if (!expected.headerValues) expected.headerValues = responseHeaders;
    assert.deepEqual(responseHeaders, expected.headerValues);

    const digest = createHash('sha256').update(bytes).digest('hex');
    if (expected.bodyDigests[mode] !== digest) {
        const text = bytes.toString('utf8');
        assert(
            privateValues.every((value) => !text.includes(value)),
            'A private fixture marker was found in the HTTP response',
        );
        const body: unknown = JSON.parse(text);
        if (!expected.body) {
            assertScene(body, fixture);
            expected.body = body;
            expected.bodyBytes = bytes.length;
        } else {
            assert.deepEqual(
                body,
                expected.body,
                `${fixture.name} ${mode} response parity`,
            );
        }
        expected.bodyDigests[mode] = digest;
    }
    const native = /(?:^|,\s*)garden-scene-native;dur=([0-9.]+)/.exec(timing);
    return {
        totalMs,
        raisedBedsMs: Number(raisedBeds[1]),
        ...(native ? { nativeMs: Number(native[1]) } : {}),
    };
}

async function assertRouteGuards(
    server: Server,
    {
        privateGarden,
        deletedGarden,
        compatibility,
    }: Awaited<ReturnType<typeof makeFixtures>>,
) {
    const unsignedDirect = await fetch(new URL(directRoute, server.origin));
    assert.equal(unsignedDirect.status, 404);
    await unsignedDirect.body?.cancel();

    for (const mode of orders[0]) {
        const results = await Promise.all(
            [
                [privateGarden.gardenId, 404],
                [deletedGarden.gardenId, 404],
                ['invalid', 400],
            ].map(async ([id, status]) => {
                const response = await fetch(url(server, id), {
                    headers: headers(server, mode),
                });
                assert.equal(response.status, status);
                assert.equal(
                    response.headers.get('access-control-allow-origin'),
                    requestOrigin,
                );
                return response.json();
            }),
        );
        assert.deepEqual(results, [
            { error: 'Garden not found' },
            { error: 'Garden not found' },
            { error: 'Invalid garden ID' },
        ]);
    }
    const expected: ExpectedScene = { bodyDigests: {} };
    await readScene(server, compatibility, 'baseline', expected);
    await readScene(server, compatibility, 'typescript', expected);
    await readScene(server, compatibility, 'go', expected, 'NativeGo');
}

function completeRound(readings: Partial<Round>): Round {
    assert(readings.baseline && readings.typescript && readings.go);
    return {
        baseline: readings.baseline,
        typescript: readings.typescript,
        go: readings.go,
    };
}

async function warmAndConcurrent(
    server: Server,
    fixture: Fixture,
    expected: ExpectedScene,
) {
    const rounds: Round[] = [];
    const concurrent: Round[] = [];
    for (let attempt = -6; attempt < samples; attempt++) {
        const readings: Partial<Round> = {};
        for (const mode of orders[(attempt + 6) % orders.length]) {
            readings[mode] = await readScene(server, fixture, mode, expected);
        }
        if (attempt >= 0) rounds.push(completeRound(readings));
    }
    for (let attempt = 0; attempt < concurrentRounds; attempt++) {
        const readings: Partial<Record<Mode, Reading[]>> = {};
        for (const mode of orders[attempt % orders.length]) {
            readings[mode] = await Promise.all(
                Array.from({ length: 4 }, () =>
                    readScene(server, fixture, mode, expected),
                ),
            );
        }
        const { baseline, typescript, go } = readings;
        assert(baseline && typescript && go);
        concurrent.push(
            ...baseline.map((reading, index) => ({
                baseline: reading,
                typescript: typescript[index],
                go: go[index],
            })),
        );
    }
    return { rounds, concurrent };
}

async function coldSeries(fixture: Fixture, expected: ExpectedScene) {
    const readings: Round[] = [];
    for (let attempt = 0; attempt < coldRestarts; attempt++) {
        const round: Partial<Round> = {};
        for (const mode of orders[attempt % orders.length]) {
            const server = await startServer();
            try {
                round[mode] = await readScene(server, fixture, mode, expected);
            } finally {
                await server.stop();
            }
        }
        readings.push(completeRound(round));
    }
    return readings;
}

assertDisposableStorageTestDatabase();
assert.deepEqual(
    JSON.parse(
        await readFile(
            new URL(
                '../../internal/publicgarden/achievement_keys.json',
                import.meta.url,
            ),
            'utf8',
        ),
    ),
    getAchievementDefinitions().map(({ key }) => key),
);
assert.equal(
    (
        await readFile(
            new URL(
                '../../internal/gardenbeds/scene_rows.sql',
                import.meta.url,
            ),
            'utf8',
        )
    ).trim(),
    publicGardenRaisedBedsQuery.trim(),
    'Go and TypeScript must execute the identical SQL statement',
);
assert.equal(process.env.TZ, 'UTC');
assert(
    ['127.0.0.1', 'localhost', '[::1]'].includes(
        new URL(process.env.POSTGRES_URL ?? '').hostname,
    ),
);
const fixtures = await makeFixtures().finally(closeStorage);
console.log(JSON.stringify({ fixtures }, null, 2));
if (!values['seed-only']) {
    const server = await startServer();
    const checks: ExpectedScene[] = [{ bodyDigests: {} }, { bodyDigests: {} }];
    const timings = [];
    try {
        await assertRouteGuards(server, fixtures);
        for (const [index, fixture] of [
            fixtures.ordinary,
            fixtures.dense,
        ].entries()) {
            const expected = checks[index];
            timings.push(await warmAndConcurrent(server, fixture, expected));
            const { rounds, concurrent } = timings[index];
            console.log(
                JSON.stringify(
                    {
                        fixture: fixture.name,
                        bytes: expected.bodyBytes,
                        warm: summarizeRounds(rounds),
                        ...(concurrent.length
                            ? { concurrent: summarizeRounds(concurrent, false) }
                            : {}),
                    },
                    null,
                    2,
                ),
            );
        }
    } finally {
        await server.stop();
    }

    const cold =
        coldRestarts > 0 ? await coldSeries(fixtures.dense, checks[1]) : [];
    if (cold.length)
        console.log(
            JSON.stringify({ fixture: fixtures.dense.name, cold }, null, 2),
        );
    if (values.output) {
        await writeFile(
            values.output,
            `${JSON.stringify(
                {
                    runtime: {
                        node: process.version,
                        platform: platform(),
                        release: release(),
                        arch: arch(),
                        cpu: cpus()[0]?.model,
                    },
                    fixtures,
                    nativeDirect: true,
                    samples,
                    concurrentRounds,
                    coldRestarts,
                    checks: checks.map(
                        ({ bodyBytes, bodyDigests, headerValues }) => ({
                            bodyBytes,
                            bodyDigests,
                            headerValues,
                        }),
                    ),
                    timings,
                    cold,
                },
                null,
                2,
            )}\n`,
        );
    }
}
