import assert from 'node:assert/strict';
import test from 'node:test';
import {
    BufferGeometry,
    Color,
    Float32BufferAttribute,
    Mesh,
    Raycaster,
    SphereGeometry,
    Vector3,
} from 'three';
import { createAutumnFoliageGeometry } from './autumnFoliageGeometry';
import { getPineSeed, groupPinesBySeed } from './foliageClusters';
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

test('clusters fill a rounded canopy from all sides using leaves alone', () => {
    const source = new SphereGeometry(0.42, 24, 16);
    const ray = new Raycaster();
    const samples = 240;
    let previous = 0;
    for (const detail of [0.65, 1]) {
        const canopy = createFoliagePreview(
            source,
            'maple',
            'clusters',
            'test',
            detail,
        );
        const mesh = new Mesh(canopy);
        // Every vertex and triangle belongs to a seven-vertex, six-facet leaf.
        const vertices = canopy.getAttribute('position').count;
        assert.ok(canopy.index);
        assert.equal(vertices % 7, 0);
        assert.equal(canopy.index.count, (vertices / 7) * 18);
        assert.ok(vertices > previous);
        previous = vertices;
        let hits = 0;
        // A golden-angle sweep catches gaps around the top and the underside.
        for (let i = 0; i < samples; i++) {
            const y = 1 - (2 * i + 1) / samples;
            const r = Math.sqrt(1 - y * y);
            const angle = i * Math.PI * (3 - Math.sqrt(5));
            const point = new Vector3(
                r * Math.cos(angle),
                y,
                r * Math.sin(angle),
            );
            ray.set(point, point.clone().negate());
            if (ray.intersectObject(mesh).length) hits++;
        }
        assert.ok(hits / samples > 0.98);
    }
});

test('pines keep their shape when reordered and share one batch per shape', () => {
    const instances = ['prop:1:-2', 'prop:-3:1', 'prop:-1:2'].map((id) => ({
        block: { id },
    }));
    const groups = groupPinesBySeed(instances, true);
    assert.equal(groups.size, 2);
    assert.equal(Array.from(groups.values()).flat().length, instances.length);
    const reversed = groupPinesBySeed([...instances].reverse(), true);
    for (const instance of instances) {
        const seed = getPineSeed(instance.block.id);
        assert.ok(groups.get(seed)?.includes(instance));
        assert.ok(reversed.get(seed)?.includes(instance));
    }
    const original = groupPinesBySeed(instances, false);
    assert.equal(original.size, 1);
    assert.equal(original.get('evergreen'), instances);
    assert.equal(groupPinesBySeed([instances[0]], true).size, 1);
    assert.equal(groupPinesBySeed(undefined, true).size, 0);
});

function assertPineTip(pine: BufferGeometry, apex: number) {
    const mesh = new Mesh(pine);
    mesh.scale.set(0.09, 1, 0.09);
    mesh.updateMatrixWorld();
    const ray = new Raycaster();
    ray.far = 1;
    // Sample the point and the seam where its leaves meet the next row.
    for (const drop of [0.05, 0.11, 0.13, 0.15]) {
        for (let i = 0; i < 24; i++) {
            const angle = (i * Math.PI) / 12;
            const x = Math.cos(angle);
            const z = Math.sin(angle);
            ray.set(new Vector3(x, apex - drop, z), new Vector3(-x, 0, -z));
            const [hit] = ray.intersectObject(mesh);
            assert.ok(hit, 'the tip is covered from every side');
            if (drop === 0.05) assert.ok(1 - hit.distance < drop);
        }
    }
}

test('both pine shapes retain their wood and grow a pointed tip above four tiers', () => {
    const source = new BufferGeometry();
    source.setAttribute(
        'position',
        new Float32BufferAttribute(
            [0, -1, 0, 0, -0.5, 0, 0.5, -1, 0, 0, 1, 0, 1, 0, 0, 0, 0, 1],
            3,
        ),
    );
    source.setAttribute(
        'uv',
        new Float32BufferAttribute(
            [
                0.24, 0.08, 0.24, 0.08, 0.24, 0.08, 0.04, 0.21, 0.04, 0.21,
                0.04, 0.21,
            ],
            2,
        ),
    );
    source.setIndex([0, 1, 2, 3, 4, 5]);
    source.computeVertexNormals();
    for (const detail of [0.65, 1]) {
        const widths = [];
        for (const seed of ['evergreen', 'slender']) {
            const pine = createFoliagePreview(
                source,
                'pine',
                'clusters',
                seed,
                detail,
            );
            assert.deepEqual(
                Array.from(pine.index?.array.slice(0, 3) ?? []),
                [0, 1, 2],
            );
            const positions = pine.getAttribute('position');
            const tips = new Set<number>();
            for (let i = 3; i < positions.count; i += 7) {
                assert.equal(
                    pine.getAttribute('uv').getX(i),
                    source.getAttribute('uv').getX(3),
                );
                if (Math.hypot(positions.getX(i), positions.getZ(i)) < 0.0001)
                    tips.add(positions.getY(i));
            }
            assert.equal(tips.size, 4);
            const apex = Math.max(...tips);
            assert.ok(apex > 1.08);
            assertPineTip(pine, apex);
            pine.computeBoundingBox();
            assert.ok(pine.boundingBox);
            widths.push(pine.boundingBox.getSize(new Vector3()).x);
        }
        assert.ok(widths[0] > widths[1]);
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
