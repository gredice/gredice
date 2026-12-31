import assert from 'node:assert/strict';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';

test('auth captures omit browser identifiers added by the Next SDK to ordinary captures', async (t) => {
    const original = { ...process.env };
    Object.assign(process.env, {
        NODE_ENV: 'production',
        NEXT_PUBLIC_POSTHOG_KEY: 'phc_fixture',
        POSTHOG_SERVER_HOST: 'https://analytics.invalid',
    });
    t.after(() => {
        process.env = original;
    });

    t.mock.module('next/headers.js', {
        exports: {
            cookies: async () => ({
                get: (name: string) =>
                    name === 'ph_phc_fixture_posthog'
                        ? {
                              value: JSON.stringify({
                                  distinct_id: 'browser-user',
                                  $device_id: 'browser-device',
                              }),
                          }
                        : undefined,
            }),
            headers: async () =>
                new Headers({
                    'x-posthog-distinct-id': 'browser-user',
                    'x-posthog-session-id': 'browser-session',
                    'x-posthog-window-id': 'browser-window',
                }),
        },
    });
    // The full Next entry point also exports Client Components, which the
    // Node test runner cannot load with the react-server condition.
    const { createPostHog } = await import(
        new URL(
            './server/createPostHog.js',
            import.meta.resolve('@posthog/next'),
        ).href
    );
    t.mock.module('@posthog/next', { exports: { createPostHog } });
    const batches: string[] = [];
    t.mock.method(
        globalThis,
        'fetch',
        async (_url: string, init: RequestInit) => {
            const body = init.body;
            if (typeof body === 'string') {
                batches.push(body);
            } else if (body instanceof Uint8Array) {
                batches.push(gunzipSync(body).toString());
            }
            return Response.json({ status: 1 });
        },
    );

    const { getPostHogClient } = await import('../posthog-server');
    const { trackAuthEvent } = await import('./authAnalytics');
    const client = await getPostHogClient();
    await client.capture({ event: 'control', distinctId: 'explicit' });
    await trackAuthEvent({ event: 'user_signed_up', provider: 'password' });

    await t.waitFor(() => assert.equal(batches.length, 2));
    const control = batches.find((batch) => batch.includes('"control"'));
    const signup = batches.find((batch) => batch.includes('"user_signed_up"'));
    assert.ok(control);
    assert.ok(signup);
    for (const id of ['browser-device', 'browser-session', 'browser-window']) {
        assert.ok(control.includes(id), id);
    }
    assert.doesNotMatch(signup, /browser-|\$(device|session|window)_id/);
    assert.partialDeepStrictEqual(JSON.parse(signup), {
        batch: [
            {
                event: 'user_signed_up',
                options: { process_person_profile: false },
                properties: { $geoip_disable: true },
            },
        ],
    });
});
