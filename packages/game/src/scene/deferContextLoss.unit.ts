import assert from 'node:assert/strict';
import test from 'node:test';
import {
    contextLossMaximumWaitMs,
    contextLossPollMs,
    deferContextLoss,
} from './deferContextLoss';
import type { GpuFrameFenceContext } from './gpuFramePacer';

const signaled = 0x9119;
const unsignaled = 0x9118;

function createRenderer({ fences = true } = {}) {
    let status = unsignaled;
    let lost = false;
    let stale = false;
    const created: WebGLSync[] = [];
    const deleted: WebGLSync[] = [];
    const fenceContext: GpuFrameFenceContext = {
        SIGNALED: signaled,
        SYNC_GPU_COMMANDS_COMPLETE: 0x9117,
        SYNC_STATUS: 0x9114,
        UNSIGNALED: unsignaled,
        deleteSync: (sync) => {
            if (sync) deleted.push(sync);
        },
        fenceSync: () => {
            const sync: WebGLSync = {};
            created.push(sync);
            return sync;
        },
        getSyncParameter: () => (stale ? null : status),
        isContextLost: () => lost,
        isSync: (sync) => !stale && sync !== null && created.includes(sync),
    };
    // A WebGL 1 context has no fences.
    const webgl1Context: Pick<WebGLRenderingContext, 'isContextLost'> = {
        isContextLost: () => lost,
    };
    const losses: unknown[] = [];
    const renderer = {
        forceContextLoss() {
            losses.push(this);
            lost = true;
        },
        getContext: () => (fences ? fenceContext : webgl1Context),
    };

    return {
        created,
        deleted,
        finishGpuWork: () => {
            status = signaled;
        },
        // A lost and restored context no longer knows the earlier fence.
        restoreContext: () => {
            stale = true;
        },
        losses,
        renderer,
    };
}

function createTimers() {
    let now = 0;
    const pending: { at: number; callback: () => void }[] = [];
    return {
        timers: {
            now: () => now,
            setTimeout: (callback: () => void, delayMs: number) => {
                pending.push({ at: now + delayMs, callback });
            },
        },
        advance(ms: number) {
            now += ms;
            for (;;) {
                const index = pending.findIndex((timer) => timer.at <= now);
                if (index < 0) return;
                const [timer] = pending.splice(index, 1);
                timer?.callback();
            }
        },
        pendingCount: () => pending.length,
    };
}

test('loses the context once the GPU has finished, not when asked', () => {
    const gpu = createRenderer();
    const clock = createTimers();
    deferContextLoss(gpu.renderer, clock.timers);

    gpu.renderer.forceContextLoss();
    assert.equal(gpu.losses.length, 0);
    assert.equal(gpu.created.length, 1);

    clock.advance(contextLossPollMs * 3);
    assert.equal(gpu.losses.length, 0);

    gpu.finishGpuWork();
    clock.advance(contextLossPollMs);
    assert.deepEqual(gpu.losses, [gpu.renderer]);
    assert.deepEqual(gpu.deleted, gpu.created);
    assert.equal(clock.pendingCount(), 0);
});

test('loses the context after the longest wait even if the GPU never finishes', () => {
    const gpu = createRenderer();
    const clock = createTimers();
    deferContextLoss(gpu.renderer, clock.timers);

    gpu.renderer.forceContextLoss();
    clock.advance(contextLossMaximumWaitMs - contextLossPollMs);
    assert.equal(gpu.losses.length, 0);
    clock.advance(contextLossPollMs);
    assert.equal(gpu.losses.length, 1);
    assert.equal(clock.pendingCount(), 0);
});

test('does not wait for a fence from before a restored context', () => {
    const gpu = createRenderer();
    const clock = createTimers();
    deferContextLoss(gpu.renderer, clock.timers);

    gpu.renderer.forceContextLoss();
    gpu.restoreContext();
    clock.advance(contextLossPollMs);
    assert.equal(gpu.losses.length, 1);
    assert.deepEqual(gpu.deleted, []);
    assert.equal(clock.pendingCount(), 0);
});

test('loses a context without fences at once', () => {
    const gpu = createRenderer({ fences: false });
    const clock = createTimers();
    deferContextLoss(gpu.renderer, clock.timers);

    gpu.renderer.forceContextLoss();
    assert.equal(gpu.losses.length, 1);
    assert.equal(clock.pendingCount(), 0);
});

test('defers a renderer once when asked again', () => {
    const gpu = createRenderer();
    const clock = createTimers();
    deferContextLoss(gpu.renderer, clock.timers);
    deferContextLoss(gpu.renderer, clock.timers);

    gpu.renderer.forceContextLoss();
    assert.equal(gpu.created.length, 1);
    gpu.finishGpuWork();
    clock.advance(contextLossPollMs);
    assert.equal(gpu.losses.length, 1);
});
