import assert from 'node:assert/strict';
import test from 'node:test';
import { type GpuFrameFenceContext, GpuFramePacer } from './gpuFramePacer';

const signaled = 0x9119;
const unsignaled = 0x9118;

function createFenceContext() {
    const statuses = new Map<WebGLSync, number>();
    const created: WebGLSync[] = [];
    const deleted: WebGLSync[] = [];
    let lost = false;
    const context: GpuFrameFenceContext = {
        SIGNALED: signaled,
        SYNC_GPU_COMMANDS_COMPLETE: 0x9117,
        SYNC_STATUS: 0x9114,
        UNSIGNALED: unsignaled,
        deleteSync: (sync) => {
            if (sync) deleted.push(sync);
        },
        fenceSync: () => {
            const sync: WebGLSync = {};
            statuses.set(sync, unsignaled);
            created.push(sync);
            return sync;
        },
        // Like WebGL, an unknown or stale fence reports nothing.
        getSyncParameter: (sync) =>
            lost ? null : (statuses.get(sync) ?? null),
        isContextLost: () => lost,
        isSync: (sync) => !lost && sync !== null && statuses.has(sync),
    };

    return {
        context,
        deleted,
        loseContext: () => {
            lost = true;
        },
        // A restored context no longer knows the fences made before the loss.
        restoreContext: () => {
            lost = false;
            statuses.clear();
        },
        signalAll: () => {
            for (const sync of statuses.keys()) statuses.set(sync, signaled);
        },
        syncs: () => [...created],
    };
}

test('holds the next frame until the previous frame finishes on the GPU', () => {
    const gpu = createFenceContext();
    const pacer = new GpuFramePacer();

    assert.equal(pacer.isGpuBusy(), false);
    pacer.recordFrame(gpu.context);
    assert.equal(pacer.isGpuBusy(), true);
    assert.equal(pacer.isGpuBusy(), true);

    gpu.signalAll();
    assert.equal(pacer.isGpuBusy(), false);
    assert.deepEqual(gpu.deleted, gpu.syncs());
    assert.equal(pacer.isGpuBusy(), false);
});

test('keeps only the latest frame fence', () => {
    const gpu = createFenceContext();
    const pacer = new GpuFramePacer();

    pacer.recordFrame(gpu.context);
    pacer.recordFrame(gpu.context);

    const [first, second] = gpu.syncs();
    assert.deepEqual(gpu.deleted, [first]);
    assert.equal(pacer.isGpuBusy(), true);
    pacer.release();
    assert.deepEqual(gpu.deleted, [first, second]);
    assert.equal(pacer.isGpuBusy(), false);
});

test('never holds frames for a lost context', () => {
    const gpu = createFenceContext();
    const pacer = new GpuFramePacer();

    pacer.recordFrame(gpu.context);
    gpu.loseContext();
    assert.equal(pacer.isGpuBusy(), false);
    // A lost context deletes its objects itself.
    assert.deepEqual(gpu.deleted, []);

    pacer.recordFrame(gpu.context);
    assert.equal(gpu.syncs().length, 1);
    assert.equal(pacer.isGpuBusy(), false);
});

test('releases a fence from before a lost and restored context', () => {
    const gpu = createFenceContext();
    const pacer = new GpuFramePacer();

    pacer.recordFrame(gpu.context);
    assert.equal(pacer.isGpuBusy(), true);
    // The scene stops asking while the context is lost.
    gpu.loseContext();
    gpu.restoreContext();
    assert.equal(pacer.isGpuBusy(), false);
    // The stale fence is not one of the restored context's objects.
    assert.deepEqual(gpu.deleted, []);

    pacer.recordFrame(gpu.context);
    assert.equal(pacer.isGpuBusy(), true);
});

test('does not pace a renderer without fences', () => {
    const pacer = new GpuFramePacer();

    pacer.recordFrame(null);
    assert.equal(pacer.isGpuBusy(), false);
});
