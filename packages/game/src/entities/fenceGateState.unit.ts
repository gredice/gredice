import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
    fenceGateClosedVariant,
    fenceGateOpenVariant,
    getToggledFenceGateVariant,
    getWhiteGatePosts,
    isFenceGateOpen,
} from './fenceGateState';

describe('fence gate state', () => {
    it('uses the white fence end picket on each connected side of a gate', () => {
        const none = { n: false, e: false, s: false, w: false, total: 0 };
        for (const [rotation, latch] of ['n', 'e', 's', 'w'].entries()) {
            const hinge = ['s', 'w', 'n', 'e'][rotation];
            const side = ['e', 's', 'w', 'n'][rotation];
            for (const hingeFence of [true, false]) {
                for (const latchFence of [true, false]) {
                    const fences = {
                        ...none,
                        [hinge]: hingeFence,
                        [latch]: latchFence,
                        [side]: true,
                        total: 1 + Number(hingeFence) + Number(latchFence),
                    };
                    assert.deepEqual(getWhiteGatePosts(fences, rotation), {
                        hinge: !hingeFence,
                        latch: !latchFence,
                    });
                }
            }
        }
    });

    it('fails closed for missing and unknown variants', () => {
        assert.equal(
            isFenceGateOpen({ name: 'FenceGate', variant: undefined }),
            false,
        );
        assert.equal(
            isFenceGateOpen({ name: 'FenceGate', variant: 99 }),
            false,
        );
        assert.equal(
            isFenceGateOpen({ name: 'Fence', variant: fenceGateOpenVariant }),
            false,
        );
    });

    it('toggles all gate materials between explicit persisted variants', () => {
        for (const name of [
            'FenceGate',
            'WhiteFenceGate',
            'StoneFenceGate',
            'PolishedStoneFenceGate',
            'AutumnFenceGate',
            'WinterGate',
        ]) {
            assert.equal(
                getToggledFenceGateVariant({ name, variant: null }),
                fenceGateOpenVariant,
            );
            assert.equal(
                getToggledFenceGateVariant({
                    name,
                    variant: fenceGateOpenVariant,
                }),
                fenceGateClosedVariant,
            );
        }
    });
});
