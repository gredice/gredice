import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { GardenStack } from '../types/Stack';
import {
    magicSnowBlockName,
    magicSnowfallField,
    resolveMagicSnowfallAreas,
} from './magicSnowfallAreas';

function stack(x: number, z: number, ...names: string[]): GardenStack {
    return {
        position: { x, y: 0, z },
        blocks: names.map((name, index) => ({
            id: `${x}:${z}:${index}`,
            name,
            rotation: 0,
        })),
    };
}

function describeAreas(stacks: GardenStack[]) {
    return resolveMagicSnowfallAreas(stacks).map(
        ({ block, depth, stack: source, width, x, z }) => ({
            from: `${source.position.x},${source.position.z}:${block.id}`,
            centre: [x, z],
            size: [width, depth],
        }),
    );
}

describe('magic snowfall areas', () => {
    it('snows over a lone magic block, centred on its tile', () => {
        assert.deepEqual(
            describeAreas([
                stack(3, -2, 'Block_Grass', magicSnowBlockName),
                stack(4, -2, 'Block_Grass'),
            ]),
            [{ from: '3,-2:3:-2:1', centre: [3, -2], size: [1, 1] }],
        );
    });

    it('covers the whole patch of snow the magic block lies in', () => {
        assert.deepEqual(
            describeAreas([
                stack(0, 0, 'Block_Snow'),
                stack(1, 0, 'Block_Snow_Angle'),
                stack(2, 0, magicSnowBlockName),
                stack(2, 1, 'Block_Snow_Corner'),
                // Joined only by a corner, so not part of the patch.
                stack(3, 2, 'Block_Snow'),
                stack(0, 1, 'Block_Grass'),
            ]),
            [{ from: '2,0:2:0:0', centre: [1, 0.5], size: [3, 2] }],
        );
    });

    it('gives a patch one snowfall, from its first magic block', () => {
        assert.deepEqual(
            describeAreas([
                stack(1, 1, magicSnowBlockName),
                stack(1, 0, magicSnowBlockName),
                stack(0, 1, 'Block_Snow'),
                stack(0, 0, 'Block_Grass'),
            ]),
            [{ from: '1,0:1:0:0', centre: [0.5, 0.5], size: [2, 2] }],
        );
    });

    it('snows separately over patches that do not touch', () => {
        assert.deepEqual(
            describeAreas([
                stack(0, 0, magicSnowBlockName),
                stack(2, 0, magicSnowBlockName),
            ]).map(({ centre }) => centre),
            [
                [0, 0],
                [2, 0],
            ],
        );
    });

    it('takes a carried magic block out of its patch, with its own snowfall', () => {
        const stacks = [
            stack(0, 0, 'Block_Snow'),
            stack(1, 0, magicSnowBlockName),
            stack(2, 0, 'Block_Snow', magicSnowBlockName),
        ];
        const carried = stacks[1].blocks[0];
        const areas = resolveMagicSnowfallAreas(
            stacks,
            (_stack, block) => block === carried,
        ).map(({ block, blockIndex, lifted, width, x }) => ({
            block: block.id,
            blockIndex,
            lifted,
            width,
            x,
        }));
        assert.deepEqual(areas, [
            // Carried: one tile, from where it was picked up.
            { block: '1:0:0', blockIndex: 0, lifted: true, width: 1, x: 1 },
            // The patch it left is split; only the part that still holds a
            // magic block keeps snowing.
            { block: '2:0:1', blockIndex: 1, lifted: false, width: 1, x: 2 },
        ]);
    });

    it('stops the snowfall of a patch whose only magic block is carried', () => {
        const stacks = [
            stack(0, 0, 'Block_Snow'),
            stack(1, 0, magicSnowBlockName),
        ];
        const areas = resolveMagicSnowfallAreas(
            stacks,
            (_stack, block) => block.name === magicSnowBlockName,
        );
        assert.deepEqual(
            areas.map(({ lifted, x }) => ({ lifted, x })),
            [{ lifted: true, x: 1 }],
        );
    });

    it('leaves snow without a magic block alone', () => {
        assert.deepEqual(describeAreas([stack(0, 0, 'Block_Snow')]), []);
        assert.deepEqual(resolveMagicSnowfallAreas(undefined), []);
    });

    it('sizes the field to the patch and caps its flakes', () => {
        assert.deepEqual(magicSnowfallField(1, 1), { count: 50, size: 1.2 });
        const patch = magicSnowfallField(3, 2);
        assert.equal(patch.count, 200);
        assert.ok(Math.abs(patch.size - 3.6) < 1e-9, patch.size.toString());
        assert.equal(magicSnowfallField(10, 10).count, 200);
    });
});
