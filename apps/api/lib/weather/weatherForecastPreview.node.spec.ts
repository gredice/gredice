import assert from 'node:assert/strict';
import test from 'node:test';
import * as storage from '@gredice/storage';
import { Hono } from 'hono';

test('weather benchmark forces a transport only for authenticated Preview requests', async (t) => {
    const previousEnvironment = process.env.VERCEL_ENV;
    const previousSecret = process.env.GREDICE_WEATHER_GO_SECRET;
    const secret = 'a'.repeat(32);
    process.env.VERCEL_ENV = 'preview';
    process.env.GREDICE_WEATHER_GO_SECRET = secret;
    t.after(() => {
        if (previousEnvironment === undefined) delete process.env.VERCEL_ENV;
        else process.env.VERCEL_ENV = previousEnvironment;
        if (previousSecret === undefined)
            delete process.env.GREDICE_WEATHER_GO_SECRET;
        else process.env.GREDICE_WEATHER_GO_SECRET = previousSecret;
    });

    const forecast = [{ day: 'preview-fixture' }];
    const transports: string[] = [];
    let goAvailable = true;
    let cacheReads = 0;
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
            fetchBjelovarForecast: async (
                _now: undefined,
                transport: string,
            ) => {
                transports.push(transport);
                if (transport === 'go' && !goAvailable)
                    throw new Error('Go is unavailable');
                return { forecast };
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
    assert.deepEqual(transports, ['go', 'ts', 'go']);
    assert.equal(cacheReads, 0);

    process.env.VERCEL_ENV = 'production';
    const livePath = await app.request(`${path}?weatherBenchmark=go`, {
        headers,
    });
    assert.equal(livePath.status, 200);
    assert.equal(livePath.headers.get('X-Gredice-Weather-Transport'), null);
    assert.equal(cacheReads, 1);
});
