import assert from 'node:assert/strict';
import test from 'node:test';
import {
    BufferGeometry,
    Color,
    Float32BufferAttribute,
    Mesh,
    MeshBasicMaterial,
    Raycaster,
    SphereGeometry,
    Vector3,
} from 'three';
import {
    foliageDefaults,
    resolveFoliagePreview,
    treeDetail,
} from '../FoliageDetails';
import { createAutumnFoliageGeometry } from './autumnFoliageGeometry';
import {
    adventPineSkirts,
    getPineSeed,
    groupPinesBySeed,
} from './foliageClusters';
import { createFoliagePreview } from './foliagePreview';
import { getModelLodRadius, selectModelLod } from './modelLod/modelLod';
import {
    getModelLodGeometries,
    getRenderedModelLodLevel,
} from './modelLodGeometries';

test('deciduous crowns use real leaves on every profile and stay compact at overview zoom', async () => {
    const { trees } = foliageDefaults({});
    for (const scale of [0.6, 0.8, 1, 1.4]) {
        const profile = {
            pine: false,
            preset: undefined,
            trees,
            configured: scale,
            adaptive: scale,
        };
        const close = resolveFoliagePreview(profile);
        assert.equal(close.foliagePreview, 'clusters');
        assert.ok(close.detail > 0);
        const overview = resolveFoliagePreview({ ...profile, overview: true });
        assert.equal(overview.foliagePreview, 'clusters');
        assert.equal(overview.detail, treeDetail(0.6));
        if (scale >= 1) assert.ok(close.detail > overview.detail);
    }
    const source = new SphereGeometry(0.85, 24, 16);
    const crown = createFoliagePreview(
        source,
        'tree',
        'clusters',
        'test',
        treeDetail(0.6),
    );
    const [near, middle, far] = await getModelLodGeometries(crown);
    assert.ok(near.index && middle.index && far.index);
    assert.ok(near.index.count / 3 <= 500);
    assert.ok(middle.index.count < near.index.count);
    assert.ok(far.index.count < middle.index.count);
    for (const level of [near, middle, far]) visibleLeafColour(level, false);
    crown.dispose();
    source.dispose();
});

test('a pine is always layered leaf sprays; other crowns follow the tree details switch', () => {
    const scales = { configured: 0.6, adaptive: 0.6 };
    for (const trees of [true, false]) {
        // On every device, in the garden and outside it.
        assert.deepEqual(
            resolveFoliagePreview({
                pine: true,
                preset: undefined,
                trees,
                ...scales,
            }),
            { foliagePreview: 'clusters', detail: treeDetail(0.6) },
        );
    }
    assert.ok(treeDetail(0.6) > 0);
    assert.deepEqual(
        resolveFoliagePreview({
            pine: false,
            preset: undefined,
            trees: false,
            ...scales,
        }),
        { foliagePreview: undefined, detail: 0 },
    );
    assert.equal(
        resolveFoliagePreview({
            pine: false,
            preset: undefined,
            trees: true,
            configured: 1,
            adaptive: 1,
        }).foliagePreview,
        'clusters',
    );
    // An art preset under comparison replaces the sprays until the tree
    // details are switched on.
    for (const pine of [true, false]) {
        assert.equal(
            resolveFoliagePreview({
                pine,
                preset: 'lush',
                trees: false,
                configured: 1,
                adaptive: 1,
            }).foliagePreview,
            'lush',
        );
        assert.equal(
            resolveFoliagePreview({
                pine,
                preset: 'lush',
                trees: true,
                configured: 1,
                adaptive: 1,
            }).foliagePreview,
            'clusters',
        );
    }
});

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

// Sharing a colour buffer is not sufficient. A cheaper index can hide all
// the bright folds. Sample the first visible surface from around the plant.
function visibleLeafColour(geometry: BufferGeometry, pine: boolean) {
    const mesh = new Mesh(geometry, new MeshBasicMaterial());
    if (pine) mesh.scale.set(0.09, 1, 0.09);
    mesh.updateMatrixWorld();
    const ray = new Raycaster();
    ray.far = 1;
    const colour = geometry.getAttribute('color');
    const total = new Vector3();
    const vertex = new Vector3();
    const samples = 512;
    let hits = 0;
    for (let i = 0; i < samples; i++) {
        const y = 1 - (2 * i + 1) / samples;
        const r = pine ? 1 : Math.sqrt(1 - y * y);
        const angle = i * Math.PI * (3 - Math.sqrt(5));
        const point = new Vector3(
            r * Math.cos(angle),
            pine ? 0 : y,
            r * Math.sin(angle),
        );
        const direction = point.clone().negate();
        // Sweep across all four pine skirts, above the exposed wood.
        if (pine) point.y = 0.3 + 0.77 * y;
        ray.set(point, direction);
        const [hit] = ray.intersectObject(mesh);
        if (!hit) continue;
        assert.ok(hit.face && hit.barycoord);
        const { a, b, c } = hit.face;
        const weights = hit.barycoord;
        total.addScaledVector(vertex.fromBufferAttribute(colour, a), weights.x);
        total.addScaledVector(vertex.fromBufferAttribute(colour, b), weights.y);
        total.addScaledVector(vertex.fromBufferAttribute(colour, c), weights.z);
        hits++;
    }
    mesh.material.dispose();
    assert.ok(hits / samples > 0.98);
    return total.divideScalar(hits);
}

async function checkFoliageLevels(source: BufferGeometry, pine = false) {
    const pending = getModelLodGeometries(source);
    assert.equal(getModelLodGeometries(source), pending);
    const levels = await pending;
    assert.equal(levels[0], source);
    const reference = visibleLeafColour(source, pine);
    const counts = levels.map((level, tier) => {
        if (tier > 0) {
            const ratio = visibleLeafColour(level, pine).divide(reference);
            for (const channel of ratio.toArray())
                assert.ok(
                    Math.abs(1 - channel) < 0.07,
                    `LOD ${tier} colour ratio ${channel}`,
                );
        }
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
        let disposed = 0;
        for (const level of levels.slice(1))
            level.addEventListener('dispose', () => disposed++);
        canopy.dispose();
        assert.equal(disposed, 2);
    }
});

test('a maple crown of separate masses grows leaves round each one and counts a loose leaf to the nearest', () => {
    // Two pads far apart, as on SeasonalMaple.glb, and one loose leaf
    // beside the second: a fan of three triangles.
    function crownOf(parts: BufferGeometry[]) {
        const positions: number[] = [];
        const normals: number[] = [];
        const indices: number[] = [];
        for (const part of parts) {
            const first = positions.length / 3;
            positions.push(...part.getAttribute('position').array);
            normals.push(...part.getAttribute('normal').array);
            assert.ok(part.index);
            for (const index of part.index.array) indices.push(first + index);
        }
        const crown = new BufferGeometry();
        crown.setAttribute(
            'position',
            new Float32BufferAttribute(positions, 3),
        );
        crown.setAttribute('normal', new Float32BufferAttribute(normals, 3));
        crown.setIndex(indices);
        return crown;
    }
    const left = new SphereGeometry(0.2, 12, 8).translate(-0.5, 1, 0);
    const right = new SphereGeometry(0.2, 12, 8).translate(0.5, 1, 0);
    const leaf = new BufferGeometry();
    leaf.setAttribute(
        'position',
        new Float32BufferAttribute(
            [0.7, 1, 0, 0.9, 1.05, 0, 0.95, 1, 0, 0.9, 0.95, 0],
            3,
        ),
    );
    leaf.setAttribute(
        'normal',
        new Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3),
    );
    leaf.setIndex([0, 1, 2, 0, 2, 3]);
    function reach(crown: BufferGeometry) {
        const grown = createFoliagePreview(
            crown,
            'maple',
            'clusters',
            'pads',
            1,
        );
        const position = grown.getAttribute('position');
        let low = Infinity;
        let high = -Infinity;
        let middle = 0;
        for (let i = 0; i < position.count; i++) {
            low = Math.min(low, position.getX(i));
            high = Math.max(high, position.getX(i));
            if (Math.abs(position.getX(i)) < 0.05) middle++;
        }
        grown.dispose();
        return { low, high, middle, vertices: position.count };
    }
    const pads = reach(crownOf([left, right]));
    // Leaves round both pads and none in the gap between them, where one
    // envelope over the whole crown would put the most.
    assert.ok(pads.low < -0.7 && pads.high > 0.7);
    assert.equal(pads.middle, 0);
    // Other crowns keep one envelope over every part.
    const whole = createFoliagePreview(
        crownOf([left, right]),
        'tree',
        'clusters',
        'pads',
        1,
    );
    const position = whole.getAttribute('position');
    let middle = 0;
    for (let i = 0; i < position.count; i++)
        if (Math.abs(position.getX(i) * 0.5) < 0.05) middle++;
    assert.ok(middle > 0);
    whole.dispose();
    const leafy = reach(crownOf([left, right, leaf]));
    assert.ok(leafy.high > pads.high + 0.1);
    assert.ok(Math.abs(leafy.low - pads.low) < 0.05);
    assert.equal(leafy.middle, 0);
    assert.ok(leafy.vertices > pads.vertices);
});

test('thinning and sparse crowns shed leaves at every zoom and keep the last coloured blades', async () => {
    // Keep the envelope fixed so reductions come from shedding leaves,
    // independent of the smaller meshes used by each seasonal asset.
    const shape = new SphereGeometry(0.34, 16, 10).translate(0, 1.4, 0);
    const source = createAutumnFoliageGeometry(
        shape,
        shape,
        new Color('#35752d'),
        1,
        'autumn:amber',
    );
    for (const detail of [0.65, 1]) {
        const previous = [Infinity, Infinity, Infinity];
        for (const stage of ['full', 'thinning', 'sparse'] as const) {
            const crown = createFoliagePreview(
                source,
                'maple',
                'clusters',
                'autumn:amber',
                detail,
                stage,
            );
            const { position, color } = crown.attributes;
            let nearer = Infinity;
            for (const [tier, level] of (
                await getModelLodGeometries(crown)
            ).entries()) {
                const index = level.index;
                assert.ok(index);
                assert.equal(level.attributes.color, color);
                assert.ok(
                    index.count > 0 &&
                        index.count < nearer &&
                        index.count < previous[tier],
                );
                previous[tier] = index.count;
                nearer = index.count;
                if (stage !== 'sparse') continue;
                // Every remaining blade is a folded fan. No smooth core.
                const used = new Set(index.array);
                assert.equal(position.count % 9, 0);
                for (let root = 0; root < position.count; root += 9) {
                    for (const vertex of [root, root + 4, root + 8]) {
                        assert.ok(used.has(vertex));
                        assert.ok(position.getY(vertex) > 0.8);
                        assert.ok(color.getX(vertex) > color.getY(vertex));
                    }
                }
            }
            crown.dispose();
        }
    }
    source.dispose();
    shape.dispose();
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

test('Advent ornaments follow the four evergreen skirts and taper toward the star', () => {
    let last = Infinity;
    assert.deepEqual(
        adventPineSkirts.map(({ hem }) => hem),
        [-0.575, -0.17, 0.22, 0.575],
    );
    for (const [index, { hem, top, radius }] of adventPineSkirts.entries()) {
        const reach = radius(hem);
        assert.ok(reach < last && reach > 0.2 && reach < 0.5);
        assert.ok(radius(hem + 0.2) < reach);
        // Each skirt ends under the hem of the next, the last at the tip.
        assert.equal(top, adventPineSkirts[index + 1]?.hem ?? 1.115);
        last = reach;
    }
});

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
    let previous = 0;
    for (const detail of [treeDetail(0.6), treeDetail(1), treeDetail(1.4)]) {
        const widths = [];
        let total = 0;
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
            total += positions.count;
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
            for (const level of await checkFoliageLevels(pine, true)) {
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
        assert.ok(total > previous);
        previous = total;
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
