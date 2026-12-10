import type { BlockData } from '@gredice/client';
import { Vector4 } from 'three';
import type { Block } from '../types/Block';
import type { Stack } from '../types/Stack';
import {
    cornerIndexTowards,
    resolveTerrainColumn,
    sideIndexTowards,
    terrainColumnCornerHeight,
    terrainColumnSideHeights,
} from './terrainRim/terrainShapes';
import {
    getWaterBlockVerticalRange,
    type WaterBlockVerticalRange,
} from './waterBlockHeight';
import { isWaterBlockName } from './waterBlockNames';

const waterRangeOverlapEpsilon = 1e-6;

function doWaterRangesOverlap(
    left: WaterBlockVerticalRange | null,
    right: WaterBlockVerticalRange | null,
) {
    return (
        left !== null &&
        right !== null &&
        Math.min(left.max, right.max) - Math.max(left.min, right.min) >
            waterRangeOverlapEpsilon
    );
}

export type WaterNeighborColumn = {
    terrain: ReturnType<typeof resolveTerrainColumn>;
    aboveRun: Block | null;
    waterRanges: WaterBlockVerticalRange[];
};

export type WaterNeighborLookup = ReturnType<typeof createWaterNeighborLookup>;

/** Shared by foam, rim and waterfall calculations for one garden snapshot. */
export function createWaterNeighborLookup(
    stacks: readonly Stack[],
    blockData: BlockData[] | null | undefined,
) {
    const stacksByPosition = new Map<string, Stack[]>();
    for (const stack of stacks) {
        const key = `${stack.position.x}|${stack.position.z}`;
        const samePosition = stacksByPosition.get(key);
        if (samePosition) samePosition.push(stack);
        else stacksByPosition.set(key, [stack]);
    }

    const columns = new Map<Stack, WaterNeighborColumn>();
    function columnOf(stack: Stack) {
        const cached = columns.get(stack);
        if (cached) return cached;
        const terrain = blockData ? resolveTerrainColumn(blockData, stack) : [];
        const waterRanges: WaterBlockVerticalRange[] = [];
        for (const block of stack.blocks) {
            if (!isWaterBlockName(block.name)) continue;
            const range = getWaterBlockVerticalRange({
                block,
                blockData,
                stack,
            });
            if (range) waterRanges.push(range);
        }
        const column = {
            terrain,
            aboveRun: stack.blocks[terrain.length] ?? null,
            waterRanges,
        };
        columns.set(stack, column);
        return column;
    }

    function stacksAt(x: number, z: number) {
        return stacksByPosition.get(`${x}|${z}`);
    }

    return {
        columnOf,
        stacksAt,
        hasOverlappingWater(
            x: number,
            z: number,
            range: WaterBlockVerticalRange | null,
        ) {
            return (
                stacksAt(x, z)?.some((stack) =>
                    columnOf(stack).waterRanges.some((candidate) =>
                        doWaterRangesOverlap(candidate, range),
                    ),
                ) ?? false
            );
        },
    };
}

type WaterBlockContext = {
    block: Block;
    blockData?: BlockData[] | null;
    stack: Stack;
    stacks?: Stack[];
    neighbors?: WaterNeighborLookup;
};

export function resolveWaterFoamEdges({
    block,
    blockData,
    stack,
    stacks,
    neighbors,
}: WaterBlockContext) {
    if (stack.blocks.indexOf(block) < 0) {
        return new Vector4(1, 1, 1, 1);
    }

    const lookup =
        neighbors ?? createWaterNeighborLookup(stacks ?? [stack], blockData);
    const { x, z } = stack.position;
    const range = getWaterBlockVerticalRange({ block, blockData, stack });
    return new Vector4(
        lookup.hasOverlappingWater(x - 1, z, range) ? 0 : 1,
        lookup.hasOverlappingWater(x + 1, z, range) ? 0 : 1,
        lookup.hasOverlappingWater(x, z - 1, range) ? 0 : 1,
        lookup.hasOverlappingWater(x, z + 1, range) ? 0 : 1,
    );
}

export function resolveWaterFoamCorners({
    block,
    blockData,
    stack,
    stacks,
    neighbors,
}: WaterBlockContext) {
    if (stack.blocks.indexOf(block) < 0) {
        return new Vector4(0, 0, 0, 0);
    }

    const lookup =
        neighbors ?? createWaterNeighborLookup(stacks ?? [stack], blockData);
    const { x, z } = stack.position;
    const range = getWaterBlockVerticalRange({ block, blockData, stack });
    const hasNegXWater = lookup.hasOverlappingWater(x - 1, z, range);
    const hasPosXWater = lookup.hasOverlappingWater(x + 1, z, range);
    const hasNegZWater = lookup.hasOverlappingWater(x, z - 1, range);
    const hasPosZWater = lookup.hasOverlappingWater(x, z + 1, range);

    return new Vector4(
        !lookup.hasOverlappingWater(x - 1, z - 1, range) &&
            hasNegXWater &&
            hasNegZWater
            ? 1
            : 0,
        !lookup.hasOverlappingWater(x + 1, z - 1, range) &&
            hasPosXWater &&
            hasNegZWater
            ? 1
            : 0,
        !lookup.hasOverlappingWater(x - 1, z + 1, range) &&
            hasNegXWater &&
            hasPosZWater
            ? 1
            : 0,
        !lookup.hasOverlappingWater(x + 1, z + 1, range) &&
            hasPosXWater &&
            hasPosZWater
            ? 1
            : 0,
    );
}

/**
 * A neighbour must reach this close to the water's top to cover its side,
 * as for the terrain rim (`terrainRim/terrainRimPlacements.ts`).
 */
const waterRimCoveredTolerance = 0.02;

/**
 * How high the unbroken run of terrain at the bottom of the stack at
 * (x, z) reaches all along the edge it shares with water in direction
 * (dx, dz) from it, or at the shared corner for a diagonal: the lowest point
 * of a ramp, corner or stairs top there, as the terrain rim reads it
 * (`terrainRim/terrainShapes.ts`). No stack is no ground.
 */
function terrainReachAt(
    lookup: WaterNeighborLookup,
    x: number,
    z: number,
    dx: number,
    dz: number,
) {
    const stack = lookup.stacksAt(x, z)?.[0];
    if (!stack) return Number.NEGATIVE_INFINITY;
    const { terrain: column } = lookup.columnOf(stack);
    if (dx !== 0 && dz !== 0) {
        return terrainColumnCornerHeight(column, cornerIndexTowards(-dx, -dz));
    }
    return Math.min(
        ...terrainColumnSideHeights(column, sideIndexTowards(-dx, -dz)),
    );
}

/**
 * Where the water block's rim rounds over. `edges` (foam edge order) marks
 * the sides with nothing at the water's height next to them: no water and
 * no terrain reaching its top, such as the island edge or the sides of a
 * raised block, or a ramp's toe or side below the water's top. `corners`
 * (foam corner order) marks inner corners whose two side neighbours are
 * water while the diagonal one is open, where those neighbours' lips turn
 * the corner. Sides at a bank, under the bank's own grass lip, stay square.
 * A block with water stacked on it uses the flags for its rounded vertical
 * corners only; its top shows no lip.
 */
export function resolveWaterRimExposure({
    block,
    blockData,
    stack,
    stacks,
    neighbors,
}: WaterBlockContext) {
    const none = {
        corners: new Vector4(0, 0, 0, 0),
        edges: new Vector4(0, 0, 0, 0),
    };
    if (!blockData || stack.blocks.indexOf(block) < 0) {
        return none;
    }

    const range = getWaterBlockVerticalRange({ block, blockData, stack });
    if (!range) return none;

    const lookup =
        neighbors ?? createWaterNeighborLookup(stacks ?? [stack], blockData);
    const { x, z } = stack.position;
    const covered = (dx: number, dz: number) =>
        lookup.hasOverlappingWater(x + dx, z + dz, range) ||
        terrainReachAt(lookup, x + dx, z + dz, dx, dz) >=
            range.max - waterRimCoveredTolerance;
    const isWater = (dx: number, dz: number) =>
        lookup.hasOverlappingWater(x + dx, z + dz, range);
    const openCorner = (dx: number, dz: number) =>
        isWater(dx, 0) && isWater(0, dz) && !covered(dx, dz);

    return {
        corners: new Vector4(
            openCorner(-1, -1) ? 1 : 0,
            openCorner(1, -1) ? 1 : 0,
            openCorner(-1, 1) ? 1 : 0,
            openCorner(1, 1) ? 1 : 0,
        ),
        edges: new Vector4(
            covered(-1, 0) ? 0 : 1,
            covered(1, 0) ? 0 : 1,
            covered(0, -1) ? 0 : 1,
            covered(0, 1) ? 0 : 1,
        ),
    };
}
