import assert from 'node:assert/strict';
import test from 'node:test';
import { getGeneratedPlantBatchReadiness } from './generatedPlantBatchReadiness';

const near = {
    chunkCount: 3,
    resolvedChunks: 1,
    failedChunks: 0,
    retryScheduled: false,
    merged: false,
    shaderReady: true,
};

test('mid/far billboards are final, progressively rendered near geometry is pending', () => {
    assert.deepEqual(
        getGeneratedPlantBatchReadiness({
            ...near,
            chunkCount: 0,
            shaderReady: false,
        }),
        { pending: false, failed: false },
    );
    assert.deepEqual(getGeneratedPlantBatchReadiness(near), {
        pending: true,
        failed: false,
    });
    assert.deepEqual(
        getGeneratedPlantBatchReadiness({
            ...near,
            merged: true,
            resolvedChunks: 0,
        }),
        { pending: false, failed: false },
    );
    assert.deepEqual(
        getGeneratedPlantBatchReadiness({
            ...near,
            merged: true,
            shaderReady: false,
        }),
        { pending: true, failed: false },
    );
});

test('waits through the focused retry and settles failures after remaining healthy chunks draw', () => {
    const partial = { ...near, failedChunks: 1 };
    assert.deepEqual(getGeneratedPlantBatchReadiness(partial), {
        pending: true,
        failed: true,
    });
    assert.deepEqual(
        getGeneratedPlantBatchReadiness({
            ...partial,
            resolvedChunks: 2,
            retryScheduled: true,
        }),
        { pending: true, failed: false },
    );
    assert.deepEqual(
        getGeneratedPlantBatchReadiness({ ...partial, resolvedChunks: 2 }),
        { pending: false, failed: true },
    );
});
