import assert from 'node:assert/strict';
import test from 'node:test';
import { PlaneGeometry } from 'three';
import { createSnowOverlayGeometry } from './createSnowOverlayGeometry';

test('releases snow geometry as render groups are removed and recreated', () => {
    const steadySource = new PlaneGeometry();
    const steadyOverlay = createSnowOverlayGeometry(steadySource);
    let liveOverlays = 1;
    steadyOverlay.addEventListener('dispose', () => liveOverlays--);

    for (let generation = 0; generation < 8; generation++) {
        const source = new PlaneGeometry();
        const overlay = createSnowOverlayGeometry(source);
        liveOverlays++;
        overlay.addEventListener('dispose', () => liveOverlays--);

        // A second chunk (or an animated instance) can share the overlay.
        assert.equal(createSnowOverlayGeometry(source), overlay);
        assert.equal(liveOverlays, 2);
        source.dispose();
        assert.equal(liveOverlays, 1);
        assert.equal(createSnowOverlayGeometry(steadySource), steadyOverlay);
    }

    steadySource.dispose();
    assert.equal(liveOverlays, 0);
});

test('releases the same cached overlay when its source is used and disposed again', () => {
    const source = new PlaneGeometry();
    const overlay = createSnowOverlayGeometry(source);
    let disposals = 0;
    overlay.addEventListener('dispose', () => disposals++);

    source.dispose();
    assert.equal(createSnowOverlayGeometry(source), overlay);
    source.dispose();
    assert.equal(disposals, 2);
});
