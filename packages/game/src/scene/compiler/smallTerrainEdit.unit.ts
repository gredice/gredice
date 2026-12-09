import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
    BoxGeometry,
    BufferGeometry,
    Float32BufferAttribute,
    Vector3,
} from 'three';
import type { Block } from '../../types/Block';
import type { Stack } from '../../types/Stack';
import {
    isSmallTerrainEdit,
    reserveImmediateTerrainEditCommit,
    smallTerrainEditPlacementLimit,
    smallTerrainEditTriangleLimit,
    synchronousTerrainEditTriangleCount,
} from './smallTerrainEdit';
import type { CompiledChunkSource } from './useCompiledChunk';

const block = (id: number, rotation = 0): Block => ({
    id: String(id),
    name: 'Block_Grass',
    rotation,
});
const stack = (x: number, blocks: Block[]): Stack => ({
    position: new Vector3(x, 0, 0),
    blocks,
});

test('only initial or semantically unchanged scene snapshots return false', () => {
    const first = stack(0, [block(1), block(2)]);
    const second = stack(1, [block(3)]);
    const before = [first, second];
    assert.equal(isSmallTerrainEdit(undefined, before), false);
    assert.equal(isSmallTerrainEdit(before, undefined), false);
    assert.equal(isSmallTerrainEdit(before, before), false);
    assert.equal(isSmallTerrainEdit(before, [second, first]), false);
    assert.equal(
        isSmallTerrainEdit(before, [stack(0, [block(1), block(2)]), second]),
        false,
    );
});

test('blocks in a stack retain order, and rotation and variant are changes', () => {
    const before = [stack(0, [block(1), block(2)])];
    assert.equal(
        isSmallTerrainEdit(before, [stack(0, [block(2), block(1)])]),
        true,
    );
    assert.equal(
        isSmallTerrainEdit(before, [stack(0, [block(1, 1), block(2)])]),
        true,
    );
    assert.equal(
        isSmallTerrainEdit(before, [
            stack(0, [{ ...block(1), variant: 2 }, block(2)]),
        ]),
        true,
    );
});

test('one insertion and removal do not count their displaced upper blocks', () => {
    const original = Array.from({ length: 20 }, (_, id) => block(id));
    const withInserted = [
        ...original.slice(0, 4),
        block(20),
        ...original.slice(4, 12),
        block(21),
        ...original.slice(12),
    ];
    assert.equal(
        isSmallTerrainEdit([stack(0, original)], [stack(0, withInserted)]),
        true,
    );
    assert.equal(
        isSmallTerrainEdit([stack(0, withInserted)], [stack(0, original)]),
        true,
    );
});

test('counts actual changes globally across existing and whole added stacks', () => {
    const limit = smallTerrainEditPlacementLimit;
    const before = [
        stack(0, [block(100)]),
        stack(
            1,
            Array.from({ length: limit - 1 }, (_, id) => block(id)),
        ),
    ];
    const after = [stack(0, [block(100, 1)])];
    assert.equal(isSmallTerrainEdit(before, after), true);
    assert.equal(isSmallTerrainEdit(after, before), true);
    assert.equal(
        isSmallTerrainEdit(before, [...after, stack(2, [block(110)])]),
        false,
    );

    const tall = Array.from({ length: 32 }, (_, id) => block(id));
    const rotated = tall.map((entry, index) =>
        index % 2 === 0 ? { ...entry, rotation: 1 } : entry,
    );
    assert.equal(
        isSmallTerrainEdit([stack(0, tall)], [stack(0, rotated)]),
        false,
    );
});

function source(geometry: BufferGeometry, count: number): CompiledChunkSource {
    return {
        geometry,
        instances: Array.from({ length: count }, (_, x) => ({
            position: [x, 0, 0],
            rotation: 0,
        })),
        localTransform: { position: [0, 0, 0], rotation: [0, 0, 0] },
        scale: undefined,
    };
}

test('the per-packet limit sums indexed and nonindexed source triangles', () => {
    const indexed = new BoxGeometry();
    const direct = new BufferGeometry().setAttribute(
        'position',
        new Float32BufferAttribute(new Float32Array(9), 3),
    );
    const tile = source(indexed, 1);
    const remaining = smallTerrainEditTriangleLimit - 12;
    assert.equal(synchronousTerrainEditTriangleCount([]), undefined);
    assert.equal(
        synchronousTerrainEditTriangleCount([tile, source(direct, remaining)]),
        smallTerrainEditTriangleLimit,
    );
    assert.equal(
        synchronousTerrainEditTriangleCount([
            tile,
            source(direct, remaining + 1),
        ]),
        undefined,
    );
});

test('only eight terrain packets get the immediate commit for one edit', () => {
    const root = {};
    const edit = [stack(0, [block(1)])];
    for (let packet = 0; packet < 8; packet++)
        assert.equal(reserveImmediateTerrainEditCommit(root, edit, 24), true);
    assert.equal(reserveImmediateTerrainEditCommit(root, edit, 24), false);

    // Both scene roots and actual edit tokens have independent budgets.
    assert.equal(reserveImmediateTerrainEditCommit({}, edit, 24), true);
    assert.equal(reserveImmediateTerrainEditCommit(root, [...edit], 24), true);
    assert.equal(reserveImmediateTerrainEditCommit(root, edit, 24), false);
});

test('the immediate triangle budget allows smaller packets after one is deferred', () => {
    const root = {};
    const edit = [stack(0, [block(1)])];
    assert.equal(reserveImmediateTerrainEditCommit(root, edit, 4096), true);
    assert.equal(reserveImmediateTerrainEditCommit(root, edit, 2048), true);
    assert.equal(reserveImmediateTerrainEditCommit(root, edit, 2049), false);
    assert.equal(reserveImmediateTerrainEditCommit(root, edit, 2048), true);
    assert.equal(reserveImmediateTerrainEditCommit(root, edit, 1), false);
});
