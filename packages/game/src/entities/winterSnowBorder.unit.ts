import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveEntityNeighbors } from './helpers/useEntityNeighbors';
import {
    getWinterSnowBorderVariant,
    isWinterSnowBorder,
    type WinterSnowBorderName,
} from './winterSnowBorder';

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
        const block = stack.blocks[1];
        if (!isWinterSnowBorder(block.name)) return [];
        return [
            getWinterSnowBorderVariant(block.name, block.rotation, {
                WinterSnowBorder: resolveEntityNeighbors(
                    stacks,
                    stack,
                    block,
                    (name) => name === 'WinterSnowBorder',
                ),
                WinterSnowBorderCurve: resolveEntityNeighbors(
                    stacks,
                    stack,
                    block,
                    (name) => name === 'WinterSnowBorderCurve',
                ),
            }),
        ];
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
    const lower = {
        position: { x: 0, y: 0, z: 0 },
        blocks: [{ id: 'a', name: 'WinterSnowBorder', rotation: 0 }],
    };
    const upper = {
        position: { x: 1, y: 0, z: 0 },
        blocks: [
            { id: 'ground', name: 'Block_Snow', rotation: 0 },
            { id: 'b', name: 'WinterSnowBorder', rotation: 0 },
        ],
    };
    const none = (name: string) => name === 'WinterSnowBorderCurve';
    assert.equal(
        getWinterSnowBorderVariant('WinterSnowBorder', 0, {
            WinterSnowBorder: resolveEntityNeighbors(
                [lower, upper],
                lower,
                lower.blocks[0],
                (name) => name === 'WinterSnowBorder',
            ),
            WinterSnowBorderCurve: resolveEntityNeighbors(
                [lower, upper],
                lower,
                lower.blocks[0],
                none,
            ),
        }),
        'Ends',
    );
});
