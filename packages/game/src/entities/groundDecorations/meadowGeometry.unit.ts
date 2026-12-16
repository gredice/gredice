import assert from 'node:assert/strict';
import test from 'node:test';
import { Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { getLocalSandboxBlockData } from '../../localSandboxBlockData';
import { LocalSnowCoverField } from '../../snow/localSnowCover';
import type { GardenStack } from '../../types/Stack';
import { removeLiftedTerrainBlocks } from '../terrainRim/terrainRimDragPlacements';
import { rotateQuarter, sideOffsets } from '../terrainRim/terrainShapes';
import { createTerrainVergeEdgeGeometry } from '../terrainRim/terrainVergeGeometry';
import { resolveTerrainVergePlacements } from '../terrainRim/terrainVergePlacements';
import {
    createMeadowGeometry,
    meadowGrowth,
    meadowLevel,
} from './meadowGeometry';
import {
    type MeadowTile,
    meadowChunks,
    meadowHeight,
    sameMeadowTiles,
} from './meadowTiles';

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
    const verges = resolveTerrainVergePlacements(blocks, stacks);
    return [...meadowChunks(stacks, blocks, null, verges).values()].flat();
}

test('both grass profiles keep buried roots and shorter tips in the same tuft', () => {
    const { geometry } = createMeadowGeometry(tiles(stack(0, 0)), 42);
    const position = geometry.getAttribute('position');
    let first = 0;
    for (const [size, height] of [
        [3, 1.15],
        [5, 1.23],
    ]) {
        for (const blade of [0.109, 0.09, 0.132]) {
            assert.ok(position.getY(first) < 0);
            assert.ok(
                Math.abs(position.getY(first + size - 1) - blade * height) <
                    1e-6,
            );
            first += size;
        }
    }
    assert.equal(first, position.count);
    geometry.dispose();
});

test('grass roots sit on the rendered crest in all four directions, including tapered ends', () => {
    const ray = new Raycaster(undefined, new Vector3(0, -1, 0));
    for (const [turn, side] of sideOffsets.entries()) {
        const [tile] = tiles(
            stack(0, 0),
            stack(side.x, side.z, 'Block_Ground'),
        );
        const [verge] = tile.verges;
        assert.equal(verge.turn, turn);
        const mesh = new Mesh(
            createTerrainVergeEdgeGeometry(verge.variant, {
                start: verge.taperStart,
                end: verge.taperEnd,
            }),
            new MeshBasicMaterial(),
        );
        const { geometry, counts } = createMeadowGeometry([tile], 42);
        const roots = geometry.getAttribute('meadowRoot');
        let hits = 0;
        for (let i = 0; i < counts[64]; i++) {
            const [x, z] = rotateQuarter([roots.getX(i), roots.getZ(i)], -turn);
            if (x <= 0.5) continue;
            ray.ray.origin.set(x, 1, z);
            const [hit] = ray.intersectObject(mesh);
            assert.ok(hit && hit.point.y > 0);
            assert.ok(
                Math.abs(roots.getY(i) - tile.top.height - hit.point.y) < 1e-6,
            );
            hits++;
        }
        assert.equal(hits, 8);
        geometry.dispose();
        mesh.geometry.dispose();
        mesh.material.dispose();
    }
});

test('both bed tiles keep only the outside grass at every detail level across a chunk boundary', () => {
    const bed = stack(7, 0, grass, 'Raised_Bed');
    bed.blocks[1].rotation = 1;
    const banks = tiles(
        bed,
        stack(8, 0),
        stack(7, 1, 'Block_Dry_Ground'),
        stack(8, 1, 'Block_Dry_Ground'),
    );
    assert.equal(banks.length, 2);
    for (const tile of banks) {
        const { geometry, counts } = createMeadowGeometry([tile], 7, true);
        assert.deepEqual([counts[24], counts[48], counts[64]], [3, 6, 8]);
        const roots = geometry.getAttribute('meadowRoot');
        for (let i = 0; i < roots.count; i++) {
            assert.ok(roots.getZ(i) > 0.5 && roots.getZ(i) < 0.57);
            assert.ok(Math.abs(roots.getX(i) - tile.x) < 0.5);
        }
        geometry.dispose();
    }
});

test('lifting a path removes its bank without changing ordinary grass edge flags', () => {
    const path = stack(1, 0, 'Block_Ground');
    const garden = [stack(0, 0), path];
    const before = tiles(...garden);
    const targets = [
        {
            blockId: path.blocks[0].id,
            blockIndex: 0,
            stackPosition: path.position,
            hoverHeight: 0.1,
        },
    ];
    const resting = removeLiftedTerrainBlocks(garden, {
        targets,
        relative: { x: 2, z: 0 },
    });
    const after = [
        ...meadowChunks(
            garden,
            blocks,
            targets,
            resolveTerrainVergePlacements(blocks, resting),
        ).values(),
    ].flat();
    assert.equal(before[0].edges, after[0].edges);
    assert.equal(after[0].verges.length, 0);
    assert.ok(!sameMeadowTiles(before, after));
    assert.ok(
        sameMeadowTiles(after, tiles(stack(0, 0), stack(1, 0, 'Block_Water'))),
    );
    assert.ok(
        sameMeadowTiles(
            after,
            tiles(stack(0, 0), stack(1, 0, grass, 'Block_Ground')),
        ),
    );
});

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
    assert.deepEqual(field[0].footprint, { radius: 0.1 });
});

// Compare against the same seeded field without a prop, including the scale
// of every surviving tuft throughout the fade.
function checkClearance(
    tile: MeadowTile,
    distance: (x: number, z: number) => number,
) {
    const bare = createMeadowGeometry(
        [{ ...tile, edges: 0, footprint: undefined }],
        42,
    );
    const placed = createMeadowGeometry([{ ...tile, edges: 0 }], 42);
    const before = bare.geometry.getAttribute('meadowRoot');
    const after = placed.geometry.getAttribute('meadowRoot');
    let count = 0;
    for (let i = 0; i < bare.counts[64]; i++) {
        const x = before.getX(i),
            z = before.getZ(i);
        const fade = Math.min(1, (distance(x, z) - 0.031) * 7.26);
        if (fade <= 0) continue;
        assert.equal(after.getX(count), x);
        assert.equal(after.getZ(count), z);
        assert.ok(
            Math.abs(
                after.getW(count) - before.getW(i) * (0.52 + 0.48 * fade),
            ) < 1e-6,
        );
        count++;
    }
    assert.equal(placed.counts[64], count);
    bare.geometry.dispose();
    placed.geometry.dispose();
}

test('keeps the original clearance for unlisted props, stems and bushes', () => {
    for (const [name, radius] of Object.entries({
        Tree: 0.1,
        Sunflower: 0.1,
        Bush: 0.32,
        Bucket: 0.18,
    })) {
        const [tile] = tiles(stack(0, 0, grass, name));
        checkClearance(tile, (x, z) => Math.hypot(x, z) - radius);
    }
});

test('clears round props and turns the rack and local offsets with the block', () => {
    const [tuft] = tiles(stack(0, 0, grass, 'AutumnGrassTuft'));
    checkClearance(tuft, (x, z) => Math.hypot(x, z) - 0.14);
    const rack = stack(0, 0, grass, 'SeedDryingRack');
    const initial = tiles(rack);
    assert.ok(
        sameMeadowTiles(initial, tiles(stack(0, 0, grass, 'SeedDryingRack'))),
    );
    assert.ok(
        !sameMeadowTiles(initial, tiles(stack(0, 0, grass, 'StackedFirewood'))),
    );
    for (const turn of [0, 1, 2, 3]) {
        rack.blocks[1].rotation = turn;
        const [tile] = tiles(rack);
        assert.equal(sameMeadowTiles(initial, [tile]), turn === 0);
        checkClearance(tile, (x, z) =>
            Math.hypot(
                Math.max(0, Math.abs(x) - (turn % 2 ? 0.31 : 0.43)),
                Math.max(0, Math.abs(z) - (turn % 2 ? 0.43 : 0.31)),
            ),
        );
        const [cx, cz] = rotateQuarter([0.16, -0.07], turn);
        checkClearance(
            {
                ...tile,
                footprint: { radius: 0.2, offsetX: 0.16, offsetZ: -0.07 },
            },
            (x, z) => Math.hypot(x - cx, z - cz) - 0.2,
        );
    }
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
