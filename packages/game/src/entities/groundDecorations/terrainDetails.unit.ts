import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { getLocalSandboxBlockData } from '../../localSandboxBlockData';
import type { Stack } from '../../types/Stack';
import { getRaisedBedFootprintSegments } from '../../utils/raisedBedBlocks';
import { mulchPatchTopY } from '../raisedBed/mulchPatchGeometry';
import { getRaisedBedFieldWorldPosition } from '../raisedBed/raisedBedFieldVisualLayout';
import { terrainTopY } from '../terrainRim/terrainShapes';
import { detailShapes } from './terrainDetailShapes';
import { sameDetailTiles, terrainDetailChunks } from './terrainDetailTiles';
import { createMarkGeometry } from './terrainMarks';

const blocks = getLocalSandboxBlockData();
const all = { meadow: true, swamp: true, sand: true, soil: true, stone: true };
function stack(x: number, z: number, ...names: string[]): Stack {
    return {
        position: new Vector3(x, 0, z),
        blocks: names.map((name, i) => ({
            name,
            id: `${x}:${z}:${i}`,
            rotation: 0,
        })),
    };
}
function tiles(stacks: Stack[], settings = all) {
    return [
        ...terrainDetailChunks(
            stacks,
            blocks,
            settings,
            [],
            new Set(),
        ).values(),
    ].flat();
}

test('sand controls snow, stone controls slabs and stairs, ice and sled tracks stay clear', () => {
    const columns = [
        'Block_Swamp_Ground',
        'Block_Swamp_Water',
        'Block_Water',
        'Block_Sand',
        'Block_Ground',
        'Block_Dry_Ground',
        'Block_Stone',
        'Block_Gravel',
        'Block_Stone_Stairs',
        'Block_Polished_Stone',
        'Block_Snow',
        'Block_Snow_Falling',
        'WinterSledTrack',
        'Block_Polished_Stone_Stairs',
        'Block_Ice',
        'Block_Grass',
    ].map((name, x) => stack(x, 0, name));
    const baseline = tiles(columns);
    assert.deepEqual(
        baseline.map((t) => t.surface),
        [
            'swampDirt',
            'swampWater',
            'sand',
            'dirt',
            'dryDirt',
            'stone',
            'gravel',
            'polishedStone',
            'snow',
        ],
    );
    assert.equal(baseline.find((t) => t.surface === 'snow')?.feature, 'sand');
    assert.equal(
        baseline.find((t) => t.surface === 'polishedStone')?.feature,
        'stone',
    );
    for (const key of ['swamp', 'sand', 'soil', 'stone', 'meadow'] as const) {
        assert.deepEqual(
            tiles(columns, { ...all, [key]: false }),
            baseline.filter((t) => t.feature !== key),
        );
    }
});

test('excludes props, ground below both bed halves, covered earth, local snow and lifted blocks', () => {
    const stacks = [
        stack(0, 0, 'Block_Stone', 'Bush'),
        stack(1, 0, 'Block_Sand', 'Raised_Bed'),
        stack(1, 1, 'Block_Sand'),
        stack(2, 0, 'Block_Ground', 'MulchCoconut'),
        stack(3, 0, 'Block_Ground', 'Block_Water'),
        stack(4, 0, 'Block_Gravel'),
        stack(5, 0, 'Block_Dry_Ground'),
    ];
    const chunks = terrainDetailChunks(
        stacks,
        blocks,
        all,
        [{ x: 4, z: 0, halfDepth: 0.5, halfWidth: 0.5 }],
        new Set(['5:0:0', '1:0:1']),
    );
    assert.equal(chunks.size, 0);
    assert.deepEqual(
        tiles(stacks)
            .map((t) => t.surface)
            .sort(),
        ['dryDirt', 'gravel', 'raisedBedSoil', 'raisedBedSoil'],
    );
    assert.equal(
        terrainDetailChunks([stacks[6]], blocks, all, [], new Set(['5:0:0']))
            .size,
        0,
    );
});

test('both soil halves meet inside the frame and below mulch, clear of field centres across chunk seams', () => {
    for (const rotation of [0, 1, 2, 3]) {
        const bed = stack(7, 7, 'Block_Ground', 'Block_Sand', 'Raised_Bed');
        bed.blocks[2].rotation = rotation;
        const vertical = rotation % 2 === 1;
        const other = stack(vertical ? 8 : 7, vertical ? 7 : 8, 'Block_Sand');
        assert.deepEqual(tiles([other, bed], { ...all, soil: false }), []);
        const halves = tiles([bed, other]);
        assert.equal(halves.length, 2);
        const geometry = createMarkGeometry(halves);
        assert.ok(geometry);
        const points = geometry.getAttribute('position');
        const seam = new Set<number>();
        const segments = getRaisedBedFootprintSegments(rotation);
        for (const [i, tile] of halves.entries()) {
            assert.equal(tile.surface, 'raisedBedSoil');
            const segment = segments[i];
            const soil = terrainTopY(tile.top, 0, 0);
            assert.equal(soil, 1.05);
            for (let j = i * 4; j < i * 4 + 4; j++) {
                assert.ok(Math.abs(points.getY(j) - soil - 0.002) < 1e-5);
                const along = vertical ? points.getX(j) : points.getZ(j);
                const across = vertical ? points.getZ(j) : points.getX(j);
                assert.ok(Math.abs(Math.abs(across - 7) - 0.38) < 1e-5);
                if (along === 7.5) seam.add(across);
                else assert.ok(Math.abs(Math.abs(along - 7.5) - 0.83) < 1e-5);
            }
            const clods = detailShapes(tile, 99991, 1);
            assert.equal(clods.length, 2);
            assert.deepEqual(detailShapes(tile, 99991, 0.5), clods.slice(0, 1));
            const samples = Array.from({ length: 64 }, (_, seed) =>
                detailShapes(tile, seed, 1),
            ).flat();
            for (const part of samples) {
                const across = vertical ? part.z : part.x;
                const along = vertical ? part.x : part.z;
                assert.ok(Math.abs(across - 7) + part.width < 0.38);
                assert.ok(Math.abs(along - 7.5) + part.width < 0.83);
                assert.ok(part.y - part.height < soil);
                assert.ok(part.y + part.height < soil + mulchPatchTopY);
            }
            for (let positionIndex = 0; positionIndex < 9; positionIndex++) {
                const [x, y, z] = getRaisedBedFieldWorldPosition({
                    blockIndex: segment.blockIndex,
                    blockPosition: [
                        7 + segment.offset.x,
                        1.8,
                        7 + segment.offset.z,
                    ],
                    orientation: vertical ? 'vertical' : 'horizontal',
                    positionIndex,
                    y: -0.75,
                });
                assert.equal(y, soil);
                for (const part of samples) {
                    assert.ok(Math.hypot(part.x - x, part.z - z) > part.width);
                }
            }
        }
        assert.equal(seam.size, 2);
        geometry.dispose();
    }
});

test('stone moss picks the same sparse seams at each density and skips polished slabs', () => {
    const [stone, polished] = tiles([
        stack(0, 0, 'Block_Stone'),
        stack(1, 0, 'Block_Polished_Stone'),
    ]);
    let covered = 0;
    for (let x = 0; x < 512; x++) {
        const tile = { ...stone, x };
        const full = detailShapes(tile, 99991, 1);
        const reduced = detailShapes(tile, 99991, 0.5);
        if (full.length) covered++;
        assert.deepEqual(reduced, full.slice(0, 3));
        assert.deepEqual(detailShapes({ ...polished, x }, 99991, 1), []);
    }
    assert.ok(covered > 512 * 0.25 && covered < 512 * 0.37);
});

test('swamp leaves open mud and water while retaining cattails, pad pairs and occasional blooms', () => {
    const [mud, water] = tiles([
        stack(0, 0, 'Block_Swamp_Ground'),
        stack(1, 0, 'Block_Swamp_Water'),
    ]);
    const sample = Array.from({ length: 256 }, (_, i) => i);
    const land = sample.flatMap((x) => detailShapes({ ...mud, x }, 99991, 1));
    const pond = sample.map((x) => detailShapes({ ...water, x }, 99991, 1));
    assert.ok(land.length / sample.length < 20);
    assert.ok(land.some((part) => part.height > 0.18 && !part.tilt));
    const rafts = pond.filter((parts) => parts.length > 0);
    assert.ok(
        rafts.length > 0.25 * sample.length &&
            rafts.length < 0.45 * sample.length,
    );
    assert.ok(rafts.some((parts) => parts.length === 2));
    assert.ok(rafts.some((parts) => parts.length > 2));
});

test('a waterline crosses chunk boundaries, respects elevation and survives unrelated switches', () => {
    const sand = stack(7, 0, 'Block_Sand');
    const water = stack(8, 0, 'Block_Swamp_Water');
    const coast = tiles([sand, water]);
    assert.equal(coast[0].shore, 1);
    assert.deepEqual(
        tiles([sand, water], { ...all, swamp: false }),
        coast.slice(0, 1),
    );
    assert.equal(
        tiles([sand, stack(8, 0, 'Block_Ground', 'Block_Water')])[0].shore,
        0,
    );
    const [pond] = tiles([stack(0, 0, 'Block_Ground', 'Block_Swamp_Water')]);
    assert.ok(Math.abs(terrainTopY(pond.top, 0, 0) - 0.74) < 1e-5);
    assert.ok(sameDetailTiles(coast, tiles([sand, water])));
    assert.ok(
        !sameDetailTiles(
            coast,
            tiles([sand, stack(8, 0, 'Block_Ground', 'Block_Swamp_Water')]),
        ),
    );
});

test('marks use two conforming triangles per tile even on rotated corners and stacked ramps', () => {
    const stacks = [
        stack(0, 0, 'Block_Ground', 'Block_Sand_Angle'),
        stack(1, 0, 'Block_Dry_Ground_Reverse_Corner'),
        stack(2, 0, 'Block_Ground_Corner'),
        stack(3, 0, 'Block_Snow_Reverse_Corner'),
        stack(4, 0, 'Block_Snow_Corner'),
        stack(5, 0, 'Block_Polished_Stone_Angle'),
    ];
    for (const rotation of [0, 1, 2, 3]) {
        for (const s of stacks) for (const b of s.blocks) b.rotation = rotation;
        const batch = tiles(stacks);
        const geo = createMarkGeometry(batch);
        assert.ok(geo);
        assert.equal(geo.index?.count, stacks.length * 6);
        for (const tile of batch.slice(3))
            assert.deepEqual(detailShapes(tile, 99991, 1), []);
        const position = geo.getAttribute('position');
        for (const [i, tile] of batch.entries()) {
            for (let v = i * 4; v < i * 4 + 4; v++) {
                const y = terrainTopY(
                    tile.top,
                    position.getX(v) - tile.x,
                    position.getZ(v) - tile.z,
                );
                assert.ok(Math.abs(position.getY(v) - y - 0.002) < 1e-5);
                assert.ok(geo.getAttribute('normal').getY(v) > 0);
            }
        }
        geo.dispose();
    }
    assert.equal(
        createMarkGeometry(tiles([stack(0, 0, 'Block_Gravel')])),
        null,
    );
});

test('soil meets at the same world positions and UVs across independently built and rotated chunks', () => {
    const shared = new Map<string, number[]>();
    for (const x of [-1, 0]) {
        for (const z of [-1, 0]) {
            const column = stack(
                x,
                z,
                x === z ? 'Block_Dry_Ground' : 'Block_Ground',
            );
            column.blocks[0].rotation = (x + 1) * 2 + z + 1;
            const geo = createMarkGeometry(tiles([column]));
            assert.ok(geo);
            const positions = geo.getAttribute('position');
            const uv = geo.getAttribute('uv');
            for (let i = 0; i < 4; i++) {
                const key = `${positions.getX(i)}:${positions.getZ(i)}`;
                const sample = [uv.getX(i), uv.getY(i)];
                if (shared.has(key)) assert.deepEqual(sample, shared.get(key));
                shared.set(key, sample);
            }
            geo.dispose();
        }
    }
    // Four quads share the middle vertex and all four interior edges.
    assert.equal(shared.size, 9);
    assert.equal(new Set([...shared.values()].map(String)).size, 9);
});

test('soil leaves open stretches and keeps tall tufts off internal seams', () => {
    const field = tiles(
        Array.from({ length: 64 }, (_, i) =>
            stack(
                i % 8,
                Math.floor(i / 8),
                i % 2 ? 'Block_Dry_Ground' : 'Block_Ground',
            ),
        ),
    );
    const interior = field.filter((tile) => tile.edges === 0);
    assert.equal(interior.length, 36);
    const clumps = interior.map((tile) => detailShapes(tile, 99991, 1));
    assert.ok(clumps.some((parts) => parts.length === 0));
    assert.ok(clumps.some((parts) => parts.length > 0));
    assert.ok(clumps.flat().every((part) => part.tilt === 0));
});

test('layout is stable across reorders, medium scales down and instances remain bounded', () => {
    const stacks = Array.from({ length: 64 }, (_, i) =>
        stack(
            i % 8,
            Math.floor(i / 8),
            [
                'Block_Swamp_Ground',
                'Block_Swamp_Water',
                'Block_Ground',
                'Block_Stone',
                'Block_Sand',
                'Block_Gravel',
            ][i % 6],
        ),
    );
    const garden = tiles(stacks);
    const reverse = tiles([...stacks].reverse()).reverse();
    let high = 0,
        medium = 0;
    for (const [i, t] of garden.entries()) {
        const parts = detailShapes(t, 99991, 1);
        assert.deepEqual(parts, detailShapes(reverse[i], 99991, 1));
        assert.ok(parts.length <= 32);
        for (const p of parts) {
            assert.ok(Math.abs(p.x - t.x) < 0.5 && Math.abs(p.z - t.z) < 0.5);
            assert.ok(p.y >= 0.3 && p.y < 1);
        }
        high += parts.length;
        medium += detailShapes(t, 99991, 0.5).length;
    }
    assert.ok(medium > 0 && medium < high);
});
