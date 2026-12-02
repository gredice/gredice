import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import type { EntityBlockInstance } from '../../entities/EntityInstancesBlock';
import {
    partitionModelLodChunks,
    reconcileModelLodChunks,
} from './instanceLodPartition';
import type { ModelLodLevel } from './modelLod';

function placement(id: string, x: number): EntityBlockInstance {
    const block = { id, name: 'Tree', rotation: 0 };
    return {
        block,
        blockIndex: 0,
        id,
        pickupOutlineVisible: false,
        position: [x, 0, 0],
        rotation: 0,
        stackHeight: 0,
        stack: { position: new Vector3(x, 0, 0), blocks: [block] },
    };
}

test('split chunks keep their key and order while whole chunks stay shared across a transition group', () => {
    const first = placement('first', 1);
    const second = placement('second', 2);
    const third = placement('third', 3);
    const fourth = placement('fourth', 8);
    const removed = placement('removed', 9);
    const mixed = { key: '0:0', version: 3, instances: [first, second, third] };
    const whole = { key: '1:0', version: 2, instances: [fourth] };
    const previous = new Map<EntityBlockInstance, ModelLodLevel>([
        [second, 2],
        [removed, 1],
    ]);
    const seen: ModelLodLevel[] = [];
    const result = partitionModelLodChunks(
        [mixed, whole],
        previous,
        (_instance, from) => {
            seen.push(from);
            return 1;
        },
    );

    assert.equal(result.changed, true);
    assert.deepEqual(seen, [0, 2, 0, 0]);
    assert.deepEqual(
        [...result.levels],
        [first, second, third, fourth].map((instance) => [instance, 1]),
    );
    assert.deepEqual(
        result.groups.map(({ from, to }) => [from, to]),
        [
            [0, 1],
            [2, 1],
        ],
    );
    const [closer, farther] = result.groups;
    assert.equal(closer.chunks.length, 2);
    assert.equal(closer.chunks[1], whole);
    assert.deepEqual(closer.chunks[0], { ...mixed, instances: [first, third] });
    assert.equal(closer.chunks[0].instances[1], third);
    assert.deepEqual(farther.chunks, [{ ...mixed, instances: [second] }]);
    assert.deepEqual(mixed.instances, [first, second, third]);
});

test('settled levels preserve every homogeneous chunk and empty chunks contribute no draws', () => {
    const first = placement('first', 1);
    const second = placement('second', 8);
    const near = { key: '0:0', instances: [first] };
    const far = { key: '1:0', instances: [second] };
    const previous = new Map<EntityBlockInstance, ModelLodLevel>([[second, 2]]);
    const result = partitionModelLodChunks(
        [near, far, { key: '2:0', instances: [] }],
        previous,
        (_, from) => from,
    );
    assert.equal(result.changed, false);
    assert.deepEqual(
        [...result.levels],
        [
            [first, 0],
            [second, 2],
        ],
    );
    assert.equal(result.groups.length, 2);
    assert.equal(result.groups[0].chunks[0], near);
    assert.equal(result.groups[1].chunks[0], far);
});

test('two copies sharing one old level can land at different target levels inside one chunk', () => {
    const near = placement('near', 0);
    const far = placement('far', 7);
    const chunk = { key: '0:0', instances: [far, near] };
    const previous = new Map<EntityBlockInstance, ModelLodLevel>([
        [near, 1],
        [far, 1],
    ]);
    const { levels, groups } = partitionModelLodChunks(
        [chunk],
        previous,
        (instance) => (instance.position[0] > 4 ? 2 : 0),
    );
    assert.deepEqual(
        [...levels],
        [
            [far, 2],
            [near, 0],
        ],
    );
    assert.deepEqual(groups, [
        { from: 1, to: 2, chunks: [{ key: '0:0', instances: [far] }] },
        { from: 1, to: 0, chunks: [{ key: '0:0', instances: [near] }] },
    ]);
});

test('immutable placement edits preserve both directions and the shared progress of a running fade', () => {
    const far = placement('far', 1);
    const near = placement('near', 2);
    const removed = placement('removed', 3);
    const previous = new Map<EntityBlockInstance, ModelLodLevel>([[near, 2]]);
    const partition = partitionModelLodChunks(
        [{ key: '0:0', instances: [far, near, removed] }],
        previous,
        (instance) => (instance === near ? 0 : 2),
    );
    const progress = { value: 0.4 };
    // Rebuilding the garden can recreate the block objects and their instance wrappers.
    const revisedNear = placement('near', 2);
    const revisedFar = placement('far', 1);
    const added = placement('added', 4);
    const edited = reconcileModelLodChunks(
        [{ key: '0:0', instances: [added, revisedNear, revisedFar] }],
        { partition, progress },
    );
    assert.equal(edited.progress, progress);
    assert.deepEqual(
        edited.partition.groups.map((g) => [
            g.from,
            g.to,
            g.chunks[0].instances.map((instance) => instance.id),
        ]),
        [
            [0, 0, ['added']],
            [2, 0, ['near']],
            [0, 2, ['far']],
        ],
    );
    assert.deepEqual(
        [...edited.partition.levels.keys()],
        [added, revisedNear, revisedFar],
    );

    // The removed placement is new when added back. No surviving draw needs a
    // transition once both fading placements leave the chunk.
    progress.value = 0.65;
    const readded = reconcileModelLodChunks(
        [{ key: '0:0', instances: [added, removed] }],
        edited,
    );
    assert.equal(readded.progress, undefined);
    assert.deepEqual(readded.partition.groups, [
        {
            from: 0,
            to: 0,
            chunks: [{ key: '0:0', instances: [added, removed] }],
        },
    ]);

    // An immediate reduced-motion switch leaves the previous pair in the
    // partition but uses only its target geometry across subsequent edits.
    const settled = reconcileModelLodChunks(
        [{ key: '0:0', instances: [revisedFar] }],
        { partition },
    );
    assert.equal(settled.progress, undefined);
    assert.deepEqual(settled.partition.groups, [
        { from: 2, to: 2, chunks: [{ key: '0:0', instances: [revisedFar] }] },
    ]);
});
