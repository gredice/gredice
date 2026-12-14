import assert from 'node:assert/strict';
import test from 'node:test';
import {
    BufferGeometry,
    Color,
    Float32BufferAttribute,
    SphereGeometry,
} from 'three';
import { createAutumnFoliageGeometry } from './autumnFoliageGeometry';
import { createFoliagePreview } from './foliagePreview';

test('raised leaves keep seasonal colours, normals, topology and repeatable placement', () => {
    const sphere = new SphereGeometry(0.42, 16, 10);
    const canopy = createAutumnFoliageGeometry(
        sphere,
        sphere,
        new Color(1, 0, 0),
        0,
        'test',
    );
    const before = canopy.clone();
    const lush = createFoliagePreview(canopy, 'maple', 'lush', 'test', 1);
    const again = createFoliagePreview(canopy, 'maple', 'lush', 'test', 1);
    assert.deepEqual(canopy.attributes, before.attributes);
    assert.deepEqual(canopy.index?.array, before.index?.array);
    assert.deepEqual(lush.attributes, again.attributes);
    assert.deepEqual(lush.index?.array, again.index?.array);
    const count = lush.getAttribute('position').count;
    assert.ok(count > canopy.getAttribute('position').count);
    assert.ok(lush.index?.array.every((i) => i < count));
    for (const attr of Object.values(lush.attributes)) {
        assert.equal(attr.count, count);
        assert.ok(attr.array.every(Number.isFinite));
    }
    const colors = lush.getAttribute('color');
    for (let i = 0; i < count; i++) {
        assert.ok(colors.getX(i) > 0);
        assert.equal(colors.getY(i), 0);
        assert.equal(colors.getZ(i), 0);
    }
});

test('each fuller option adds detail and Medium reduces the leaf budget', () => {
    const source = new SphereGeometry(0.44, 16, 10);
    source.deleteAttribute('uv');
    let previous = source.index?.count ?? 0;
    for (const style of ['sprigs', 'layers', 'lush'] as const) {
        const high = createFoliagePreview(source, 'shrub', style, 'lobe', 1);
        const medium = createFoliagePreview(
            source,
            'shrub',
            style,
            'lobe',
            0.65,
        );
        assert.ok(high.index && medium.index);
        assert.ok(high.index.count > previous);
        assert.ok(high.index.count > medium.index.count);
        assert.equal(high.hasAttribute('uv'), false);
        previous = high.index.count;
    }
});

test('the pine wood palette swatch is left untouched, even on upward faces', () => {
    const trunk = new BufferGeometry();
    trunk.setAttribute(
        'position',
        new Float32BufferAttribute([0, 0, 0, 0, 0, 4, 4, 0, 0], 3),
    );
    trunk.setAttribute(
        'uv',
        new Float32BufferAttribute([0.24, 0.08, 0.24, 0.08, 0.24, 0.08], 2),
    );
    trunk.computeVertexNormals();
    const pine = createFoliagePreview(trunk, 'pine', 'lush', 'evergreen', 1);
    assert.equal(pine.index?.count, 3);
    assert.deepEqual(
        pine.getAttribute('uv').array,
        trunk.getAttribute('uv').array,
    );
    assert.ok(pine.getAttribute('color').array.every((n) => n === 1));
});
