import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { resolveWeatherViewSize } from './weatherView';

describe('weather view', () => {
    it('sizes the reference view: 1280 × 800 at zoom 100', () => {
        assert.deepEqual(
            resolveWeatherViewSize(100, { width: 1280, height: 800 }),
            {
                widthPx: 1280,
                heightPx: 800,
                pixelsPerUnit: 100,
                halfWidth: 6.4,
                halfHeight: 4,
            },
        );
    });

    it('shows fewer world units when zoomed in', () => {
        const view = resolveWeatherViewSize(200, { width: 640, height: 400 });
        assert.equal(view.halfWidth, 1.6);
        assert.equal(view.halfHeight, 1);
    });

    it('never divides by a zoom of zero', () => {
        const view = resolveWeatherViewSize(0, { width: 640, height: 400 });
        assert.equal(view.pixelsPerUnit, 1e-6);
        assert.ok(Number.isFinite(view.halfWidth));
        assert.ok(Number.isFinite(view.halfHeight));
    });
});
