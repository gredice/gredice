import assert from 'node:assert/strict';
import test from 'node:test';
import { setImmediate, setTimeout } from 'node:timers/promises';

test('Next fetch clone cleanup handles a body deadline after the reader sees it', async () => {
    // Initialize Node's fetch classes before intercepting Next's finalizer.
    new Response();
    const cleanupFor = new WeakMap<WeakKey, () => void>();
    class CapturedFinalizationRegistry<T> extends FinalizationRegistry<T> {
        constructor(private readonly cleanup: (value: T) => void) {
            super(cleanup);
        }

        override register(target: WeakKey, value: T) {
            cleanupFor.set(target, () => this.cleanup(value));
        }
    }

    const originalRegistry = globalThis.FinalizationRegistry;
    globalThis.FinalizationRegistry = CapturedFinalizationRegistry;
    const { cloneResponse } = await import(
        'next/dist/server/lib/clone-response.js'
    ).finally(() => {
        globalThis.FinalizationRegistry = originalRegistry;
    });

    const deadline = AbortSignal.timeout(0);
    const body = new ReadableStream({
        start(controller) {
            deadline.addEventListener(
                'abort',
                () => controller.error(deadline.reason),
                { once: true },
            );
        },
    });
    const [used, unused] = cloneResponse(new Response(body));
    const cleanup = cleanupFor.get(unused);
    assert.ok(cleanup);

    await Promise.all([
        assert.rejects(used.text(), (error) => {
            assert.equal(error, deadline.reason);
            assert.equal(error.name, 'TimeoutError');
            return true;
        }),
        // AbortSignal.timeout uses an unref'd timer.
        setTimeout(10),
    ]);
    cleanup();
    await setImmediate();
});
