import assert from 'node:assert/strict';
import { test } from 'node:test';
import { describeStaticCache } from './describeStaticCache';

const admitted = {
    staticOpaqueSceneCacheBenefitNetGpuMsPerFrame: 3.84,
    staticOpaqueSceneCacheBenefitReason: 'gpu-savings',
    staticOpaqueSceneCacheBenefitStatus: 'enabled',
    staticOpaqueSceneCacheReason: 'ready',
    staticOpaqueSceneCacheState: 'ready',
} as const;

test('says what the cache saves, also while the camera moves', () => {
    assert.equal(describeStaticCache(admitted), 'on · saves 3.8 ms per frame');
    assert.equal(
        describeStaticCache({
            ...admitted,
            staticOpaqueSceneCacheReason: 'interaction',
            staticOpaqueSceneCacheState: 'bypass',
        }),
        'on · saves 3.8 ms per frame',
    );
});

test('names the reason of the gate while the cache is off', () => {
    assert.equal(
        describeStaticCache({
            staticOpaqueSceneCacheBenefitReason: 'gpu-cost',
            staticOpaqueSceneCacheBenefitStatus: 'disabled',
            staticOpaqueSceneCacheReason: 'low-benefit',
            staticOpaqueSceneCacheState: 'bypass',
        }),
        'off · gpu-cost',
    );
    assert.equal(describeStaticCache(), 'off · n/a');
});

test('does not call a cache on that has outgrown its memory budget', () => {
    const overBudget = {
        staticOpaqueSceneCacheReason: 'target-budget',
        staticOpaqueSceneCacheState: 'unsupported',
    } as const;
    assert.equal(
        describeStaticCache({ ...admitted, ...overBudget }),
        'off · target-budget',
    );
    assert.equal(
        describeStaticCache({
            staticOpaqueSceneCacheBenefitReason: 'warming-up',
            staticOpaqueSceneCacheBenefitStatus: 'probing',
            ...overBudget,
        }),
        'off · target-budget',
    );
});
