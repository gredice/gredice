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

    assert.equal(await fetchRawDhmzForecast(), 'compact');
    assert.deepEqual(requests, [worker]);
    goState = 'unavailable';
    assert.equal(await fetchRawDhmzForecast(), 'full');
    assert.deepEqual(requests, [worker, worker, source]);
    goState = 'hung';
    assert.equal(await fetchRawDhmzForecast(), 'full');
    assert.deepEqual(requests, [worker, worker, source, worker, source]);
});
