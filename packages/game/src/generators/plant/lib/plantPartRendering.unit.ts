import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
    resolvePlantGeometryDetail,
    resolvePlantPartCastShadow,
} from './plantPartRendering';

describe('plant part rendering', () => {
    it('only constrained quality tiers select compact leaves and produce', () => {
        assert.equal(resolvePlantGeometryDetail('low'), 'compact');
        assert.equal(resolvePlantGeometryDetail('auto-constrained'), 'compact');
        assert.equal(resolvePlantGeometryDetail('medium'), 'full');
        assert.equal(resolvePlantGeometryDetail('high'), 'full');
        assert.equal(resolvePlantGeometryDetail('custom'), 'full');
    });

    it('casts shadows by default', () => {
        assert.equal(resolvePlantPartCastShadow(undefined), true);
    });

    it('preserves an explicit shadow override', () => {
        assert.equal(resolvePlantPartCastShadow(true), true);
        assert.equal(resolvePlantPartCastShadow(false), false);
    });
});
