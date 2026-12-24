import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
    readNavigatorIsComputer,
    resolveStaticOpaqueSceneCacheBudget,
} from './staticOpaqueSceneCacheBudget';
import {
    resolveStaticOpaqueSceneCacheTarget,
    staticOpaqueSceneCacheMaximumBytes,
} from './staticOpaqueSceneCacheState';

const mebibyte = 1024 * 1024;

describe('static opaque scene cache budget', () => {
    it('scales with reported device memory up to the existing ceiling', () => {
        assert.deepEqual(
            resolveStaticOpaqueSceneCacheBudget({ deviceMemoryGiB: 8 }),
            {
                bytes: staticOpaqueSceneCacheMaximumBytes,
                deviceMemoryGiB: 8,
                source: 'device-memory',
            },
        );
        assert.equal(
            resolveStaticOpaqueSceneCacheBudget({ deviceMemoryGiB: 4 }).bytes,
            80 * mebibyte,
        );
        assert.equal(
            resolveStaticOpaqueSceneCacheBudget({ deviceMemoryGiB: 2 }).bytes,
            40 * mebibyte,
        );
        assert.equal(
            resolveStaticOpaqueSceneCacheBudget({ deviceMemoryGiB: 32 }).bytes,
            staticOpaqueSceneCacheMaximumBytes,
        );
    });

    it('disables the cache on low-memory devices', () => {
        assert.deepEqual(
            resolveStaticOpaqueSceneCacheBudget({ deviceMemoryGiB: 1 }),
            {
                bytes: 0,
                deviceMemoryGiB: 1,
                source: 'low-device-memory',
            },
        );
    });

    it('treats hidden device memory as a 4 GiB device', () => {
        for (const deviceMemoryGiB of [undefined, null, 0, Number.NaN]) {
            assert.deepEqual(
                resolveStaticOpaqueSceneCacheBudget({ deviceMemoryGiB }),
                {
                    bytes: 80 * mebibyte,
                    deviceMemoryGiB: null,
                    source: 'unknown-device-memory',
                },
            );
        }
    });

    it('gives a computer that hides its memory the budget of 8 GiB', () => {
        const computer = resolveStaticOpaqueSceneCacheBudget({
            deviceMemoryGiB: null,
            isComputer: true,
        });
        assert.deepEqual(computer, {
            bytes: staticOpaqueSceneCacheMaximumBytes,
            deviceMemoryGiB: null,
            source: 'unknown-device-memory',
        });
        // Safari on a desktop screen, which 80 MiB would refuse.
        const target = { height: 1080, width: 1920 };
        for (const [budget, reason] of [
            [computer, 'ready'],
            [resolveStaticOpaqueSceneCacheBudget({}), 'target-budget'],
        ] as const) {
            assert.equal(
                resolveStaticOpaqueSceneCacheTarget({
                    ...target,
                    maximumBytes: budget.bytes,
                }).reason,
                reason,
            );
        }
        // Memory that the browser reports counts more than the guess.
        assert.equal(
            resolveStaticOpaqueSceneCacheBudget({
                deviceMemoryGiB: 2,
                isComputer: true,
            }).bytes,
            40 * mebibyte,
        );
    });

    it('takes only a device without a touch screen for a computer', () => {
        const saved = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
        try {
            for (const [device, isComputer] of [
                [{ hardwareConcurrency: 8, maxTouchPoints: 0 }, true],
                // An iPad calls itself a Mac.
                [{ hardwareConcurrency: 8, maxTouchPoints: 5 }, false],
                [{ hardwareConcurrency: 4, maxTouchPoints: 0 }, false],
                [undefined, false],
            ] as const) {
                Object.defineProperty(globalThis, 'navigator', {
                    configurable: true,
                    value: device,
                });
                assert.equal(readNavigatorIsComputer(), isComputer);
            }
        } finally {
            if (saved) Object.defineProperty(globalThis, 'navigator', saved);
            else Reflect.deleteProperty(globalThis, 'navigator');
        }
    });

    it('rejects targets that exceed the device budget', () => {
        const lowBudget = resolveStaticOpaqueSceneCacheBudget({
            deviceMemoryGiB: 2,
        });
        assert.equal(
            resolveStaticOpaqueSceneCacheTarget({
                height: 1080,
                maximumBytes: lowBudget.bytes,
                width: 1920,
            }).reason,
            'target-budget',
        );
        assert.equal(
            resolveStaticOpaqueSceneCacheTarget({
                height: 720,
                maximumBytes: lowBudget.bytes,
                width: 1280,
            }).reason,
            'ready',
        );
        assert.equal(
            resolveStaticOpaqueSceneCacheTarget({
                height: 1080,
                maximumBytes: lowBudget.bytes,
                sampleCount: 0,
                width: 1920,
            }).reason,
            'ready',
        );
        assert.equal(
            resolveStaticOpaqueSceneCacheTarget({
                height: 0,
                maximumBytes: 0,
                width: 0,
            }).reason,
            'unsupported',
        );
    });
});
