import assert from 'node:assert/strict';
import test from 'node:test';
import type { Block } from '../types/Block';
import type { GardenStack } from '../types/Stack';
import {
    getWinterSnowBorderVariant,
    isWinterSnowBorder,
    resolveWinterSnowBorderNeighbors,
    type WinterSnowBorderName,
} from './winterSnowBorder';

const heights: Record<string, number> = {
    Block_Snow: 0.4,
    Block_Snow_Tall: 0.8,
    WinterSteppingStones: 0.1,
};

// Sums the blocks below, the way the game places a stacked block.
function footing(stack: GardenStack, block: Block) {
    let height = 0;
    for (const below of stack.blocks.slice(0, stack.blocks.indexOf(block))) {
        height += heights[below.name] ?? 0.2;
    }
    return height;
}

function variantOf(stacks: GardenStack[], stack: GardenStack, block: Block) {
    if (!isWinterSnowBorder(block.name)) return null;
    return getWinterSnowBorderVariant(
        block.name,
        block.rotation,
        resolveWinterSnowBorderNeighbors(stacks, stack, block, footing),
    );
}

type Cell = [
    x: number,
    z: number,
    name: WinterSnowBorderName | 'Pine',
    rotation: number,
];

function variants(cells: Cell[]) {
    const stacks = cells.map(([x, z, name, rotation]) => ({
        position: { x, y: 0, z },
        blocks: [
            { id: 'ground', name: 'Block_Snow', rotation: 0 },
            { id: `${x}:${z}`, name, rotation },
        ],
    }));
    return stacks.flatMap((stack) => {
        const variant = variantOf(stacks, stack, stack.blocks[1]);
        return variant ? [variant] : [];
    });
}

function column(x: number, names: string[]) {
    return {
        position: { x, y: 0, z: 0 },
        blocks: names.map((name, index) => ({
            id: `${x}:${index}`,
            name,
            rotation: 0,
        })),
    };
}

function lastVariants(stacks: GardenStack[]) {
    return stacks.map((stack) => {
        const block = stack.blocks.at(-1);
        return block ? variantOf(stacks, stack, block) : null;
    });
}

test('a snow border on its own rounds off both ends', () => {
    assert.deepEqual(variants([[0, 0, 'WinterSnowBorder', 0]]), ['Ends']);
    assert.deepEqual(variants([[0, 0, 'WinterSnowBorderCurve', 3]]), ['Ends']);
    assert.deepEqual(
        variants([
            [0, 0, 'WinterSnowBorder', 0],
            [1, 0, 'Pine', 0],
        ]),
        ['Ends'],
    );
});

test('a straight run joins along its length and rounds off where it stops', () => {
    // Unrotated pieces run along x; end A faces +x.
    assert.deepEqual(
        variants([
            [0, 0, 'WinterSnowBorder', 0],
            [1, 0, 'WinterSnowBorder', 2],
            [2, 0, 'WinterSnowBorder', 0],
        ]),
        ['EndB', 'Matte', 'EndA'],
    );
    // One turn makes a piece run along z, so it no longer meets its x neighbour.
    assert.deepEqual(
        variants([
            [0, 0, 'WinterSnowBorder', 0],
            [1, 0, 'WinterSnowBorder', 1],
        ]),
        ['Ends', 'Ends'],
    );
    assert.deepEqual(
        variants([
            [0, 0, 'WinterSnowBorder', 1],
            [0, 1, 'WinterSnowBorder', -1],
        ]),
        ['EndA', 'EndA'],
    );
});

test('the snow garden bend joins both straights', () => {
    // The corner of the sandbox snow garden (winterGardens.ts).
    assert.deepEqual(
        variants([
            [1, -2, 'WinterSnowBorder', 0],
            [2, -1, 'WinterSnowBorder', 1],
            [2, -2, 'WinterSnowBorderCurve', 2],
        ]),
        ['EndB', 'EndB', 'Matte'],
    );
    // Turned a quarter, the bend opens towards -z and -x: it still meets the
    // straight on -x with its end B, and leaves the one on +z alone.
    assert.deepEqual(
        variants([
            [1, -2, 'WinterSnowBorder', 0],
            [2, -1, 'WinterSnowBorder', 1],
            [2, -2, 'WinterSnowBorderCurve', 1],
        ]),
        ['EndB', 'Ends', 'EndA'],
    );
});

test('snow borders on different levels do not join', () => {
    assert.deepEqual(
        lastVariants([
            column(0, ['WinterSnowBorder']),
            column(1, ['Block_Snow', 'WinterSnowBorder']),
        ]),
        ['Ends', 'Ends'],
    );
    // The same place in both stacks, but stepping stones are lower than snow.
    assert.deepEqual(
        lastVariants([
            column(0, ['Block_Snow', 'Block_Snow', 'WinterSnowBorder']),
            column(1, [
                'Block_Snow',
                'WinterSteppingStones',
                'WinterSnowBorder',
            ]),
        ]),
        ['Ends', 'Ends'],
    );
});

test('snow borders at the same height join whatever their place in the stack', () => {
    assert.deepEqual(
        lastVariants([
            column(0, ['Block_Snow', 'Block_Snow', 'WinterSnowBorder']),
            column(1, ['Block_Snow_Tall', 'WinterSnowBorder']),
        ]),
        ['EndB', 'EndA'],
    );
});
