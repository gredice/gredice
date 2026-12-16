import assert from 'node:assert/strict';
import test from 'node:test';
import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three';
import { createSnowOverlayGeometry } from '../../snow/createSnowOverlayGeometry';
import { createMeshInstanceMatrix } from '../chunkedMeshGeometry';
import {
    chunkGroundMulchTiles,
    createGroundMulchBatchGeometry,
    createGroundMulchGeometryCache,
    getGroundMulchChunkBatches,
    getGroundMulchTiles,
    groundMulchSnowLift,
    groupGroundMulchVariants,
} from './groundMulchBatches';
import {
    createMulchBlockPatchGeometry,
    createMulchPatchGeometry,
    fullMulchPatchConnectionMask,
    getMulchPatchConnectionMask,
    getMulchPatchConnectionsFromMask,
} from './mulchPatchGeometry';

function woodTile(x: number, z: number, rotation = 0) {
    return {
        block: { id: `wood:${x}:${z}`, name: 'MulchWood', rotation },
        position: [x, 0.4, z] satisfies [number, number, number],
        rotation,
    };
}

const sparse = [woodTile(0, 0), woodTile(1, 0), woodTile(0, 6), woodTile(1, 6)];
const dense = Array.from({ length: 64 }, (_, index) =>
    woodTile(index % 8, Math.floor(index / 8)),
);

for (const [name, tiles, before, after] of [
    ['sparse pairs', sparse, 4, 1],
    ['dense 8 by 8', dense, 7, 2],
] as const) {
    test(`batches ${name} in one chunk with and without snow`, () => {
        const projected = getGroundMulchTiles(tiles);
        const chunks = chunkGroundMulchTiles(projected);
        assert.equal(chunks.length, 1);
        const [chunk] = chunks;
        assert.ok(chunk);
        const batches = getGroundMulchChunkBatches(chunk);
        const previousDraws =
            groupGroundMulchVariants(projected).get('MulchWood')?.size ?? 0;
        assert.deepEqual(
            [previousDraws, previousDraws * 2],
            [before, before * 2],
        );
        assert.deepEqual(
            [batches.length, batches.length * 2],
            [after, after * 2],
        );
        assert.equal(
            batches
                .flatMap((batch) => batch.variants)
                .flatMap((variant) => variant.instances).length,
            tiles.length,
        );
        if (name === 'dense 8 by 8') {
            const interior = batches.find(
                ({ key }) => key === 'MulchWood:interior',
            );
            assert.deepEqual(
                interior?.variants.map(({ mask, instances }) => [
                    mask,
                    instances.length,
                ]),
                [[fullMulchPatchConnectionMask, 36]],
            );
        }
    });
}

test('reuses chunks unaffected by a neighbour change elsewhere', () => {
    const distant = woodTile(16, 16);
    const old = chunkGroundMulchTiles(
        getGroundMulchTiles([...sparse, distant]),
    );
    const next = chunkGroundMulchTiles(
        getGroundMulchTiles([...sparse.slice(1), distant]),
        old,
    );
    assert.notEqual(next[0], old[0]);
    assert.equal(next[1], old[1]);
    assert.notEqual(next[0]?.instances[0]?.mask, old[0]?.instances[1]?.mask);
});

test('merged base and snow preserve transformed vertices and tile-space shader inputs', () => {
    const [chunk] = chunkGroundMulchTiles(getGroundMulchTiles(sparse));
    assert.ok(chunk);
    const [batch] = getGroundMulchChunkBatches(chunk);
    assert.ok(batch);
    const baseGeometries = new Map<number, BufferGeometry>();
    function getGeometry(mask: number) {
        const cached = baseGeometries.get(mask);
        if (cached) return cached;
        const geometry = createMulchPatchGeometry({
            connections: getMulchPatchConnectionsFromMask(mask),
            layout: {
                bedColor: '#633a1b',
                pieces: [
                    {
                        positions: [
                            0.42, 0.02, 0.03, 0.47, 0.02, 0.03, 0.44, 0.05,
                            0.08,
                        ],
                        colors: [1, 0, 0, 1, 0, 0, 1, 0, 0],
                        indices: [0, 1, 2],
                    },
                ],
            },
        });
        baseGeometries.set(mask, geometry);
        return geometry;
    }

    const origin = sparse[0]?.position ?? [0, 0, 0];
    for (const snow of [false, true]) {
        const merged = createGroundMulchBatchGeometry(
            batch.variants,
            getGeometry,
            snow,
            origin,
        );
        assert.equal(merged.groups.length, 0);
        const local = merged.getAttribute(
            snow ? 'snowTilePosition' : 'mulchTilePosition',
        );
        const mergedPosition = merged.getAttribute('position');
        const mergedIndex = merged.getIndex();
        assert.ok(mergedIndex);
        let vertex = 0;
        let index = 0;
        for (const { mask, instances } of batch.variants) {
            const base = getGeometry(mask);
            const source = snow ? createSnowOverlayGeometry(base) : base;
            const sourcePosition = source.getAttribute('position');
            const sourceIndex = source.getIndex();
            assert.ok(sourceIndex);
            for (const instance of instances) {
                const matrix = createMeshInstanceMatrix(
                    instance,
                    {
                        position: [0, snow ? groundMulchSnowLift : 0, 0],
                        rotation: [0, 0, 0],
                    },
                    undefined,
                );
                for (let i = 0; i < sourceIndex.count; i++) {
                    assert.equal(
                        mergedIndex.getX(index++),
                        vertex + sourceIndex.getX(i),
                    );
                }
                for (let i = 0; i < sourcePosition.count; i++, vertex++) {
                    const point = new Vector3().fromBufferAttribute(
                        sourcePosition,
                        i,
                    );
                    assert.deepEqual(
                        new Vector3().fromBufferAttribute(local, vertex),
                        point,
                    );
                    if (snow) {
                        assert.equal(
                            merged.getAttribute('aSnowSkirt').getX(vertex),
                            source.getAttribute('aSnowSkirt').getX(i),
                        );
                    }
                    const world = new Vector3()
                        .fromBufferAttribute(mergedPosition, vertex)
                        .add(new Vector3(...origin));
                    assert.ok(
                        world.distanceTo(point.applyMatrix4(matrix)) < 1e-6,
                    );
                }
            }
        }
        assert.equal(vertex, mergedPosition.count);
        assert.equal(index, mergedIndex.count);
        merged.dispose();
    }
    for (const geometry of baseGeometries.values()) geometry.dispose();
});

/**
 * A mulch model as the exporter writes one, a third of a tile wide: a grid
 * of small chips, each a triangle carrying its centre as UV, on a bed
 * triangle whose UV lies outside the tile.
 */
function createChipModel() {
    const positions: number[] = [];
    const uvs: number[] = [];
    for (let row = 0; row < 4; row += 1) {
        for (let column = 0; column < 4; column += 1) {
            const x = (-0.36 + column * 0.24) / 3;
            const z = (-0.36 + row * 0.24) / 3;
            positions.push(
                ...[x - 0.012, 0.02, z - 0.012],
                ...[x + 0.012, 0.02, z - 0.012],
                ...[x, 0.05, z + 0.012],
            );
            uvs.push(...Array.from({ length: 3 }, () => [x, z]).flat());
        }
    }
    positions.push(-0.16, 0, -0.16, 0.16, 0, -0.16, 0, 0.026, 0.16);
    uvs.push(2, -1, 2, -1, 2, -1);
    const model = new BufferGeometry();
    model.setAttribute('position', new Float32BufferAttribute(positions, 3));
    model.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
    model.setAttribute(
        'color',
        new Float32BufferAttribute(
            positions.map((_, index) => [0.5, 0.25, 0.125][index % 3] ?? 0),
            3,
        ),
    );
    model.setIndex(Array.from({ length: positions.length / 3 }, (_, i) => i));
    return model;
}

test('chips settle outside the fine mulch on open edges and meet across joins', () => {
    const model = createChipModel();
    const patch = (n: boolean, s: boolean, e = false) =>
        createMulchBlockPatchGeometry({
            blockName: 'MulchWood',
            mask: getMulchPatchConnectionMask({ n, s, e, w: false }),
            model,
        });
    const isolated = patch(false, false);
    const position = isolated.getAttribute('position');
    const bounds = isolated.getAttribute('mulchBounds');
    // Only the bed has non-zero bounds. Chips extend past it and their
    // feet reach the ground, clear of the slope underneath.
    let bedReach = 0;
    let footReach = 0;
    for (let i = 0; i < position.count; i++) {
        const x = position.getX(i);
        if (bounds.getX(i) !== 0) bedReach = Math.max(bedReach, x);
        else if (position.getY(i) === 0) footReach = Math.max(footReach, x);
    }
    assert.ok(bedReach > 0 && footReach > bedReach);

    // Where a row turns, one tile has a concave corner and its neighbour
    // an open side. Both the top and the slope must match along their seam.
    function seam(geometry: BufferGeometry, x: number) {
        const points = geometry.getAttribute('position');
        const profile = new Set<string>();
        for (let i = 0; i < points.count; i++) {
            if (points.getX(i) === x) {
                profile.add([points.getY(i), points.getZ(i)].join());
            }
        }
        return profile;
    }
    const corner = patch(true, false, true);
    const end = patch(false, true);
    const profile = seam(corner, 0.5);
    assert.ok(profile.size > 0);
    assert.deepEqual(profile, seam(end, -0.5));
    isolated.dispose();
    corner.dispose();
    end.dispose();
    model.dispose();
});

function countDisposals(geometry: BufferGeometry) {
    const disposals = { count: 0 };
    geometry.addEventListener('dispose', () => {
        disposals.count += 1;
    });
    return disposals;
}

test('a quality change swaps the ground mulch patches and frees the old ones', () => {
    const model = createChipModel();
    const full = createGroundMulchGeometryCache('full');
    const reduced = createGroundMulchGeometryCache('reduced');
    const fullPatch = full.get(
        'MulchWood',
        model,
        fullMulchPatchConnectionMask,
    );
    const reducedPatch = reduced.get(
        'MulchWood',
        model,
        fullMulchPatchConnectionMask,
    );

    // Batches of one detail share each mask's patch.
    assert.equal(
        full.get('MulchWood', model, fullMulchPatchConnectionMask),
        fullPatch,
    );
    // Each cache builds the patches of its own detail. Medium and high draw
    // the patch they drew before. The low tier's pick is made for the wood
    // model, so this test model, of 16 chips, draws every chip on it too.
    for (const [patch, detail] of [
        [fullPatch, 'full'],
        [reducedPatch, 'reduced'],
    ] as const) {
        const expected = createMulchBlockPatchGeometry({
            blockName: 'MulchWood',
            detail,
            mask: fullMulchPatchConnectionMask,
            model,
        });
        assert.deepEqual(
            patch.getAttribute('position').array,
            expected.getAttribute('position').array,
        );
        assert.deepEqual(patch.getIndex()?.array, expected.getIndex()?.array);
        expected.dispose();
    }
    assert.notEqual(reducedPatch, fullPatch);
    assert.equal(fullPatch.getIndex()?.count, 2 * 3 + 16 * 3);

    // Leaving the full detail frees its patches and the snow made from them.
    const fullDisposals = countDisposals(fullPatch);
    const snowDisposals = countDisposals(createSnowOverlayGeometry(fullPatch));
    const reducedDisposals = countDisposals(reducedPatch);
    full.dispose();
    assert.equal(fullDisposals.count, 1);
    assert.equal(snowDisposals.count, 1);
    assert.equal(reducedDisposals.count, 0);

    // The old cache let go of the model: freeing the model frees only the
    // patches of the cache still in use.
    model.dispose();
    assert.equal(fullDisposals.count, 1);
    assert.equal(reducedDisposals.count, 1);
    reduced.dispose();
});
