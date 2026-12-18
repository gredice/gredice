import assert from 'node:assert/strict';
import test from 'node:test';
import { setImmediate } from 'node:timers/promises';

test('keeps the public CTA background task alive until analytics delivery finishes', async (t) => {
    const origin = 'https://www.gredice.com';
    const headers = new Headers({ origin, 'content-type': 'application/json' });
    const tasks: Array<() => Promise<void>> = [];
    const delivery = Promise.withResolvers<void>();
    const captureImmediate = t.mock.fn(() => delivery.promise);
    t.mock.module('next/server', {
        namedExports: {
            after: (task: () => Promise<void>) => tasks.push(task),
            NextResponse: Response,
        },
    });
    t.mock.module('next/headers', {
        namedExports: {
            headers: async () => headers,
            cookies: async () => new Map(),
        },
    });
    t.mock.module('../../../lib/posthog-server.ts', {
        namedExports: {
            getPostHogClient: async () => ({
                captureImmediate,
                capture: () => undefined,
            }),
        },
    });

    const { POST } = await import('./route');
    const response = await POST(
        new Request(new URL('/api/tracking', origin), {
            method: 'POST',
            headers,
            body: JSON.stringify({
                eventName: 'content_cta_clicked',
                touch: 'tomato.direct',
            }),
        }),
    );
    assert.equal(response.status, 204);
    assert.equal(tasks.length, 1);
    assert.equal(captureImmediate.mock.callCount(), 0);

    let completed = false;
    const pending = tasks[0]().then(() => {
        completed = true;
    });
    await setImmediate();
    assert.equal(completed, false);
    assert.equal(captureImmediate.mock.callCount(), 1);
    delivery.resolve();
    await pending;
    assert.equal(completed, true);
});
