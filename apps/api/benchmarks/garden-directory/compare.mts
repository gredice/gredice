import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { open, writeFile } from 'node:fs/promises';
import { setTimeout } from 'node:timers/promises';
import { closeStorage, grediceCacheKeys } from '@gredice/storage';
import { assertDisposableStorageTestDatabase } from '../../../../packages/storage/tests/testDatabaseGuard';
import {
    privateName,
    seedDirectory,
    seedFieldHistory,
    temporaryName,
} from './fixtures.mts';
import { startRedisRest } from './redisRest.mts';

const samples = Number(process.env.GREDICE_DIRECTORY_BENCHMARK_SAMPLES ?? '60');
const output = process.env.GREDICE_DIRECTORY_BENCHMARK_OUTPUT;
const ordinaryOnly =
    process.env.GREDICE_DIRECTORY_BENCHMARK_ORDINARY_ONLY === '1';
const appPort = Number(process.env.GREDICE_DIRECTORY_BENCHMARK_PORT ?? '3487');
const redisPort = Number(process.env.GREDICE_DIRECTORY_REDIS_PORT ?? '56379');
assert(Number.isInteger(samples) && samples >= 6);
await assertDisposableStorageTestDatabase();
const token = randomBytes(32).toString('hex');
const modes = ['baseline', 'typescript', 'go'] as const;
type Mode = (typeof modes)[number];
type Tier = 'hit' | 'miss';
const orders = [
    [0, 1, 2],
    [1, 2, 0],
    [2, 0, 1],
    [2, 1, 0],
    [1, 0, 2],
    [0, 2, 1],
] as const;
const key = `directory-benchmark:${grediceCacheKeys.publicGardenActivePlantCounts}`;

const gateway = await startRedisRest(redisPort);
const logfile = await open(
    process.env.GREDICE_DIRECTORY_SERVER_LOG ??
        '/tmp/gredice-directory-server.log',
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
        String(appPort),
    ],
    {
        env: {
            ...process.env,
            TZ: 'UTC',
            GREDICE_GARDEN_DIRECTORY_BENCHMARK_SECRET: token,
            GREDICE_SILO_KV_REST_API_URL: gateway.url,
            GREDICE_SILO_KV_REST_API_TOKEN: token,
            GREDICE_DIRECTORY_CACHE_PREFIX: 'directory-benchmark',
            VERCEL_ENV: '',
        },
        stdio: ['ignore', logfile.fd, logfile.fd],
    },
);

const baseURL = `http://127.0.0.1:${appPort}`;
async function request(mode: Mode, tier: Tier) {
    if (tier === 'miss') await gateway.command(['DEL', key]);
    const start = performance.now();
    const response = await fetch(`${baseURL}/api/gardens/public`, {
        headers: {
            'X-Gredice-Garden-Directory-Mode': mode,
            'X-Gredice-Garden-Directory-Token': token,
        },
    });
    const body = await response.text();
    const ms = performance.now() - start;
    assert.equal(response.status, 200, `${mode} ${tier}: ${response.status}`);
    const timing = response.headers.get('server-timing');
    const marker = mode === 'go' ? 'NativeGo' : 'TypeScript';
    if (mode !== 'baseline')
        assert.equal(
            timing,
            `garden-directory;desc=${marker}${tier === 'hit' ? 'Hit' : 'Miss'}`,
        );
    return { ms, body: JSON.parse(body), raw: body };
}

function percentile(values: number[], p: number) {
    return values.toSorted((a, b) => a - b)[Math.ceil(values.length * p) - 1];
}

async function compare(name: string, fields: number, events: number) {
    const control = await request('baseline', 'miss');
    assert.equal(control.body.items.length, 216);
    for (const hidden of [
        privateName,
        temporaryName,
        'hidden-preview-revision',
        'Fixture garden 216',
        'Fixture garden 217',
    ]) {
        assert(
            !control.raw.includes(hidden),
            `${hidden} exposed in public response`,
        );
    }
    const garden = control.body.items.at(-1);
    assert.equal(garden.name, 'Fixture garden 0');
    assert.equal(garden.members.length, 1);
    assert.equal(garden.owner.displayName, 'Korisnik Gredica');
    assert.equal(garden.owner.achievementCount, 2);
    assert.equal(garden.likeCount, 1);
    assert.deepEqual(garden.previewImage, garden.previewImages.day);
    assert(garden.previewImages.night);

    for (let warmup = 0; warmup < 4; warmup++) {
        for (const mode of modes) {
            assert.deepEqual((await request(mode, 'miss')).body, control.body);
            assert.deepEqual(
                (await request(mode === 'go' ? 'typescript' : 'go', 'hit'))
                    .body,
                control.body,
            );
        }
    }

    const raw: Record<Tier, Array<Record<Mode, number>>> = {
        hit: [],
        miss: [],
    };
    for (let sample = 0; sample < samples; sample++) {
        const order = orders[sample % orders.length];
        assert(order);
        for (const tier of sample % 2 === 0
            ? (['hit', 'miss'] as const)
            : (['miss', 'hit'] as const)) {
            const round = { baseline: 0, typescript: 0, go: 0 };
            for (const index of order) {
                const mode = modes[index];
                const result = await request(mode, tier);
                assert.deepEqual(
                    result.body,
                    control.body,
                    `${name}, ${tier}, ${mode}, ${sample}`,
                );
                round[mode] = result.ms;
            }
            raw[tier].push(round);
        }
    }
    const metrics = (['hit', 'miss'] as const).map((tier) => ({
        tier,
        ...Object.fromEntries(
            modes.map((mode) => {
                const values = raw[tier].map((sample) => sample[mode]);
                return [
                    mode,
                    {
                        p50: percentile(values, 0.5),
                        p95: percentile(values, 0.95),
                    },
                ];
            }),
        ),
    }));
    console.log(JSON.stringify({ name, fields, events, samples, metrics }));
    return { name, fields, events, samples, metrics, raw };
}

try {
    for (let attempt = 0; attempt < 120; attempt++) {
        assert.equal(server.exitCode, null, 'Next.js exited during startup');
        if (
            await fetch(`${baseURL}/robots.txt`)
                .then((res) => res.ok)
                .catch(() => false)
        )
            break;
        if (attempt === 119) throw new Error('Next.js did not start');
        await setTimeout(250);
    }
    const rows = await seedDirectory();
    const ordinary = await seedFieldHistory(
        [...rows.slice(0, 72), ...rows.slice(-2)],
        18,
        1,
    );
    const results = [
        await compare('ordinary', ordinary.fields, ordinary.events),
    ];
    if (!ordinaryOnly) {
        const extra = await seedFieldHistory(rows, 22, 3);
        results.push(
            await compare(
                'event-heavy',
                ordinary.fields + extra.fields,
                ordinary.events + extra.events,
            ),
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
    gateway.close();
    await logfile.close();
    await closeStorage();
}
