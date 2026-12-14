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
import { getModelLodRadius, selectModelLod } from './modelLod/modelLod';
import {
    getModelLodGeometries,
    getRenderedModelLodLevel,
} from './modelLodGeometries';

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

async function checkFoliageLevels(source: BufferGeometry) {
    const pending = getModelLodGeometries(source);
    assert.equal(getModelLodGeometries(source), pending);
    const levels = await pending;
    assert.equal(levels[0], source);
    const counts = levels.map((level, tier) => {
        assert.equal(getRenderedModelLodLevel(level), tier);
        for (const [name, attribute] of Object.entries(source.attributes))
            assert.equal(level.getAttribute(name), attribute);
        assert.ok(level.index);
        assert.equal(level.index.count % 3, 0);
        assert.ok(
            level.index.array.every(
                (i) => i < source.attributes.position.count,
            ),
        );
        return level.index.count;
    });
    assert.ok(counts[1] < counts[0] * 0.65);
    assert.ok(counts[2] < counts[1] && counts[2] < counts[0] * 0.5);
    return levels;
}

test('clustered plants share the same zoom thresholds despite different asset scales', () => {
    const source = new SphereGeometry(0.42, 16, 10);
    for (const [kind, scale] of [
        ['tree', 0.5],
        ['bush', 0.5],
        ['maple', 1],
        ['shrub', 1],
    ] as const) {
        const crown = createFoliagePreview(source, kind, 'clusters', 'test', 1);
        const radius = getModelLodRadius(crown);
        assert.ok(radius);
        for (const detail of [1, 1.4]) {
            let level: 0 | 1 | 2 = 0;
            const sequence = [250, 110, 50, 110, 250].map((zoom) => {
                level = selectModelLod(
                    zoom * radius * scale * 2,
                    detail,
                    level,
                );
                return level;
            });
            assert.deepEqual(sequence, [0, 1, 2, 1, 0]);
        }
        crown.dispose();
    }
});

test('clusters fill a rounded canopy from all sides using leaves alone at every zoom', async () => {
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
        // Every near triangle belongs to a leaf fan, including the
        // larger blades that get two extra vertices along the rim.
        const vertices = canopy.getAttribute('position').count;
        assert.ok(canopy.index);
        let cursor = 0;
        for (let first = 0; first < vertices; ) {
            const rim: number = canopy.index.getX(cursor) - first;
            assert.ok(rim === 6 || rim === 8);
            for (let k = 0; k < rim; k++) {
                assert.equal(canopy.index.getX(cursor++), first + rim);
                assert.equal(canopy.index.getX(cursor++), first + k);
                assert.equal(
                    canopy.index.getX(cursor++),
                    first + ((k + 1) % rim),
                );
            }
            first += rim + 1;
        }
        assert.equal(cursor, canopy.index.count);
        assert.ok(vertices > previous);
        previous = vertices;
        const levels = await checkFoliageLevels(canopy);
        for (const level of levels) {
            const mesh = new Mesh(level);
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
        let disposed = 0;
        for (const level of levels.slice(1))
            level.addEventListener('dispose', () => disposed++);
        canopy.dispose();
        assert.equal(disposed, 2);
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

test('both pine shapes retain their wood and grow a pointed tip above four tiers at every zoom', async () => {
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
            assert.equal(getModelLodRadius(pine), 0.5);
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
            for (const level of await checkFoliageLevels(pine)) {
                assert.deepEqual(
                    Array.from(level.index?.array.slice(0, 3) ?? []),
                    [0, 1, 2],
                );
                assertPineTip(level, apex);
            }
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
