import assert from 'node:assert/strict';
import test from 'node:test';
import * as storage from '@gredice/storage';
import { Hono } from 'hono';

test('weather verification isolates preview and production probes from the ordinary cache path', async (t) => {
    const secret = 'a'.repeat(32);
    const productionToken = 'b'.repeat(32);
    const config = {
        VERCEL_ENV: 'preview',
        GREDICE_WEATHER_GO_SECRET: secret,
        GREDICE_WEATHER_PRODUCTION_VERIFY_TOKEN: productionToken,
        GREDICE_WEATHER_PRODUCTION_VERIFY_UNTIL: new Date(
            Date.now() + 60_000,
        ).toISOString(),
    };
    for (const [name, value] of Object.entries(config)) {
        const previous = process.env[name];
        process.env[name] = value;
        t.after(() => {
            if (previous === undefined) delete process.env[name];
            else process.env[name] = previous;
        });
    }

    const forecast = [{ day: 'preview-fixture' }];
    const requestedTransports: (string | undefined)[] = [];
    let goAvailable = true;
    let cacheReads = 0;
    const actualForecast = await import('./forecast');
    t.mock.module('@gredice/storage', {
        exports: {
            ...storage,
            grediceCached: async () => {
                cacheReads++;
                return forecast;
            },
        },
    });
    t.mock.module('./forecast', {
        exports: {
            ...actualForecast,
            fetchBjelovarForecastWithTransport: async (
                _now: undefined,
                mode?: string,
            ) => {
                requestedTransports.push(mode);
                if (mode === 'go' && !goAvailable)
                    throw new Error('Go is unavailable');
                return {
                    snapshot: { forecast },
                    transport: mode === 'ts' || !goAvailable ? 'ts' : 'go',
                };
            },
            getBjelovarForecast: async () => forecast,
        },
    });

    const { default: weatherRoutes } = await import(
        '../../app/api/[...route]/data/weatherRoutes'
    );
    const app = new Hono().route('/api/data/weather', weatherRoutes);
    const path = '/api/data/weather';
    const headers = { 'X-Gredice-Weather-Benchmark-Token': secret };

    const unauthorized = await app.request(`${path}?weatherBenchmark=go`);
    assert.equal(unauthorized.status, 404);
    assert.match(unauthorized.headers.get('Cache-Control') ?? '', /no-store/);

    const invalid = await app.request(`${path}?weatherBenchmark=invalid`, {
        headers,
    });
    assert.equal(invalid.status, 400);
    for (const transport of ['go', 'ts']) {
        const response = await app.request(
            `${path}?weatherBenchmark=${transport}`,
            { headers },
        );
        assert.equal(response.status, 200);
        assert.equal(
            response.headers.get('X-Gredice-Weather-Transport'),
            transport,
        );
        assert.match(response.headers.get('Cache-Control') ?? '', /no-store/);
        assert.match(
            response.headers.get('Server-Timing') ?? '',
            /^weather;dur=/,
        );
        assert.deepEqual(await response.json(), forecast);
    }
    goAvailable = false;
    const unavailable = await app.request(`${path}?weatherBenchmark=go`, {
        headers,
    });
    assert.equal(unavailable.status, 502);
    assert.equal(unavailable.headers.get('X-Gredice-Weather-Transport'), null);
    assert.deepEqual(requestedTransports, ['go', 'ts', 'go']);
    assert.equal(cacheReads, 0);

    process.env.VERCEL_ENV = 'production';
    const productionHeaders = {
        'X-Gredice-Weather-Benchmark-Token': productionToken,
    };
    const rejected = await app.request(`${path}?weatherBenchmark=auto`, {
        headers,
    });
    assert.equal(rejected.status, 404);
    assert.match(rejected.headers.get('Cache-Control') ?? '', /no-store/);

    const forced = await app.request(`${path}?weatherBenchmark=go`, {
        headers: productionHeaders,
    });
    assert.equal(forced.status, 400);

    const fallback = await app.request(`${path}?weatherBenchmark=auto`, {
        headers: productionHeaders,
    });
    assert.equal(fallback.status, 200);
    assert.equal(fallback.headers.get('X-Gredice-Weather-Transport'), 'ts');
    goAvailable = true;

    for (const [mode, transport] of [
        ['auto', 'go'],
        ['ts', 'ts'],
    ]) {
        const response = await app.request(`${path}?weatherBenchmark=${mode}`, {
            headers: productionHeaders,
        });
        assert.equal(response.status, 200);
        assert.equal(
            response.headers.get('X-Gredice-Weather-Transport'),
            transport,
        );
        assert.match(response.headers.get('Cache-Control') ?? '', /no-store/);
        assert.deepEqual(await response.json(), forecast);
    }
    assert.deepEqual(requestedTransports, [
        'go',
        'ts',
        'go',
        undefined,
        undefined,
        'ts',
    ]);
    assert.equal(cacheReads, 0);

    process.env.GREDICE_WEATHER_PRODUCTION_VERIFY_TOKEN = secret;
    const reusedSecret = await app.request(`${path}?weatherBenchmark=auto`, {
        headers,
    });
    assert.equal(reusedSecret.status, 404);
    process.env.GREDICE_WEATHER_PRODUCTION_VERIFY_TOKEN = productionToken;

    process.env.GREDICE_WEATHER_PRODUCTION_VERIFY_UNTIL = new Date(
        Date.now() + 60_000,
    )
        .toISOString()
        .replace(/Z$/, '+00:00');
    const nonUtcSyntax = await app.request(`${path}?weatherBenchmark=auto`, {
        headers: productionHeaders,
    });
    assert.equal(nonUtcSyntax.status, 404);

    process.env.GREDICE_WEATHER_PRODUCTION_VERIFY_UNTIL = new Date(
        Date.now() + 3 * 60 * 60 * 1000,
    ).toISOString();
    const unbounded = await app.request(`${path}?weatherBenchmark=auto`, {
        headers: productionHeaders,
    });
    assert.equal(unbounded.status, 404);

    process.env.GREDICE_WEATHER_PRODUCTION_VERIFY_UNTIL = new Date(
        Date.now() - 1,
    ).toISOString();
    const expired = await app.request(`${path}?weatherBenchmark=auto`, {
        headers: productionHeaders,
    });
    assert.equal(expired.status, 404);
    assert.match(expired.headers.get('Cache-Control') ?? '', /no-store/);
    assert.equal(cacheReads, 0);

    const livePath = await app.request(path);
    assert.equal(livePath.status, 200);
    assert.equal(livePath.headers.get('X-Gredice-Weather-Transport'), null);
    assert.doesNotMatch(
        livePath.headers.get('Cache-Control') ?? '',
        /no-store/,
    );
    assert.equal(cacheReads, 1);
});
