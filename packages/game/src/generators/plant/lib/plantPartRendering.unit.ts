import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
    resolvePlantGeometryDetail,
    resolvePlantPartCastShadow,
} from './plantPartRendering';

describe('plant part rendering', () => {
    it('uses compact geometry for nearby beds until the player focuses one', () => {
        for (const tier of ['medium', 'high', 'custom'] as const) {
            assert.equal(resolvePlantGeometryDetail(tier, false), 'compact');
            assert.equal(resolvePlantGeometryDetail(tier, true), 'full');
        }
    });

    it('keeps compact leaves and produce in focused beds on constrained devices', () => {
        for (const tier of ['low', 'auto-constrained'] as const) {
            assert.equal(resolvePlantGeometryDetail(tier, false), 'compact');
            assert.equal(resolvePlantGeometryDetail(tier, true), 'compact');
        }
    });

    it('casts shadows by default', () => {
        assert.equal(resolvePlantPartCastShadow(undefined), true);
    });

    it('preserves an explicit shadow override', () => {
        assert.equal(resolvePlantPartCastShadow(true), true);
        assert.equal(resolvePlantPartCastShadow(false), false);
    });
});
