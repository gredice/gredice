import type { FarmCrops } from '@gredice/storage';
import {
    farmLayoutSchema,
    resolveFarmLayout,
} from '@gredice/storage/farmLayout';
import { expect, test } from '@playwright/experimental-ct-react';
import {
    farmPlants,
    farmPlot,
    farmSceneCell,
    layoutFromGame,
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

test('a complete turn of a mulched farm is saveable without changing any positions', () => {
    const scene = resolveFarmLayout([{ physicalId: '3', status: 'active' }]);
    if (!scene) throw Error('Missing fixture');
    const original = gameSnapshot(scene.layout);
    const stacks = gameSnapshot(scene.layout);
    for (const { blocks } of stacks) {
        for (const block of blocks) block.rotation += 4;
    }
    const next = farmLayoutSchema.parse(layoutFromGame(scene.layout, stacks));
    expect(gameSnapshot(next)).toEqual(original);
});

test('native sandbox placements retain variants, sign text, terrain layers and full footprints', () => {
    const scene = resolveFarmLayout([{ physicalId: '3', status: 'active' }]);
    if (!scene) throw Error('Missing fixture');
    const { layout } = scene;
    const stacks = gameSnapshot(layout);
    const at = (x: number, z: number) =>
        stacks.find((s) => s.position.x === x && s.position.z === z)?.blocks;
    at(0, 4)?.push({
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
    at(1, 5)?.push({ id: 'other', name: 'Tree', rotation: 0 });
    expect(layoutFromGame(layout, stacks)).toBeNull();
});

test('dirt, coconut, number plates and both halves of a bed survive a game round trip', () => {
    const scene = resolveFarmLayout([{ physicalId: '24', status: 'active' }]);
    if (!scene) throw Error('Missing fixture');
    const { layout } = scene;
    const { bedNumbers } = farmPlot(layout);
    expect(bedNumbers.get('bed-2')).toBe('2');
    expect(bedNumbers.size).toBe(24);
    const stacks = gameSnapshot(layout);
    const at = (x: number, z: number) =>
        stacks.find((s) => s.position.x === x && s.position.z === z)?.blocks;
    expect(at(-2, -1)?.map((b) => b.name)).toEqual([
        'Block_Ground',
        'Raised_Bed',
    ]);
    expect(at(-2, 0)?.map((b) => b.name)).toEqual(['Block_Ground']);
    expect(at(-1, 0)?.map((b) => b.name)).toEqual([
        'Block_Ground',
        'MulchCoconut',
    ]);
    expect(at(0, -4)?.map((b) => b.name)).toEqual(['Block_Grass', 'Fence']);
    const bed = at(-2, -1)?.pop();
    if (!bed) throw Error('Missing bed');
    at(-1, -1)?.push(bed);
    const next = layoutFromGame(layout, stacks);
    if (!next) throw Error('Expected to move onto coconut cover');
    expect(next.beds[0]).toMatchObject({ physicalId: '1', x: 1, y: 0 });
    expect(gameSnapshot(next)).toEqual(stacks);
    at(-1, -1)?.push({ ...bed, id: 'bed-3' });
    expect(layoutFromGame(next, stacks)).toBeNull();
});

test('removed mulch stays removed and the remaining dirt supports other items', () => {
    const scene = resolveFarmLayout([{ physicalId: '3', status: 'active' }]);
    if (!scene) throw Error('Missing fixture');
    const stacks = gameSnapshot(scene.layout);
    const mulch = stacks.find((s) => s.blocks[1]?.name === 'MulchCoconut');
    if (!mulch) throw Error('Missing cover');
    mulch.blocks.pop();
    mulch.blocks.push({ id: 'tree', name: 'Tree', rotation: 0 });
    const layout = layoutFromGame(scene.layout, stacks);
    if (!layout) throw Error('Expected to replace mulch');
    const reopened = resolveFarmLayout([], layout);
    if (!reopened) throw Error('Expected to reopen');
    expect(gameSnapshot(reopened.layout)).toEqual(stacks);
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
        // A crop that failed is drawn as it was the day it died.
        plantReadyDate: '2026-08-20T10:00:00Z',
        plantDeadDate: '2026-09-01T10:00:00Z',
        plantLastLivingStatus: 'ready',
        plantStatus: 'died',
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
    // At the Farm opening angle, smaller X is further right.
    expect(beds.map(({ x, y, blocks }) => [blocks[1].id, x, y])).toEqual([
        ['bed-3', 2, -1],
        ['bed-2', 0, -1],
        ['bed-1', -2, -1],
    ]);
    const moved = gameSnapshot(layout);
    const block = moved.find((s) => s.blocks[1]?.id === 'bed-3')?.blocks.pop();
    if (!block) throw Error('Missing bed');
    moved
        .find((s) => s.position.x === -1 && s.position.z === 3)
        ?.blocks.push({ ...block, rotation: 1 });
    const turned = layoutFromGame(layout, moved);
    if (!turned) throw Error('Expected to move and turn');
    const [rotated] = farmPlants(7, turned, crops).garden.raisedBeds;
    expect(rotated).toMatchObject({
        ...original[0],
        orientation: 'horizontal',
    });
    if (!rotated.blockId) throw Error('Missing plant block');
    expect(farmPlot(turned).bedNumbers.get(rotated.blockId)).toBe('3');
    expect(farmSceneCell({ x: -1, y: 3 })).toEqual({ x: 1, y: -3 });
    expect(gameSnapshot(turned)).toEqual(moved);
});
