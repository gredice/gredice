import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BoxGeometry, BufferGeometry, Float32BufferAttribute } from 'three';
import {
    isSmallTerrainEdit,
    smallTerrainEditPlacementLimit,
    smallTerrainEditTriangleLimit,
} from './smallTerrainEdit';
import type { CompiledChunkSource } from './useCompiledChunk';

const indexedGeometry = new BoxGeometry();
const placement = (
    x: number,
    rotation = 0,
): CompiledChunkSource['instances'][number] => ({
    position: [x, 0, 0],
    rotation,
});

function source(
    instances: CompiledChunkSource['instances'],
    geometry: BufferGeometry = indexedGeometry,
): CompiledChunkSource {
    return {
        geometry,
        instances,
        localTransform: { position: [0, 0, 0], rotation: [0, 0, 0] },
        scale: [1, 1, 1],
    };
}

test('initial, unchanged, and reordered placements are not edits', () => {
    const before = [source([placement(1), placement(1), placement(2, 1)])];
    const reordered = [source([placement(2, 1), placement(1), placement(1)])];
    assert.equal(isSmallTerrainEdit(undefined, before), false);
    assert.equal(isSmallTerrainEdit(before, before), false);
    assert.equal(isSmallTerrainEdit(before, reordered), false);
    assert.equal(isSmallTerrainEdit([], []), false);
});

test('rotations, insertions, and removals count placements with multiplicity', () => {
    const initial = [source([placement(1), placement(1), placement(2)])];
    const rotated = [source([placement(1), placement(2), placement(1, 1)])];
    const inserted = [source([...rotated[0].instances, placement(1, 1)])];
    assert.equal(isSmallTerrainEdit(initial, rotated), true);
    assert.equal(isSmallTerrainEdit(rotated, inserted), true);
    assert.equal(isSmallTerrainEdit(inserted, rotated), true);
});

test('total placement edits have an inclusive cap across sources', () => {
    const count = smallTerrainEditPlacementLimit;
    const initial = Array.from({ length: count }, (_, x) => placement(x));
    const rotated = initial.map(({ position: [x] }) => placement(x, 1));
    const first = [source(initial.slice(0, 2)), source(initial.slice(2))];
    const second = [source(rotated.slice(0, 2)), source(rotated.slice(2))];
    const extra = [
        second[0],
        source([...second[1].instances, placement(count)]),
    ];
    assert.equal(isSmallTerrainEdit(first, second), true);
    assert.equal(isSmallTerrainEdit(first, extra), false);
});

test('the total triangle cap bounds both old and new source work', () => {
    const triangleCount = smallTerrainEditTriangleLimit / 64;
    const geometry = new BufferGeometry().setAttribute(
        'position',
        new Float32BufferAttribute(new Float32Array(triangleCount * 9), 3),
    );
    const instances = Array.from({ length: 64 }, (_, x) => placement(x));
    const initial = [source(instances, geometry)];
    const rotated = [
        source([placement(0, 1), ...instances.slice(1)], geometry),
    ];
    const extra = [source([...instances, placement(64)], geometry)];
    assert.equal(isSmallTerrainEdit(initial, rotated), true);
    assert.equal(isSmallTerrainEdit(initial, extra), false);
    assert.equal(isSmallTerrainEdit(extra, initial), false);
});

test('different source layouts, transforms, and scales use the regular path', () => {
    const initial = [source([placement(1)])];
    const changed = source([placement(1, 1)]);
    assert.equal(isSmallTerrainEdit(initial, [changed, changed]), false);
    assert.equal(
        isSmallTerrainEdit(initial, [
            source(changed.instances, new BoxGeometry()),
        ]),
        false,
    );
    assert.equal(
        isSmallTerrainEdit(initial, [
            {
                ...changed,
                localTransform: {
                    ...changed.localTransform,
                    rotation: [0, 1, 0],
                },
            },
        ]),
        false,
    );
    assert.equal(
        isSmallTerrainEdit(initial, [{ ...changed, scale: [1, 2, 1] }]),
        false,
    );
});
