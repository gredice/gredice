import type { FarmCrops } from '@gredice/storage';
import { resolveFarmLayout } from '@gredice/storage/farmLayout';
import { expect, test } from '@playwright/experimental-ct-react';
import {
    farmPlants,
    farmPlot,
    farmSceneCell,
    layoutFromGame,
    placePiece,
} from './farmGardenModel';

function gameSnapshot(layout: Parameters<typeof farmPlot>[0]) {
    return farmPlot(layout).stacks.map(({ x, y, blocks }) => ({
        position: { x, y: 0, z: y },
        blocks,
    }));
}

test('a drag cannot move the fixed plot under a bed or create a new base', () => {
    const scene = resolveFarmLayout([{ physicalId: '1', status: 'active' }]);
    if (!scene) throw Error('Missing fixture');
    const stacks = gameSnapshot(scene.layout);
    const [first, second] = stacks;
    second.blocks.unshift(...first.blocks.splice(0));
    expect(layoutFromGame(scene.layout, stacks)).toBeNull();
    second.blocks.shift();
    stacks.push({
        position: { x: 100, y: 0, z: 0 },
        blocks: [{ id: 'tile', name: 'Block_Grass', rotation: 0 }],
    });
    expect(layoutFromGame(scene.layout, stacks)).toBeNull();
});

test('the game snapshot moves the same numbered bed, including after a turn', () => {
    const scene = resolveFarmLayout([{ physicalId: '3', status: 'active' }]);
    if (!scene) throw Error('Missing fixture');
    const { layout } = scene;
    const stacks = gameSnapshot(layout);
    const from = stacks.find((s) => s.blocks[1]?.id === 'bed-2');
    const to = stacks.find((s) => s.position.x === -1 && s.position.z === 2);
    const block = from?.blocks.pop();
    if (!block || !to) throw Error('Missing bed');
    expect(layoutFromGame(layout, stacks)).toBeNull();
    to.blocks.push({ ...block, rotation: 1 });
    const moved = layoutFromGame(layout, stacks);
    if (!moved) throw Error('Expected to move');
    expect(moved.beds[1]).toEqual({
        physicalId: '2',
        rotation: 1,
        x: 0,
        y: -2,
    });
    expect(gameSnapshot(moved)).toEqual(stacks);
    to.blocks.push(block);
    expect(layoutFromGame(layout, stacks)).toBeNull();
});

test('native sandbox placements retain variants, sign text, terrain layers and full footprints', () => {
    const scene = resolveFarmLayout([{ physicalId: '3', status: 'active' }]);
    if (!scene) throw Error('Missing fixture');
    const { layout } = scene;
    const stacks = gameSnapshot(layout);
    const at = (x: number, z: number) =>
        stacks.find((s) => s.position.x === x && s.position.z === z)?.blocks;
    at(0, 3)?.push({
        id: 'stable',
        name: 'HorseStable',
        rotation: 1,
        variant: 1,
    });
    at(0, 1)?.push(
        { id: 'tile', name: 'Block_Gravel', rotation: 0 },
        { id: 'sign', name: 'WoodenSign', rotation: 1, message: 'Moj vrt' },
    );
    const next = layoutFromGame(layout, stacks);
    if (!next) throw Error('Expected legal native placements');
    expect(gameSnapshot(next)).toEqual(stacks);
    at(1, 4)?.push({ id: 'other', name: 'Tree', rotation: 0 });
    expect(layoutFromGame(layout, stacks)).toBeNull();
});

test('both cells select one game bed and reject overlap even after a turn', () => {
    const scene = resolveFarmLayout([{ physicalId: '3', status: 'active' }]);
    if (!scene) throw Error('Missing fixture');
    const { layout } = scene;
    const plot = farmPlot(layout);
    expect(
        plot.stacks
            .flatMap((stack) => stack.blocks)
            .filter((block) => block.name === 'Raised_Bed'),
    ).toHaveLength(3);
    const empty = layout.beds[1];
    expect(plot.cells['0,1']).toBe(empty);
    expect(plot.cells['0,0']).toBe(empty);
    expect(placePiece(layout, 'Tree', { x: 0, y: 1 })).toBeNull();
    expect(placePiece(layout, empty, { x: 4, y: 3 })).toBeNull();
    const moved = placePiece(layout, empty, { x: 1, y: 0 });
    if (!moved) throw Error('Expected space between the beds');
    expect(placePiece(moved, moved.beds[1], moved.beds[1], true)).toBeNull();
    const turned = placePiece(layout, empty, empty, true);
    if (!turned) throw Error('Expected room to turn');
    expect(farmPlot(turned).cells['1,0']).toBe(turned.beds[1]);
    expect(turned.beds[1].rotation).toBe(1);
    expect(layout.beds[1].rotation).toBe(0);
});

test('plates use the physical identifier of each block, including gaps and moved beds', () => {
    const scene = resolveFarmLayout([
        { physicalId: '3', status: 'active' },
        { physicalId: 'A12', status: 'active' },
    ]);
    if (!scene) throw Error('Missing fixture');
    const empty = scene.layout.beds[1];
    const moved = placePiece(scene.layout, empty, { x: 0, y: -3 }, true);
    if (!moved) throw Error('Expected space to move and turn');
    const { stacks, bedNumbers } = farmPlot(moved);
    expect(bedNumbers).toEqual(
        new Map([
            ['bed-1', '1'],
            ['bed-2', '2'],
            ['bed-3', '3'],
            ['bed-A12', 'A12'],
        ]),
    );
    const turned = stacks.find(({ x, y }) => x === -1 && y === 3)?.blocks[1];
    expect(turned).toMatchObject({ id: 'bed-2', rotation: 1 });
    for (const { blocks } of stacks) {
        for (const block of blocks)
            expect(bedNumbers.has(block.id)).toBe(block.name === 'Raised_Bed');
    }
});

test('adding or moving surroundings leaves the physical beds alone', () => {
    const scene = resolveFarmLayout([{ physicalId: '1', status: 'active' }]);
    if (!scene) throw Error('Missing fixture');
    const added = placePiece(scene.layout, 'Fence', { x: 0, y: 1 });
    if (!added) throw Error('Expected space for a fence');
    const fence = farmPlot(added).cells['0,1'];
    if (!fence) throw Error('Expected a fence');
    const moved = placePiece(added, fence, { x: 0, y: 3 });
    expect(moved?.beds).toEqual(scene.layout.beds);
    expect(moved?.surroundings.at(-1)).toMatchObject({
        name: 'Fence',
        x: 0,
        y: 3,
    });
});

test('terrain paints individual tiles, supports paths over water and resets to grass', () => {
    const scene = resolveFarmLayout([{ physicalId: '1', status: 'active' }]);
    if (!scene) throw Error('Missing fixture');
    const { layout } = scene;
    const tile = { x: -1, y: 1 };
    expect(placePiece(layout, 'Block_Water', { x: 2, y: 1 })).toBeNull();
    const pond = placePiece(layout, 'Block_Water', tile);
    if (!pond) throw Error('Expected space for water');
    expect(placePiece(pond, 'Block_Water', tile)).toBe(pond);
    expect(placePiece(pond, pond.beds[0], tile)).toBeNull();
    expect(placePiece(pond, 'ShovelSmall', tile)).toBeNull();
    expect(placePiece(pond, 'WoodenWalkway', tile)).not.toBeNull();
    const path = placePiece(pond, 'Block_Gravel', tile);
    if (!path) throw Error('Expected gravel to replace water');
    expect(path.terrain).toEqual([{ ...tile, name: 'Block_Gravel' }]);
    expect(pond.terrain).toEqual([{ ...tile, name: 'Block_Water' }]);
    const tool = placePiece(path, 'ShovelSmall', tile);
    if (!tool) throw Error('Expected space for a tool');
    const stack = farmPlot(tool).stacks.find(({ x, y }) => x === 1 && y === -1);
    expect(stack?.blocks.map(({ name }) => name)).toEqual([
        'Block_Gravel',
        'ShovelSmall',
    ]);
    expect(placePiece(tool, 'Block_Grass', tile)?.terrain).toEqual([]);
    expect(layout.terrain).toBeUndefined();
});

test('the isometric view keeps crops attached to both halves of a moved or turned bed', () => {
    const scene = resolveFarmLayout([{ physicalId: '3', status: 'active' }]);
    if (!scene) throw Error('Missing fixture');
    const { layout } = scene;
    const field: FarmCrops['beds'][number]['fields'][number] = {
        id: 25,
        active: true,
        positionIndex: 13,
        plantSortId: 1,
        plantSowDate: '2026-06-02T10:00:00Z',
        plantStatus: 'ready',
    };
    const crops = {
        beds: [{ id: 12, physicalId: '3', fields: [field], plantings: [] }],
        visuals: [],
    };
    const original = farmPlants(7, layout, crops).garden.raisedBeds;
    expect(original).toMatchObject([
        { blockId: 'bed-3', orientation: 'vertical', fields: [field] },
    ]);
    const stacks = farmPlot(layout).stacks;
    const beds = stacks.filter(
        (stack) => stack.blocks[1]?.name === 'Raised_Bed',
    );
    // From the game camera at (-100, 100, -100), smaller x is further right.
    expect(beds.map(({ x, y, blocks }) => [blocks[1].id, x, y])).toEqual([
        ['bed-3', 2, -1],
        ['bed-2', 0, -1],
        ['bed-1', -2, -1],
    ]);
    const moved = placePiece(layout, layout.beds[2], { x: 0, y: -3 });
    if (!moved) throw Error('Expected space above the bottom row');
    const turned = placePiece(moved, moved.beds[2], moved.beds[2], true);
    if (!turned) throw Error('Expected room to rotate');
    const [rotated] = farmPlants(7, turned, crops).garden.raisedBeds;
    expect(rotated).toMatchObject({
        ...original[0],
        orientation: 'horizontal',
    });
    const plot = farmPlot(turned);
    const anchor = plot.stacks.find(
        (stack) => stack.blocks[1]?.id === rotated.blockId,
    );
    expect(anchor).toMatchObject({ x: -1, y: 3 });
    for (const x of [-1, 0]) {
        const cell = farmSceneCell({ x, y: 3 });
        expect(plot.cells[`${cell.x},${cell.y}`]).toBe(turned.beds[2]);
    }
});
