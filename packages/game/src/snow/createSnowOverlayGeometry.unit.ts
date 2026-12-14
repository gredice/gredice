import assert from 'node:assert/strict';
import test from 'node:test';
import { BoxGeometry, PlaneGeometry, Vector3 } from 'three';
import { createSnowOverlayGeometry } from './createSnowOverlayGeometry';

test('terrain snow keeps the top and skirts only the exposed tile edges', () => {
    const source = new BoxGeometry(1, 0.4, 1);
    const exposed = createSnowOverlayGeometry(source, 0);
    const sealed = createSnowOverlayGeometry(source, 0b1111);
    const half = createSnowOverlayGeometry(source, 0b0101);
    assert.equal(exposed.index?.count, (2 + 4 * 2) * 3);
    assert.equal(sealed.index?.count, 2 * 3);
    assert.equal(half.index?.count, (2 + 2 * 2) * 3);
    assert.equal(createSnowOverlayGeometry(source, 0b0101), half);
    assert.notEqual(createSnowOverlayGeometry(source), exposed);
    const layers = half.getAttribute('aSnowLayer');
    const positions = half.getAttribute('position');
    for (let i = 0; i < layers.count; i++) {
        if (layers.getX(i) === 0)
            assert.equal(Math.abs(positions.getZ(i)), 0.5);
    }
    const index = half.getIndex();
    assert.ok(index);
    const liftedPoint = (vertex: number): Vector3 =>
        new Vector3()
            .fromBufferAttribute(positions, vertex)
            .add(new Vector3(0, layers.getX(vertex) * 0.1, 0));
    for (let i = 6; i < index.count; i += 3) {
        const a = liftedPoint(index.getX(i));
        const b = liftedPoint(index.getX(i + 1));
        const c = liftedPoint(index.getX(i + 2));
        const direction = b.sub(a).cross(c.sub(a));
        assert.ok(direction.z * a.z > 0);
    }
    source.dispose();
});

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
