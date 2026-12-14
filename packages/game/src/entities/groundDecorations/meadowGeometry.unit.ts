import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { getLocalSandboxBlockData } from '../../localSandboxBlockData';
import { LocalSnowCoverField } from '../../snow/localSnowCover';
import type { GardenStack } from '../../types/Stack';
import {
    createMeadowGeometry,
    meadowGrowth,
    meadowLevel,
} from './meadowGeometry';
import { meadowChunks, meadowHeight, sameMeadowTiles } from './meadowTiles';

const blocks = getLocalSandboxBlockData();
const grass = 'Block_Grass';

function stack(x: number, z: number, ...names: string[]): GardenStack {
    return {
        position: { x, y: 0, z },
        blocks: (names.length ? names : [grass]).map((name, index) => ({
            id: [x, z, index].join(':'),
            name,
            rotation: 0,
        })),
    };
}

function tiles(...stacks: GardenStack[]) {
    return [...meadowChunks(stacks, blocks, null).values()].flat();
}

test('joins grass across chunk seams and tapers against exposed edges and drops', () => {
    const stacks = [stack(7, 0), stack(8, 0)];
    const chunks = meadowChunks(stacks, blocks, null);
    assert.equal(chunks.size, 2);
    const [a, b] = tiles(...stacks);
    assert.equal(a.edges, 14);
    assert.equal(b.edges, 11);
    assert.ok(sameMeadowTiles([a, b], tiles(stack(7, 0), stack(8, 0))));
    const changed = tiles(stack(7, 0), stack(8, 0, grass, grass));
    assert.equal(changed[0].edges, 15);
    assert.ok(!sameMeadowTiles([a, b], changed));
});

test('excludes paths, water, mulch and both orientations of a raised bed', () => {
    const rotated = stack(7, 2, grass, 'Raised_Bed');
    rotated.blocks[1].rotation = 1;
    const field = tiles(
        stack(0, 0, grass, 'Block_Water'),
        stack(1, 0, grass, 'Block_Swamp_Water'),
        stack(2, 0, grass, 'MulchCoconut'),
        stack(3, 0, grass, 'Block_Sand'),
        stack(4, 0, grass, 'Raised_Bed'),
        stack(4, 1),
        rotated,
        stack(8, 2),
        stack(9, 2, grass, 'Tree'),
    );
    assert.equal(field.length, 1);
    assert.equal(field[0].x, 9);
    assert.ok(field[0].radius > 0);
});

test('follows the actual local +X/-Z corner tops, rotated ramps and stacks', () => {
    const ramp = stack(0, 0, grass, 'Block_Grass_Angle');
    ramp.blocks[1].rotation = 1;
    const [tile, corner, reverse] = tiles(
        ramp,
        stack(1, 0, 'Block_Grass_Corner'),
        stack(2, 0, 'Block_Grass_Reverse_Corner'),
    );
    assert.equal(meadowHeight(tile, 0, -0.5), 0.8);
    assert.equal(meadowHeight(tile, 0, 0.5), 0.4);
    assert.equal(meadowHeight(corner, 0.5, -0.5), 0.4);
    assert.equal(meadowHeight(corner, 0.5, 0.5), 0);
    assert.equal(meadowHeight(reverse, -0.5, 0.5), 0);
    assert.equal(meadowHeight(reverse, -0.5, -0.5), 0.4);
});

test('detaches only the dragged tile and keeps its roots when the hover height changes', () => {
    const garden = [stack(0, 0), stack(1, 0)];
    const drag = (hoverHeight: number) =>
        meadowChunks(garden, blocks, [
            {
                blockId: '0:0:0',
                blockIndex: 0,
                stackPosition: garden[0].position,
                hoverHeight,
            },
        ]);
    const chunks = drag(0.1);
    assert.equal(chunks.size, 2);
    const lifted = chunks.get('drag:0:0');
    assert.ok(lifted?.[0].lifted);
    assert.ok(sameMeadowTiles(lifted, drag(0.4).get('drag:0:0') ?? []));
});

test('packs 64 stable roots per interior tile with evenly distributed prefixes', () => {
    const [tile] = tiles(
        stack(1, 1),
        stack(0, 1),
        stack(2, 1),
        stack(1, 0),
        stack(1, 2),
    );
    assert.equal(tile.edges, 0);
    const { geometry, counts, bounds } = createMeadowGeometry([tile], 23);
    const roots = geometry.getAttribute('meadowRoot');
    const detail = geometry.getAttribute('meadowDetail');
    assert.equal(roots.array.byteLength + detail.array.byteLength, 64 * 20);
    assert.deepEqual(
        roots.array,
        createMeadowGeometry([tile], 23).geometry.getAttribute('meadowRoot')
            .array,
    );
    assert.notDeepEqual(
        roots.array,
        createMeadowGeometry([tile], 24).geometry.getAttribute('meadowRoot')
            .array,
    );
    const cells = new Set<string>();
    const quadrants = [0, 0, 0, 0];
    for (let i = 0; i < 64; i++) {
        const point = new Vector3().fromBufferAttribute(roots, i);
        assert.ok(bounds.containsPoint(point));
        assert.ok(Math.abs(point.y - 0.4) < 0.00001);
        const x = Math.floor((point.x - 0.5) * 8),
            z = Math.floor((point.z - 0.5) * 8);
        cells.add([x, z].join(':'));
        quadrants[(x >> 2) + 2 * (z >> 2)]++;
        if (i === 23 || i === 47 || i === 63) {
            assert.equal(counts[i + 1], i + 1);
            assert.ok(quadrants.every((n) => n === (i + 1) / 4));
        }
    }
    assert.equal(cells.size, 64);
    assert.equal(geometry.index?.count, 9 + 27);
});

test('caps constrained quality and keeps a stable level around zoom boundaries', () => {
    assert.equal(meadowLevel(200, 0), 0);
    assert.equal(meadowLevel(200, 0.25), 24);
    assert.equal(meadowLevel(20, 1), 0);
    assert.equal(meadowLevel(60, 0.5, 24), 24);
    assert.equal(meadowLevel(60, 0.5, 48), 48);
    assert.equal(meadowLevel(100, 0.5), 48);
    assert.equal(meadowLevel(140, 1), 64);
    assert.equal(meadowLevel(120, 1, 64), 64);
    assert.equal(meadowLevel(120, 1, 48), 48);
});

test('culls buried patches, restores them on thaw and leaves root positions unchanged', () => {
    const field = new LocalSnowCoverField();
    const owner = {};
    const offset = new Vector3();
    const { localSnow, geometry } = createMeadowGeometry(tiles(stack(0, 0)), 1);
    const roots = geometry.getAttribute('meadowRoot');
    const original = roots.array.slice();
    assert.equal(meadowGrowth(0), 1);
    assert.equal(meadowGrowth(1), 0);
    assert.ok(meadowGrowth(0.07) > 0 && meadowGrowth(0.07) < 1);
    assert.ok(localSnow(field, offset));
    field.setAreas(
        owner,
        [{ key: 'test', x: 0, z: 0, halfDepth: 1, halfWidth: 1 }],
        { immediate: true },
    );
    assert.ok(!localSnow(field, offset));
    assert.ok(localSnow(field, new Vector3(12, 0, 0)));
    assert.ok(!localSnow(field, offset));
    field.setAreas(owner, [], { immediate: true });
    assert.ok(localSnow(field, offset));
    assert.deepEqual(roots.array, original);
    assert.equal(geometry.getAttribute('meadowDetail').getW(0), 1);
});
