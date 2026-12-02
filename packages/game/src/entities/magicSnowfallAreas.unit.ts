import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { GardenStack } from '../types/Stack';
import {
    magicSnowBlockName,
    magicSnowfallField,
    magicSnowfallStyle,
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

    // The snow multipliers of the high, medium and low tiers, and the icon
    // share of normal snowfall (`weatherTierCaps.ts`).
    const tier = (snowMultiplier: number) => ({
        iconFlakeShare: 0.12,
        snowMultiplier,
    });
    const flakes = (width: number, depth: number, snowMultiplier: number) => {
        const { discs, iconFlakes, total } = magicSnowfallField(
            width,
            depth,
            tier(snowMultiplier),
        );
        return { discs, iconFlakes, total };
    };

    it('stands the field on the block, the patch plus the fade margin', () => {
        assert.deepEqual(magicSnowfallField(1, 1, tier(1)).field, {
            box: [4, 3.5, 4],
            edgeFade: 1.5,
            landingFade: 0.6,
            ceilingFade: 0.8,
        });
        assert.deepEqual(
            magicSnowfallField(3, 2, tier(1)).field.box,
            [6, 3.5, 5],
        );
        // The tier changes the flakes, never the field.
        assert.deepEqual(
            magicSnowfallField(3, 2, tier(0.3)).field,
            magicSnowfallField(3, 2, tier(1)).field,
        );
        // The flakes fade out inside the margin, so they are full over the
        // whole patch and the wrap seam is always at alpha 0.
        const { box, edgeFade } = magicSnowfallField(6, 6, tier(1)).field;
        assert.equal(box[0] - 2 * edgeFade, 6);
        assert.equal(box[2] - 2 * edgeFade, 6);
    });

    it('fills the field at its density, by tier, with the icon share', () => {
        assert.equal(magicSnowfallStyle.density, 1.6);
        assert.deepEqual(flakes(1, 1, 1), {
            discs: 79,
            iconFlakes: 11,
            total: 90,
        });
        assert.deepEqual(flakes(1, 1, 0.6), {
            discs: 48,
            iconFlakes: 6,
            total: 54,
        });
        assert.deepEqual(flakes(1, 1, 0.3), {
            discs: 24,
            iconFlakes: 3,
            total: 27,
        });
        assert.deepEqual(flakes(3, 2, 1), {
            discs: 148,
            iconFlakes: 20,
            total: 168,
        });
        assert.deepEqual(flakes(3, 2, 0.6), {
            discs: 89,
            iconFlakes: 12,
            total: 101,
        });
        assert.deepEqual(flakes(3, 2, 0.3), {
            discs: 44,
            iconFlakes: 6,
            total: 50,
        });
        assert.deepEqual(flakes(6, 6, 1), {
            discs: 400,
            iconFlakes: 54,
            total: 454,
        });
        assert.deepEqual(flakes(6, 6, 0.6), {
            discs: 239,
            iconFlakes: 33,
            total: 272,
        });
        assert.deepEqual(flakes(6, 6, 0.3), {
            discs: 120,
            iconFlakes: 16,
            total: 136,
        });
        assert.deepEqual(flakes(1, 1, 0), {
            discs: 0,
            iconFlakes: 0,
            total: 0,
        });
    });

    it('caps the flakes of a large patch, by tier', () => {
        const { discCapacity, iconCapacity } = magicSnowfallStyle;
        assert.deepEqual(flakes(20, 20, 1), {
            discs: discCapacity,
            iconFlakes: iconCapacity,
            total: discCapacity + iconCapacity,
        });
        assert.deepEqual(flakes(20, 20, 0.6), {
            discs: 252,
            iconFlakes: 36,
            total: 288,
        });
        assert.deepEqual(flakes(20, 20, 0.3), {
            discs: 126,
            iconFlakes: 18,
            total: 144,
        });
        // Never more than the buffers hold.
        assert.ok(flakes(100, 100, 2).discs <= discCapacity);
        assert.ok(flakes(100, 100, 2).iconFlakes <= iconCapacity);
    });
});
