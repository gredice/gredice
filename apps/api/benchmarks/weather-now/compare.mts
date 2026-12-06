import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { open, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { TZDate } from '@date-fns/tz';
import {
    closeStorage,
    farms,
    grediceCacheKeys,
    storage,
} from '@gredice/storage';
import { assertDisposableStorageTestDatabase } from '../../../../packages/storage/tests/testDatabaseGuard';
import { startRedisRest } from '../garden-directory/redisRest.mts';

assertDisposableStorageTestDatabase();
assert.notEqual(process.env.GREDICE_TEST_DB_PROVIDER, 'pglite');
const samples = Number(process.env.GREDICE_WEATHER_NOW_SAMPLES ?? '96');
assert(Number.isInteger(samples) && samples >= 6);
const token = randomBytes(32).toString('hex');
const prefix = `weather-now-${token.slice(0, 12)}`;
const port = process.env.GREDICE_WEATHER_NOW_PORT ?? '3485';
const app = `http://127.0.0.1:${port}`;
const path = '/api/data/weather/now';
const keys = [
    `${prefix}:${grediceCacheKeys.forecastBjelovar}`,
    ...['today', 'tomorrow', 'dayAfterTomorrow'].map(
        (day) => `${prefix}:${grediceCacheKeys.weatherAlertsCroatia}:v2:${day}`,
    ),
];
const redis = await startRedisRest(
    Number(process.env.GREDICE_WEATHER_NOW_REDIS_PORT ?? '56385'),
);
const referenceTime = Date.now();
const now = new TZDate(referenceTime, 'Europe/Zagreb');
const issue = `${now.getDate()}.${now.getMonth() + 1}.${now.getFullYear()}. u ${now.getHours()}:00`;
const around = (hours: number) =>
    new Date(referenceTime + hours * 3_600_000).toISOString();
const points = Array.from({ length: 8 }, (_, offset) => {
    const day = new TZDate(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + offset - 1,
        'Europe/Zagreb',
    );
    return Array.from({ length: 13 }, (_, index) => {
        const hour = index === 12 ? 23 : index * 2;
        return `<dan datum="${day.getDate()}.${day.getMonth() + 1}.${day.getFullYear()}." sat="${hour}"><t_2m>-3.1</t_2m><simbol>34</simbol><vjetar>NW3</vjetar><oborina>0.6</oborina></dan>`;
    }).join('');
}).join('');
const extraCities = Array.from(
    { length: 28 },
    (_, index) => `<grad ime="Fixture ${index}">${points}</grad>`,
).join('');
const forecastXml = (stale: boolean) =>
    `<sedamdana><izmjena>${stale ? '1.1.2020. u 00:00' : issue}</izmjena>${extraCities}<grad ime="BJELOVAR">${points}</grad></sedamdana>`;
const warning = (
    language: string,
    region: string,
    severity: string,
    onset: number,
    expires: number,
    type: number,
) => `<info>
<language>${language}</language><urgency>Expected</urgency><severity>${severity}</severity><certainty>Likely</certainty>
<onset>${around(onset)}</onset><expires>${around(expires)}</expires>
<description>Upozorenje   na snijeg</description><senderName>DHMZ</senderName>
<parameter><valueName>awareness_type</valueName><value>${type}</value></parameter>
<area><areaDesc>Regija ${region}</areaDesc><geocode><valueName>EMMA_ID</valueName><value>${region}</value></geocode></area></info>`;
const alertsXml = `<alert xmlns="urn:oasis:names:tc:emergency:cap:1.2"><identifier>fixture-weather-alert</identifier><sent>${around(-2)}</sent>
${warning('hr', 'HR002', 'Severe', -1, 24, 2)}
${warning('hr', 'HR002', 'Moderate', 1, 16, 10)}
${warning('en', 'HR002', 'Severe', -1, 24, 2)}
${warning('en', 'HR005', 'Severe', 2, 30, 2)}
${warning('hr', 'HR005', 'Minor', -1, 24, 3)}
${warning('hr', 'HR002', 'Severe', -8, -1, 6)}
${warning('hr', 'HR002', 'Extreme', 77, 80, 5)}
</alert>`;
const freshForecast = forecastXml(false);
const staleForecast = forecastXml(true);
let forecastStale = false;
let tomorrowDown = false;
let captured: Record<string, string> | undefined;
const upstream = createServer((request, response) => {
    response.setHeader('content-type', 'application/xml');
    const snapshot = request.url && captured?.[request.url];
    if (snapshot) {
        response.end(snapshot);
        return;
    }
    switch (request.url) {
        case '/forecast.xml':
            response.end(forecastStale ? staleForecast : freshForecast);
            return;
        case '/cap_hr_today.xml':
        case '/cap_hr_day_after_tomorrow.xml':
            response.end(alertsXml);
            return;
        case '/cap_hr_tomorrow.xml':
            response.writeHead(404).end();
            return;
        case '/cap_hr_tmorrow.xml':
            response
                .writeHead(tomorrowDown ? 503 : 200)
                .end(tomorrowDown ? '' : '<alert />');
            return;
        default:
            response.writeHead(404).end();
    }
});
upstream.listen(0, '127.0.0.1');
await once(upstream, 'listening');
const address = upstream.address();
assert(address && typeof address !== 'string');
const feed = `http://127.0.0.1:${address.port}`;
const logfile = await open(
    process.env.GREDICE_WEATHER_NOW_SERVER_LOG ??
        '/tmp/gredice-weather-now-server.log',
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
            GREDICE_WEATHER_GO: '1',
            GREDICE_WEATHER_GO_ORIGIN: app,
            GREDICE_WEATHER_GO_SECRET: token,
            GREDICE_WEATHER_NOW_BENCHMARK_SECRET: token,
            GREDICE_WEATHER_TEST_SOURCE_URL: `${feed}/forecast.xml`,
            GREDICE_WEATHER_TEST_ALERT_ORIGIN: feed,
            GREDICE_WEATHER_ALERT_REGION_CODE: '',
        },
        stdio: ['ignore', logfile.fd, logfile.fd],
    },
);
const modes = ['baseline', 'typescript', 'typescript-direct', 'go'] as const;
type Mode = (typeof modes)[number];
type Tier = 'warm' | 'forecast-miss' | 'full-miss';
type Round = Record<Mode, number>;
type Current = {
    symbol: number | null;
    source: string;
    snowAccumulation: number;
    isStale: boolean;
    alerts: Array<{ language: string; area: { regionCode: string } }>;
};

async function request(mode: Mode, tier: Tier, query = '', method = 'GET') {
    if (tier !== 'warm')
        await redis.command([
            'DEL',
            ...keys.slice(0, tier === 'forecast-miss' ? 1 : keys.length),
        ]);
    const start = performance.now();
    const response = await fetch(app + path + query, {
        method,
        headers: {
            Origin: 'https://www.gredice.com',
            'X-Gredice-Weather-Now-Mode': mode,
            'X-Gredice-Weather-Benchmark-Token': token,
        },
    });
    const raw = await response.text();
    const ms = performance.now() - start;
    assert.equal(response.status, 200);
    assert.equal(
        response.headers.get('access-control-allow-origin'),
        'https://www.gredice.com',
    );
    const runtime = {
        baseline: null,
        typescript: 'TypeScript',
        'typescript-direct': 'TypeScriptDirect',
        go: 'NativeGo',
    };
    assert.equal(
        response.headers.get('x-gredice-weather-now-runtime'),
        runtime[mode],
    );
    return { ms, raw, cacheControl: response.headers.get('cache-control') };
}

function parse(raw: string): Current {
    return JSON.parse(raw);
}

async function snapshotAlerts() {
    const values: unknown[] = [];
    for (const key of keys.slice(1)) {
        const encoded = await redis.command(['GET', key]);
        assert(typeof encoded === 'string');
        const result: { __grediceCacheEnvelope: string; value: unknown } =
            JSON.parse(encoded);
        assert.equal(result.__grediceCacheEnvelope, 'v1');
        values.push(result.value);
    }
    return values;
}

function percentile(values: number[], p: number) {
    const value = values.toSorted((a, b) => a - b)[
        Math.ceil(values.length * p) - 1
    ];
    assert(value !== undefined);
    return value;
}

function paired95(rounds: Round[], competitor: Mode, p: number) {
    let state = 0x7d2c17;
    const differences: number[] = [];
    for (let bootstrap = 0; bootstrap < 2500; bootstrap++) {
        const other: number[] = [];
        const go: number[] = [];
        for (let draw = 0; draw < rounds.length; draw++) {
            state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
            const round = rounds[Math.floor((state / 2 ** 32) * rounds.length)];
            assert(round);
            other.push(round[competitor]);
            go.push(round.go);
        }
        differences.push(percentile(go, p) - percentile(other, p));
    }
    return [percentile(differences, 0.025), percentile(differences, 0.975)];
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
    const db = storage();
    const [older] = await db
        .insert(farms)
        .values([
            {
                name: 'East fixture',
                latitude: 45.55,
                longitude: 18.7,
                snowAccumulation: 12.3,
                createdAt: new Date('2024-01-01'),
                isDeleted: true,
            },
            {
                name: 'Default fixture',
                latitude: 45.81,
                longitude: 16,
                snowAccumulation: 4.7,
                createdAt: new Date('2026-01-01'),
            },
        ])
        .returning({ id: farms.id });
    assert(older);
    const preflight = await fetch(app + path, {
        method: 'OPTIONS',
        headers: { Origin: 'https://www.gredice.com' },
    });
    assert.equal(preflight.status, 204);
    const direct = await fetch(`${app}/api/internal/weather/native-now`);
    assert.equal(direct.status, 404);
    const control = await request('baseline', 'full-miss');
    const expected = parse(control.raw);
    assert.equal(expected.symbol, 34);
    assert.equal(expected.source, 'forecast');
    assert.equal(expected.snowAccumulation, 4.7);
    assert.deepEqual(
        expected.alerts.map((alert) => alert.language),
        ['hr', 'hr'],
    );
    assert.equal(
        control.cacheControl,
        'public, max-age=300, s-maxage=300, must-revalidate',
    );
    const eastControl = await request(
        'baseline',
        'warm',
        `?farmId=${older.id}`,
    );
    const east = parse(eastControl.raw);
    assert.equal(east.snowAccumulation, 12.3);
    assert.deepEqual(
        east.alerts.map((alert) => [alert.language, alert.area.regionCode]),
        [['en', 'HR005']],
    );
    for (const writer of modes) {
        assert.deepEqual(
            parse((await request(writer, 'full-miss')).raw),
            expected,
        );
        for (const key of keys) {
            const cached = await redis.command(['GET', key]);
            assert(
                typeof cached === 'string' &&
                    cached.includes('__grediceCacheEnvelope'),
            );
        }
        for (const reader of modes)
            assert.deepEqual(
                parse((await request(reader, 'warm')).raw),
                expected,
            );
        assert.deepEqual(
            parse((await request(writer, 'warm', `?farmId=${older.id}`)).raw),
            east,
        );
        assert.deepEqual(
            parse((await request(writer, 'warm', `?farmId=0${older.id}`)).raw),
            expected,
        );
        assert.equal((await request(writer, 'warm', '', 'HEAD')).raw, '');
    }
    for (const mode of modes) {
        tomorrowDown = true;
        const partial = await request(mode, 'full-miss');
        assert.equal(partial.cacheControl, 'no-store');
        assert.deepEqual(parse(partial.raw), expected);
        tomorrowDown = false;
        forecastStale = true;
        const fallback = await request(
            mode,
            'full-miss',
            `?farmId=${older.id}`,
        );
        assert.equal(fallback.cacheControl, 'no-store');
        assert.deepEqual(parse(fallback.raw), {
            symbol: null,
            temperature: null,
            measuredTemperature: null,
            rain: 0,
            windDirection: null,
            windSpeed: 0,
            snowAccumulation: 12.3,
            rainy: 0,
            snowy: 0,
            cloudy: 0.2,
            foggy: 0,
            thundery: 0,
            source: 'fallback',
            isStale: true,
            alerts: east.alerts,
        });
        forecastStale = false;
        assert.deepEqual(
            parse((await request(mode, 'forecast-miss')).raw),
            expected,
        );
    }

    let requestControl = control;
    let eastRequestControl = eastControl;
    let defaultWeather = expected;
    let eastWeather = east;
    const corpusDir = process.env.GREDICE_WEATHER_NOW_CAP_DIR;
    if (corpusDir) {
        captured = Object.fromEntries(
            await Promise.all(
                (['today', 'tomorrow', 'day_after_tomorrow'] as const).map(
                    async (day) => [
                        `/cap_hr_${day}.xml`,
                        await readFile(
                            join(corpusDir, `cap-${day}.xml`),
                            'utf8',
                        ),
                    ],
                ),
            ),
        );
        requestControl = await request('baseline', 'full-miss');
        defaultWeather = parse(requestControl.raw);
        eastRequestControl = await request(
            'baseline',
            'warm',
            `?farmId=${older.id}`,
        );
        eastWeather = parse(eastRequestControl.raw);
        const reference = await snapshotAlerts();
        for (const mode of modes.slice(1)) {
            assert.deepEqual(
                parse((await request(mode, 'full-miss')).raw),
                defaultWeather,
            );
            assert.deepEqual(
                await snapshotAlerts(),
                reference,
                `${mode} captured CAP payloads`,
            );
            assert.deepEqual(
                parse((await request(mode, 'warm', `?farmId=${older.id}`)).raw),
                eastWeather,
            );
        }
    }

    const results = [];
    for (const tier of ['warm', 'forecast-miss', 'full-miss'] as const) {
        const raw: Round[] = [];
        for (let i = 0; i < samples; i++) {
            const rotated = modes
                .slice(i % modes.length)
                .concat(modes.slice(0, i % modes.length));
            const order =
                Math.floor(i / modes.length) % 2 === 0
                    ? rotated
                    : rotated.reverse();
            const round = {
                baseline: 0,
                typescript: 0,
                'typescript-direct': 0,
                go: 0,
            };
            const query = i % 2 === 0 ? '' : `?farmId=${older.id}`;
            for (const mode of order) {
                const reading = await request(mode, tier, query);
                assert.deepEqual(
                    parse(reading.raw),
                    query ? eastWeather : defaultWeather,
                    `${mode} ${tier}`,
                );
                assert.equal(
                    reading.cacheControl,
                    query
                        ? eastRequestControl.cacheControl
                        : requestControl.cacheControl,
                );
                round[mode] = reading.ms;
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
        const intervals = Object.fromEntries(
            (['typescript', 'typescript-direct'] as const).map((mode) => [
                mode,
                {
                    p50: paired95(raw, mode, 0.5),
                    p95: paired95(raw, mode, 0.95),
                },
            ]),
        );
        const summary = {
            tier,
            capFixture: captured ? 'captured DHMZ' : 'synthetic',
            samples,
            metrics,
            intervals95GoMinusTypeScript: intervals,
        };
        console.log(JSON.stringify(summary));
        results.push({ ...summary, raw });
    }
    if (process.env.GREDICE_WEATHER_NOW_OUTPUT)
        await writeFile(
            process.env.GREDICE_WEATHER_NOW_OUTPUT,
            `${JSON.stringify(results, null, 2)}\n`,
        );
} finally {
    if (server.exitCode === null) {
        const exited = once(server, 'exit');
        server.kill();
        await exited;
    }
    redis.close();
    upstream.closeAllConnections();
    upstream.close();
    await logfile.close();
    await closeStorage();
}
