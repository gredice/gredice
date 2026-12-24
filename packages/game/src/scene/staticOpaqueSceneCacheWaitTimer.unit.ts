import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { StaticOpaqueSceneCacheWaitTimer } from './staticOpaqueSceneCacheWaitTimer';

/** A context whose GPU still works for `busyMs` when it is asked for a pixel. */
function createTimer() {
    const framebuffer = {};
    const state = {
        bound: null as WebGLFramebuffer | null,
        busyMs: 0,
        nowMs: 100,
        readFrom: [] as (WebGLFramebuffer | null)[],
        timedFrames: 0,
    };
    const context = {
        bindFramebuffer: (_target: number, next: WebGLFramebuffer | null) => {
            state.bound = next;
        },
        getParameter: () => state.bound,
        READ_FRAMEBUFFER: 0x8ca8,
        READ_FRAMEBUFFER_BINDING: 0x8caa,
        readPixels: () => {
            state.readFrom.push(state.bound);
            state.nowMs += state.busyMs;
            state.busyMs = 0;
        },
        RGBA: 0x1908,
        UNSIGNED_BYTE: 0x1401,
    } satisfies Parameters<StaticOpaqueSceneCacheWaitTimer['attach']>[0];
    const timer = new StaticOpaqueSceneCacheWaitTimer(
        () => {
            state.timedFrames += 1;
        },
        () => state.nowMs,
    );
    timer.attach(context);
    return { context, framebuffer, state, timer };
}

describe('static opaque scene cache wait timer', () => {
    it('times a frame, but not the work the GPU still had before it', () => {
        const { state, timer } = createTimer();
        assert.equal(timer.supported, true);
        state.busyMs = 7;
        assert.equal(timer.begin('live', 100, 3, true), true);
        // The page draws for 2 ms, and the GPU needs 9 ms more.
        state.nowMs += 2;
        state.busyMs = 9;
        timer.end();
        assert.deepEqual(timer.poll(0), [
            { elapsedMs: 11, kind: 'live', startedAtMs: 100, windowId: 3 },
        ]);
        assert.deepEqual(timer.poll(0), []);
    });

    it('stands still only for a sample the gate needs', () => {
        const { state, timer } = createTimer();
        for (const [kind, isNeeded] of [
            ['hit', false],
            // Captures follow a camera move, where a wait would show.
            ['capture', false],
            ['capture', true],
        ] as const) {
            assert.equal(timer.begin(kind, 0, 0, isNeeded), false);
            timer.end();
        }
        assert.equal(timer.isAvailable(0), false);
        assert.deepEqual(state.readFrom, []);
        assert.equal(state.timedFrames, 0);
        assert.deepEqual(timer.poll(0), []);

        assert.equal(timer.isAvailable(0, true), true);
        assert.equal(timer.begin('hit', 0, 0, true), true);
        assert.equal(timer.isAvailable(0, true), false);
        timer.end();
        // The frame that ends twice is a probe, which ends before its replay.
        timer.end();
        assert.equal(state.readFrom.length, 2);
        assert.equal(state.timedFrames, 1);
        assert.equal(timer.poll(0).length, 1);
    });

    it('reads the canvas and leaves the framebuffer of the renderer bound', () => {
        const { framebuffer, state, timer } = createTimer();
        state.bound = framebuffer;
        timer.begin('hit', 0, 0, true);
        assert.equal(state.bound, framebuffer);
        timer.end();
        assert.equal(state.bound, framebuffer);
        assert.deepEqual(state.readFrom, [null, null]);
    });

    it('leaves the frames to a profiler that times them itself', () => {
        const saved = Object.getOwnPropertyDescriptor(globalThis, 'window');
        try {
            Object.defineProperty(globalThis, 'window', {
                configurable: true,
                value: { __gameProfileGpuTimer: {} },
            });
            const { state, timer } = createTimer();
            assert.equal(timer.isAvailable(0, true), false);
            assert.equal(timer.begin('live', 0, 0, true), false);
            assert.deepEqual(state.readFrom, []);
        } finally {
            if (saved) Object.defineProperty(globalThis, 'window', saved);
            else Reflect.deleteProperty(globalThis, 'window');
        }
    });

    it('drops the samples of a lost context', () => {
        const { context, state, timer } = createTimer();
        timer.begin('hit', 0, 0, true);
        timer.end();
        timer.begin('live', 0, 0, true);
        const epoch = timer.evidenceEpoch;
        timer.markContextLost();
        timer.end();
        assert.deepEqual(timer.poll(0), []);
        assert.equal(timer.evidenceEpoch, epoch + 1);
        assert.equal(timer.isAvailable(0, true), false);
        assert.equal(state.readFrom.length, 3);

        timer.dispose();
        assert.equal(timer.supported, null);
        assert.equal(timer.isAvailable(0, true), false);
        timer.attach(context);
        assert.equal(timer.supported, true);
        assert.equal(timer.isAvailable(0, true), true);
    });
});
