import assert from 'node:assert/strict';
import test from 'node:test';
import {
    BoxGeometry,
    type BufferGeometry,
    PlaneGeometry,
    Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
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

test("the sides of a prop's snow rise with its top and show from outside", () => {
    const source = new BoxGeometry(1, 0.4, 1);
    const overlay = createSnowOverlayGeometry(source);
    const positions = overlay.getAttribute('position');
    const normals = overlay.getAttribute('normal');
    const layers = overlay.getAttribute('aSnowLayer');
    const skirts = overlay.getAttribute('aSnowSkirt');
    const index = overlay.getIndex();
    assert.ok(index);
    const firstSkirt = source.getAttribute('position').count;
    const sourceIndexCount = source.getIndex()?.count ?? 0;
    for (let i = 0; i < positions.count; i++)
        assert.equal(skirts.getX(i), i < firstSkirt ? 0 : 1);

    // The shell grows along the normals. A side keeps the normal of the face
    // it belongs to, so it stays closed against the top at every depth and
    // takes the same cover (none on a wall).
    const lifted = (vertex: number) =>
        new Vector3()
            .fromBufferAttribute(positions, vertex)
            .addScaledVector(
                new Vector3().fromBufferAttribute(normals, vertex),
                layers.getX(vertex) * 0.1,
            );
    let topSides = 0;
    for (let i = sourceIndexCount; i < index.count; i += 3) {
        const a: Vector3 = lifted(index.getX(i));
        const b: Vector3 = lifted(index.getX(i + 1));
        const c: Vector3 = lifted(index.getX(i + 2));
        const faceNormal = new Vector3().fromBufferAttribute(
            normals,
            index.getX(i),
        );
        const outward: Vector3 = b
            .clone()
            .sub(a)
            .cross(c.clone().sub(a))
            .normalize();
        assert.ok(Math.abs(outward.dot(faceNormal)) < 1e-6);
        assert.ok(
            outward.dot(
                a.clone().sub(faceNormal.multiplyScalar(a.dot(faceNormal))),
            ) > 0,
        );
        if (normals.getY(index.getX(i)) > 0.9) topSides++;
    }
    assert.equal(topSides, 4 * 2);
    source.dispose();
});

test('snow runs on without a side where two parts of one top meet', () => {
    // Two squares side by side with no shared vertices, as a texture seam
    // leaves them.
    const left = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const right = left.clone().translate(1, 0, 0);
    const top = mergeGeometries([left, right]);
    const sides = (source: BufferGeometry) =>
        ((createSnowOverlayGeometry(source).index?.count ?? 0) -
            (source.index?.count ?? 0)) /
        6;
    assert.equal(sides(left), 4);
    assert.equal(sides(top), 6);

    // A ridge is not one top: each side keeps its own snow.
    const ridge = mergeGeometries([
        left.clone().translate(-0.5, 0, 0).rotateZ(0.5),
        left.clone().translate(0.5, 0, 0).rotateZ(-0.5),
    ]);
    assert.equal(sides(ridge), 8);
    for (const geometry of [left, right, top, ridge]) geometry.dispose();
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
