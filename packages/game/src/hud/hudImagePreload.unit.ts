import assert from 'node:assert/strict';
import test from 'node:test';
import { preloadHudImages, scheduleHudImagePreload } from './hudImagePreload';

test('busy frames defer bulk picker images, intent wins, and unmount cancels the next batch', () => {
    const callbacks = new Map<number, IdleRequestCallback>();
    const requests: string[] = [];
    let nextHandle = 0;
    const previousWindow = Object.getOwnPropertyDescriptor(
        globalThis,
        'window',
    );
    Object.defineProperty(globalThis, 'window', {
        configurable: true,
        value: {
            location: new URL('http://localhost/'),
            requestIdleCallback(callback: IdleRequestCallback) {
                callbacks.set(++nextHandle, callback);
                return nextHandle;
            },
            cancelIdleCallback(handle: number) {
                callbacks.delete(handle);
            },
            Image: class extends EventTarget {
                set src(value: string) {
                    requests.push(value);
                    this.dispatchEvent(new Event('load'));
                }
            },
        },
    });
    function tick(timeRemaining: number) {
        const first = callbacks.entries().next().value;
        assert.ok(first);
        callbacks.delete(first[0]);
        first[1]({ didTimeout: false, timeRemaining: () => timeRemaining });
    }
    try {
        const images = Array.from({ length: 10 }, (_, index) => ({
            src: `/test-picker-${index}.webp`,
            width: 64,
            height: 64,
        }));
        const cancel = scheduleHudImagePreload(images);
        tick(0);
        assert.equal(requests.length, 0);
        preloadHudImages([images[0]]);
        assert.equal(requests.length, 1);
        tick(30);
        assert.equal(requests.length, 4);
        assert.equal(callbacks.size, 1);
        cancel?.();
        assert.equal(callbacks.size, 0);
    } finally {
        if (previousWindow)
            Object.defineProperty(globalThis, 'window', previousWindow);
        else Reflect.deleteProperty(globalThis, 'window');
    }
});
