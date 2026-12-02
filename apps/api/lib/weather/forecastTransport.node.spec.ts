import assert from 'node:assert/strict';
import test from 'node:test';
import { fetchRawDhmzForecast } from './forecastTransport';

const source = 'https://meteo.hr/7d_graf_i_simboli.xml';
const worker = 'http://127.0.0.1:39184/api/internal/weather/forecast';
const secret = 'a'.repeat(32);

test('use the authenticated Go source and reserve time for direct fallback', async (t) => {
    const config = {
        GREDICE_WEATHER_GO: '1',
        GREDICE_WEATHER_GO_ORIGIN: 'http://127.0.0.1:39184',
        GREDICE_WEATHER_GO_SECRET: secret,
    };
    for (const [name, value] of Object.entries(config)) {
        const previous = process.env[name];
        process.env[name] = value;
        t.after(() => {
            if (previous === undefined) delete process.env[name];
            else process.env[name] = previous;
        });
    }

    let goState: 'available' | 'unavailable' | 'hung' = 'available';
    const timeouts = new Map<number, AbortController>();
    t.mock.method(AbortSignal, 'timeout', (milliseconds: number) => {
        const timer = new AbortController();
        timeouts.set(milliseconds, timer);
        return timer.signal;
    });
    t.mock.method(console, 'warn', () => {});
    const requests: string[] = [];
    t.mock.method(
        globalThis,
        'fetch',
        async (url: string | URL, init: RequestInit) => {
            requests.push(String(url));
            if (String(url) === worker) {
                assert.equal(
                    new Headers(init.headers).get('authorization'),
                    `Bearer ${secret}`,
                );
                assert.equal(init.redirect, 'error');
                if (goState === 'hung') {
                    timeouts
                        .get(3_000)
                        ?.abort(
                            new DOMException('Native timeout', 'TimeoutError'),
                        );
                    init.signal?.throwIfAborted();
                    assert.fail(
                        'The Go sub-deadline should abort the native request',
                    );
                }
                return goState === 'available'
                    ? new Response('compact', {
                          headers: { 'X-Gredice-Weather-Format': 'compact-v1' },
                      })
                    : new Response('unavailable', { status: 502 });
            }
            assert.equal(String(url), source);
            assert.equal(init.headers, undefined);
            assert.equal(init.signal, timeouts.get(5_000)?.signal);
            assert.equal(init.signal?.aborted, false);
            return new Response('full');
        },
    );

    assert.deepEqual(await fetchRawDhmzForecast(), {
        xml: 'compact',
        transport: 'go',
    });
    assert.deepEqual(requests, [worker]);
    goState = 'unavailable';
    assert.deepEqual(await fetchRawDhmzForecast(), {
        xml: 'full',
        transport: 'ts',
    });
    assert.deepEqual(requests, [worker, worker, source]);
    goState = 'hung';
    assert.deepEqual(await fetchRawDhmzForecast(), {
        xml: 'full',
        transport: 'ts',
    });
    assert.deepEqual(requests, [worker, worker, source, worker, source]);

    requests.length = 0;
    assert.deepEqual(await fetchRawDhmzForecast('ts'), {
        xml: 'full',
        transport: 'ts',
    });
    assert.deepEqual(requests, [source]);
    await assert.rejects(
        fetchRawDhmzForecast('go'),
        /Go weather forecast unavailable/,
    );
    assert.deepEqual(requests, [source, worker]);
});

test('use Vercel Preview credentials only for the same project', async (t) => {
    const tokenBody = Buffer.from(
        JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 60 }),
    ).toString('base64url');
    const oidc = `header.${tokenBody}.signature`;
    const config: Record<string, string | undefined> = {
        GREDICE_WEATHER_GO: '1',
        GREDICE_WEATHER_GO_ORIGIN: undefined,
        GREDICE_WEATHER_GO_SECRET: secret,
        VERCEL_ENV: 'preview',
        VERCEL_URL: 'weather-preview.vercel.app',
        VERCEL_OIDC_TOKEN: oidc,
        VERCEL_AUTOMATION_BYPASS_SECRET: 'test-automation-credential',
    };
    for (const [name, value] of Object.entries(config)) {
        const previous = process.env[name];
        if (value === undefined) delete process.env[name];
        else process.env[name] = value;
        t.after(() => {
            if (previous === undefined) delete process.env[name];
            else process.env[name] = previous;
        });
    }

    const requests: {
        url: string;
        oidc: string | null;
        bypass: string | null;
    }[] = [];
    t.mock.method(globalThis, 'fetch', async (url: URL, init: RequestInit) => {
        const headers = new Headers(init.headers);
        assert.equal(headers.get('Authorization'), `Bearer ${secret}`);
        requests.push({
            url: url.href,
            oidc: headers.get('x-vercel-trusted-oidc-idp-token'),
            bypass: headers.get('x-vercel-protection-bypass'),
        });
        return requests.length === 1
            ? new Response('protected', { status: 401 })
            : new Response('compact', {
                  headers: { 'X-Gredice-Weather-Format': 'compact-v1' },
              });
    });

    assert.deepEqual(await fetchRawDhmzForecast('go'), {
        xml: 'compact',
        transport: 'go',
    });
    const previewWorker =
        'https://weather-preview.vercel.app/api/internal/weather/forecast';
    assert.deepEqual(requests, [
        { url: previewWorker, oidc, bypass: null },
        {
            url: previewWorker,
            oidc: null,
            bypass: config.VERCEL_AUTOMATION_BYPASS_SECRET,
        },
    ]);

    process.env.GREDICE_WEATHER_GO_ORIGIN = 'https://other-weather.vercel.app';
    assert.deepEqual(await fetchRawDhmzForecast('go'), {
        xml: 'compact',
        transport: 'go',
    });
    assert.deepEqual(requests.at(-1), {
        url: 'https://other-weather.vercel.app/api/internal/weather/forecast',
        oidc: null,
        bypass: null,
    });
});
