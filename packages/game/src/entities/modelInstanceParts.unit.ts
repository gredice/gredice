import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import {
    collectPartLodSamples,
    partitionModelLodChunks,
    reconcileModelLodChunks,
} from '../scene/modelLod/instanceLodPartition';
import { type ModelLodLevel, selectModelLod } from '../scene/modelLod/modelLod';
import {
    chunkMeshInstances,
    createMeshInstanceMatrix,
    type MeshInstanceLocalTransform,
} from './chunkedMeshGeometry';
import type { EntityBlockInstance } from './EntityInstancesBlock';
import {
    expandModelInstances,
    modelInstancePart,
    writeModelInstanceMatrices,
} from './modelInstanceParts';
import {
    addressPlacementAnimationChunks,
    createPlacementAnimationChunkCache,
    localizePlacementDropAnimationChunks,
} from './placementAnimationChunks';
import { tulipBouquetStems } from './tulipBouquet';

const parts = tulipBouquetStems.map(modelInstancePart);
const identity: MeshInstanceLocalTransform = {
    position: [0, 0, 0],
    rotation: [0, 0, 0],
};

function flower(x: number, rotation: number): EntityBlockInstance {
    const id = `flower-${x}`;
    const block = { id, rotation, name: 'Tulip' };
    return {
        block,
        blockIndex: 0,
        id,
        rotation,
        position: [x, 0.9, -2.25],
        stackHeight: 0.9,
        pickupOutlineVisible: true,
        stack: { position: new Vector3(x, 0, -2.25), blocks: [block] },
    };
}

test('live bouquet draws reproduce the individual stem matrices, including rotated and lifted flowers', () => {
    const flowers = [0, 1, 2, 3].map((turn) => flower(turn - 1, turn));
    const instances = expandModelInstances(flowers, parts);
    assert.equal(
        new Set(instances.map((i) => i.id)).size,
        flowers.length * parts.length,
    );
    writeModelInstanceMatrices(instances, identity, undefined, (matrix, i) => {
        const original = flowers[Math.floor(i / parts.length)];
        const stem = tulipBouquetStems[i % parts.length];
        const expected = createMeshInstanceMatrix(original, stem, stem.scale);
        assert.deepEqual(matrix.elements, expected.elements);
        assert.equal(instances[i].block, original.block);
        assert.equal(instances[i].pickupOutlineVisible, true);
    });
});

test('each stem preserves its projected tier and hysteresis when a chunk splits and rejoins', () => {
    const flowers = [flower(0, 0), flower(2, 1), flower(10, 2)];
    const instances = expandModelInstances(flowers, parts);
    const chunks = chunkMeshInstances(instances);
    let current = new Map<EntityBlockInstance, ModelLodLevel>();
    assert.equal(
        collectPartLodSamples(chunkMeshInstances(flowers), current),
        undefined,
    );
    assert.equal(collectPartLodSamples(chunks, current)?.length, parts.length);
    let split = false;
    for (const pixels of [174, 145, 67, 86, 125, 208, 240]) {
        const samples = collectPartLodSamples(chunks, current);
        const partition = partitionModelLodChunks(
            chunks,
            current,
            (instance, from) =>
                selectModelLod(
                    pixels * (instance.part?.maxScale ?? 1),
                    1,
                    from,
                ),
        );
        assert.equal(
            partition.changed,
            samples?.some(
                ({ scale, level }) =>
                    selectModelLod(pixels * scale, 1, level) !== level,
            ),
        );
        split ||= partition.groups.length > 1;
        const replay = reconcileModelLodChunks(
            chunkMeshInstances(expandModelInstances(flowers, parts)),
            { partition },
        );
        assert.deepEqual(
            [...replay.partition.levels.values()],
            [...partition.levels.values()],
        );
        current = partition.levels;
    }
    assert.ok(split);
    assert.deepEqual(new Set(current.values()), new Set([0]));
    current.set(instances[0], 1);
    assert.equal(
        collectPartLodSamples(chunks, current)?.length,
        parts.length + 1,
    );
});

test('dropping a bouquet takes every stem out of the stable batch only for that block', () => {
    const [moving, stationary] = [flower(-1, 1), flower(-2, 3)];
    const items = expandModelInstances([moving, stationary], parts);
    const addressed = addressPlacementAnimationChunks(items);
    const result = localizePlacementDropAnimationChunks(
        addressed,
        new Map([[moving.block.id, 5]]),
        createPlacementAnimationChunkCache<EntityBlockInstance>(),
    );
    assert.deepEqual(
        result.animatedInstances.map(({ instance }) => instance.part),
        parts,
    );
    assert.deepEqual(
        result.chunks.flatMap((c) => c.instances.map((i) => i.block)),
        parts.map(() => stationary.block),
    );
});
