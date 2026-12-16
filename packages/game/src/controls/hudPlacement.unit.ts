import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { BlockData } from '@gredice/client';
import { fallenLog } from '@gredice/js/fallenLog';
import { Vector3 } from 'three';
import { createOptimisticBlockPlacement } from '../hooks/optimisticBlockPlacement';
import type { Stack } from '../types/Stack';
import { resolveHudPlacementPreview } from './hudPlacement';

function createBlockData({
    height = 1,
    name,
    spanDepth,
    spanWidth,
    stackable = true,
}: {
    height?: number;
    name: string;
    spanDepth?: number;
    spanWidth?: number;
    stackable?: boolean;
}): BlockData {
    return {
        id: name.length,
        entityType: {
            id: 8,
            name: 'block',
            label: 'Blok',
        },
        slug: name,
        information: {
            name,
            shortDescription: name,
            fullDescription: name,
            label: name,
        },
        attributes: {
            height,
            ...(spanDepth === undefined ? {} : { spanDepth }),
            ...(spanWidth === undefined ? {} : { spanWidth }),
            stackable,
            type: 'decoration',
            nightOnlyPurchase: false,
        },
        prices: {
            sunflowers: 10,
        },
        functions: {
            recycler: false,
            raisedBed: name === 'Raised_Bed',
        },
        createdAt: '2026-06-01T00:00:00.000Z',
        updatedAt: '2026-06-01T00:00:00.000Z',
    };
}

function createStack(x: number, z: number, name: string): Stack {
    return {
        position: new Vector3(x, 0, z),
        blocks: [
            {
                id: `${name}:${x}:${z}`,
                name,
                rotation: 0,
            },
        ],
    };
}

const blockData = [
    createBlockData({ name: 'Tree' }),
    createBlockData({ name: 'StoneLarge', stackable: false }),
    createBlockData({ name: 'Block_Grass', height: 0.2 }),
    createBlockData({ name: 'Raised_Bed', spanDepth: 2, stackable: false }),
    createBlockData({ name: 'MulchWood', height: 0.01, stackable: false }),
    createBlockData({
        name: 'IceCreamCart',
        spanDepth: 2,
        spanWidth: 3,
        stackable: false,
    }),
    createBlockData({
        name: 'LemonadeStand',
        spanDepth: 2,
        spanWidth: 3,
        stackable: false,
    }),
    createBlockData({
        name: fallenLog.name,
        spanDepth: 1,
        spanWidth: 2,
        stackable: false,
    }),
];

describe('resolveHudPlacementPreview', () => {
    it('uses the same orientation for the model, footprint and optimistic block', () => {
        const garden = { stacks: [createStack(0, 2, 'StoneLarge')] };
        for (const rotation of [undefined, 0, 2, 3]) {
            const preview = resolveHudPlacementPreview({
                blockData,
                blockName: 'LemonadeStand',
                garden,
                position: { x: 0, z: 0 },
                rotation,
            });
            assert.equal(preview?.rotation, rotation ?? 2);
            assert.equal(preview?.isBlocked, rotation === 3);
            const placement = createOptimisticBlockPlacement(
                garden,
                blockData,
                'LemonadeStand',
                'stand',
                { requestedPosition: { x: 0, y: 0 }, rotation },
            );
            if (rotation === 3) assert.equal(placement, null);
            else
                assert.equal(
                    placement?.stacks.at(-1)?.blocks[0].rotation,
                    rotation ?? 2,
                );
        }
    });

    it('agrees on tap and drag under an elevated 3 × 2 footprint and just outside it', () => {
        const catalog = [
            ...blockData,
            createBlockData({ name: 'Canopy', spanWidth: 3, spanDepth: 2 }),
        ];
        const stack = createStack(0, 0, 'Block_Grass');
        stack.blocks.push({ id: 'canopy', name: 'Canopy', rotation: 0 });
        const garden = { stacks: [stack] };

        for (const rotation of [0, undefined]) {
            for (const x of [2, 3]) {
                const preview = resolveHudPlacementPreview({
                    blockData: catalog,
                    blockName: 'Tree',
                    garden,
                    position: { x, z: 1 },
                    rotation,
                });
                const placement = createOptimisticBlockPlacement(
                    garden,
                    catalog,
                    'Tree',
                    'new-tree',
                    { requestedPosition: { x, y: 1 }, rotation },
                );

                assert.equal(preview?.isBlocked, x === 2);
                assert.equal(placement === null, x === 2);
            }
        }
    });

    it('allows a new HUD item on an exact empty scene cell', () => {
        const preview = resolveHudPlacementPreview({
            blockData,
            blockName: 'Tree',
            garden: { stacks: [] },
            position: { x: 4, z: -2 },
        });

        assert.equal(preview?.isBlocked, false);
        assert.equal(preview?.error, null);
        assert.deepEqual(preview?.baseBlocks, []);
        assert.equal(preview?.hoverHeight, 0);
        assert.deepEqual(preview?.position, { x: 4, z: -2 });
    });

    it('returns support blocks for stack-height-aware HUD previews', () => {
        const preview = resolveHudPlacementPreview({
            blockData,
            blockName: 'Tree',
            garden: {
                stacks: [createStack(0, 0, 'Block_Grass')],
            },
            position: { x: 0, z: 0 },
        });

        assert.equal(preview?.isBlocked, false);
        assert.equal(preview?.hoverHeight, 0.2);
        assert.deepEqual(
            preview?.baseBlocks.map((block) => block.name),
            ['Block_Grass'],
        );
    });

    it('marks exact invalid targets as blocked instead of falling back nearby', () => {
        const preview = resolveHudPlacementPreview({
            blockData,
            blockName: 'Tree',
            garden: {
                stacks: [createStack(0, 0, 'StoneLarge')],
            },
            position: { x: 0, z: 0 },
        });

        assert.equal(preview?.isBlocked, true);
        assert.match(preview?.error ?? '', /incompatible blocks/u);
        assert.deepEqual(
            preview?.baseBlocks.map((block) => block.name),
            ['StoneLarge'],
        );
        assert.equal(preview?.hoverHeight, 1);
        assert.deepEqual(preview?.position, { x: 0, z: 0 });
    });

    it('previews one block whose footprint spans two cells', () => {
        const preview = resolveHudPlacementPreview({
            blockData,
            blockName: 'Raised_Bed',
            garden: { stacks: [] },
            position: { x: 2, z: 3 },
        });

        assert.equal(preview?.isBlocked, false);
        assert.deepEqual(preview?.position, { x: 2, z: 3 });
    });

    it('allows a multi-cell decoration across an even mulch surface', () => {
        const mulchStacks = Array.from({ length: 3 }, (_, x) =>
            Array.from({ length: 2 }, (_, z) => createStack(x, z, 'MulchWood')),
        ).flat();
        const preview = resolveHudPlacementPreview({
            blockData,
            blockName: 'IceCreamCart',
            garden: { stacks: mulchStacks },
            position: { x: 0, z: 0 },
        });

        assert.equal(preview?.isBlocked, false);
        assert.equal(preview?.error, null);
        assert.equal(preview?.hoverHeight, 0.01);
        assert.equal(preview?.blockData?.attributes.spanWidth, 3);
        assert.equal(preview?.blockData?.attributes.spanDepth, 2);
    });

    it('blocks a long decoration whose turned footprint is taken', () => {
        // Facing 0 it lies along x: (0, 0) and (1, 0). Turned once it lies
        // along z: (0, 0) and (0, 1), where a stone stands.
        const garden = { stacks: [createStack(0, 1, 'StoneLarge')] };
        const facingZero = resolveHudPlacementPreview({
            blockData,
            blockName: fallenLog.name,
            garden,
            position: { x: 0, z: 0 },
        });
        const turned = resolveHudPlacementPreview({
            blockData,
            blockName: fallenLog.name,
            garden,
            position: { x: 0, z: 0 },
            rotation: 1,
        });
        const turnedBack = resolveHudPlacementPreview({
            blockData,
            blockName: fallenLog.name,
            garden,
            position: { x: 0, z: 0 },
            rotation: 2,
        });

        assert.equal(facingZero?.isBlocked, false);
        assert.equal(turned?.isBlocked, true);
        assert.match(turned?.error ?? '', /footprint/u);
        assert.equal(turnedBack?.isBlocked, false);
    });

    it('uses only the final footprint for a turned purchase', () => {
        // A stone on (1, 0) is outside the turned footprint.
        const preview = resolveHudPlacementPreview({
            blockData,
            blockName: fallenLog.name,
            garden: { stacks: [createStack(1, 0, 'StoneLarge')] },
            position: { x: 0, z: 0 },
            rotation: -1,
        });

        assert.equal(preview?.isBlocked, false);

        const free = resolveHudPlacementPreview({
            blockData,
            blockName: fallenLog.name,
            garden: { stacks: [createStack(5, 5, 'StoneLarge')] },
            position: { x: 0, z: 0 },
            rotation: -1,
        });
        assert.equal(free?.isBlocked, false);
        assert.equal(free?.error, null);
    });

    it('allows a zero-height spanning item alongside a positive-height neighbour', () => {
        const preview = resolveHudPlacementPreview({
            blockData: [
                ...blockData,
                createBlockData({
                    name: 'FlatDecoration',
                    height: 0,
                    spanWidth: 2,
                }),
            ],
            blockName: 'FlatDecoration',
            garden: { stacks: [createStack(0, 1, 'StoneLarge')] },
            position: { x: 0, z: 0 },
            rotation: 1,
        });

        assert.equal(preview?.isBlocked, false);
        assert.equal(preview?.hoverHeight, 0);
    });

    it('stands a turned item on the support under its turned footprint', () => {
        const preview = resolveHudPlacementPreview({
            blockData,
            blockName: 'IceCreamCart',
            garden: {
                stacks: [createStack(0, 2, 'Block_Grass')],
            },
            position: { x: 0, z: 0 },
            rotation: 1,
        });

        // Turned, the 3 × 2 cart covers x 0…1 and z 0…2.
        assert.equal(preview?.hoverHeight, 0.2);
    });

    it('validates every cell of a turned lemonade stand for occupancy and level support', () => {
        for (const name of ['StoneLarge', 'Block_Grass']) {
            const input = {
                blockData,
                blockName: 'LemonadeStand',
                garden: { stacks: [createStack(0, 2, name)] },
                position: { x: 0, z: 0 },
            };
            assert.equal(resolveHudPlacementPreview(input)?.isBlocked, false);
            const turned = resolveHudPlacementPreview({
                ...input,
                rotation: 1,
            });
            assert.equal(turned?.isBlocked, true);
            assert.match(turned?.error ?? '', /footprint/u);
        }
    });
});
