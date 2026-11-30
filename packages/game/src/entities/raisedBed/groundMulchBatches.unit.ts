import assert from 'node:assert/strict';
import test from 'node:test';
import { type BufferGeometry, Vector3 } from 'three';
import { createSnowOverlayGeometry } from '../../snow/createSnowOverlayGeometry';
import { createMeshInstanceMatrix } from '../chunkedMeshGeometry';
import {
    chunkGroundMulchTiles,
    createGroundMulchBatchGeometry,
    getGroundMulchChunkBatches,
    getGroundMulchTiles,
    groundMulchSnowLift,
    groupGroundMulchVariants,
} from './groundMulchBatches';
import {
    createMulchPatchGeometry,
    fullMulchPatchConnectionMask,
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
                        const distance =
                            (source.boundingBox?.max.y ?? 0) - point.y;
                        assert.ok(
                            Math.abs(
                                merged
                                    .getAttribute('snowTileDistanceFromTop')
                                    .getX(vertex) - distance,
                            ) < 1e-6,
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
