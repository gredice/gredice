import assert from 'node:assert/strict';
import test from 'node:test';
import { InstancedBufferAttribute, OrthographicCamera, Vector3 } from 'three';
import { getLocalSandboxBlockData } from '../../localSandboxBlockData';
import { LocalSnowCoverField } from '../../snow/localSnowCover';
import { getCameraFrame } from '../../spatial/cameraFrame';
import { createMeadowGeometry } from './meadowGeometry';
import { meadowChunks } from './meadowTiles';
import {
    batchTerrainChunks,
    createVisibleInstances,
    terrainTileBounds,
} from './terrainBatch';

function grass(x: number, z = 0) {
    return {
        position: { x, y: 0, z },
        blocks: [{ id: `${x}:${z}`, name: 'Block_Grass', rotation: 0 }],
    };
}
const blocks = getLocalSandboxBlockData();

function view() {
    const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
    return (x: number) => {
        camera.position.set(x, 0, 10);
        return getCameraFrame(camera);
    };
}

test('batches across both axes without combining drag patches or unbounded fields', () => {
    const center = [grass(-1, -1), grass(-1, 0), grass(0, -1), grass(0, 0)];
    const small = meadowChunks(center, blocks, null);
    assert.equal(small.size, 4);
    assert.deepEqual(
        [...batchTerrainChunks(small).values()],
        [[...small.values()].flat()],
    );
    assert.ok([...small.values()].every((group) => group.length === 1));
    const stacks = Array.from({ length: 17 * 16 }, (_, i) =>
        grass((i % 17) - 8, Math.floor(i / 17) - 8),
    );
    const original = meadowChunks(stacks, blocks, [
        {
            blockId: '0:0',
            blockIndex: 0,
            stackPosition: grass(0).position,
            hoverHeight: 0.1,
        },
    ]);
    const batched = batchTerrainChunks(original);
    assert.equal(batched.get('drag:0:0'), original.get('drag:0:0'));
    const tiles = [...batched.values()].flat();
    assert.equal(tiles.length, stacks.length);
    assert.equal(new Set(tiles).size, stacks.length);
    for (const patch of batched.values()) {
        assert.ok(patch.length <= 96);
        if (patch.some((tile) => tile.x === 8))
            assert.ok(patch.every((tile) => tile.x === 8));
    }
});

test('tile culling preserves every visible root and variation across LOD, pan, thaw and camera replacement', () => {
    const all = [
        ...meadowChunks([grass(-3), grass(0), grass(3)], blocks, null).values(),
    ].flat();
    const patch = createMeadowGeometry(all, 78, true);
    const move = view();
    const roots = patch.geometry.getAttribute('meadowRoot');
    const detail = patch.geometry.getAttribute('meadowDetail');
    assert.ok(
        roots instanceof InstancedBufferAttribute &&
            detail instanceof InstancedBufferAttribute,
    );
    for (const x of [0, 3, -3]) {
        const tiles = all.filter((t) => t.x === x);
        const expected = createMeadowGeometry(tiles, 78);
        const frame = move(x);
        for (const level of [64, 24, 48, 64] as const) {
            const count = patch.visibleCount(frame, level);
            assert.equal(count, expected.counts[level]);
            for (const name of ['meadowRoot', 'meadowDetail']) {
                assert.deepEqual(
                    patch.geometry.getAttribute(name).array.slice(0, 4 * count),
                    expected.geometry
                        .getAttribute(name)
                        .array.slice(0, 4 * count),
                );
            }
        }
        const uploadedVersion: number = roots.version;
        const checks = frame.metrics.frustumTests;
        patch.visibleCount(frame, 64);
        assert.equal(frame.metrics.frustumTests, checks);
        patch.visibleCount(move(x + 0.01), 64);
        assert.equal(roots.version, uploadedVersion);
    }
    assert.equal(patch.visibleCount(move(10), 64), 0);
    const snow = new LocalSnowCoverField();
    const owner = {};
    snow.setAreas(
        owner,
        [{ key: 'covered', x: 3, z: 0, halfDepth: 1, halfWidth: 1 }],
        { immediate: true },
    );
    assert.ok(patch.localSnow(snow, new Vector3()));
    assert.ok(patch.visibleCount(view()(3), 64) > 0);
    assert.equal(detail.getW(0), 0);
    // Both new cameras have the same version but look at different patches.
    const replacement = view()(0);
    assert.ok(patch.visibleCount(replacement, 64) > 0);
    assert.ok(Math.abs(roots.getX(0)) < 0.5);
    const right = view()(3);
    patch.visibleCount(right, 64);
    snow.setAreas(owner, [], { immediate: true });
    assert.ok(patch.localSnow(snow, new Vector3()));
    patch.visibleCount(right, 64);
    assert.equal(detail.getW(0), 1);
});

test('repacking keeps solid matrices and colors paired through equal-size swaps and edge intersections', () => {
    const bounds = [0, 5].map((x) =>
        terrainTileBounds(
            { x, z: 0, top: { base: 0, height: 0.4 } },
            0.85,
            0.7,
        ),
    );
    const matrix = new InstancedBufferAttribute(
        Float32Array.from({ length: 64 }, (_, i) => i),
        16,
    );
    const color = new InstancedBufferAttribute(
        Float32Array.from({ length: 12 }, (_, i) => i),
        3,
    );
    const visible = createVisibleInstances(
        bounds,
        new Uint16Array([0, 0, 1, 1]),
        [matrix, color],
    );
    const move = view();
    assert.equal(visible(move(1.84), 4), 2);
    assert.equal(visible(move(1.86), 4), 0);
    assert.equal(visible(move(5), 4), 2);
    assert.equal(matrix.array[0], 32);
    assert.equal(matrix.array[31], 63);
    assert.deepEqual([...color.array.slice(0, 6)], [6, 7, 8, 9, 10, 11]);
    assert.deepEqual(matrix.updateRanges, [{ start: 0, count: 32 }]);
    assert.deepEqual(color.updateRanges, [{ start: 0, count: 6 }]);
    assert.equal(visible(move(0), 4), 2);
    assert.equal(matrix.array[0], 0);
    assert.deepEqual([...color.array.slice(0, 6)], [0, 1, 2, 3, 4, 5]);
});
