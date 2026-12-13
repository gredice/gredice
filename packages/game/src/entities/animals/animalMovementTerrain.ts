import type { BlockData } from '@gredice/client';
import { getGardenBlockFootprintOffsets } from '@gredice/js/gardenBlocks';
import { winterTerrainNames } from '@gredice/js/winterCollection';
import { Box3, Vector3 } from 'three';
import { GardenSpatialIndex } from '../../spatial/GardenSpatialIndex';
import type { Stack } from '../../types/Stack';
import {
    getStackBlockHeight,
    getStackHeight,
} from '../../utils/stackHeightCore';
import { isFenceGateBlockName } from '../fenceConnections';
import { isFenceGateOpen } from '../fenceGateState';
import { getSlopedGroundNormalizedHeight } from '../groundSurfaceHeight';
import {
    getWalkwayVisualTopOffset,
    isWalkwayBlockName,
    isWaterCoveredByWalkway,
} from '../walkwayPlacement';
import {
    getWaterBlockColumnSurfaceY,
    getWaterBlockDepthSamples,
} from '../waterBlockDepth';
import { isWaterBlockName, swampWaterBlockName } from '../waterBlockNames';

export type AnimalMovementCell = {
    x: number;
    z: number;
};

export type AnimalMovementSurface = AnimalMovementCell & {
    bottomY?: number;
    habitat?: 'general' | 'wetland';
    halfDepth?: number;
    halfWidth?: number;
    kind: 'ground' | 'water';
    rotation?: number;
    slopeBlockName?: string;
    sourceBlockName?: string;
    topY?: number;
    waterDepth?: number;
    y: number;
};

export type AnimalSettlementPolicy = {
    habitat?: NonNullable<AnimalMovementSurface['habitat']>;
    waterMaxDepth?: number;
};

const movementSurfaceHalfSize = 0.5;
const movementSurfaceEpsilon = 0.001;
const passThroughDecorationNames = new Set([
    'HazelLightArch',
    'StoneWalkway',
    'WinterSteppingStones',
    'WoodenWalkway',
]);

const groundBlockNames = new Set([
    ...winterTerrainNames,
    'WinterSteppingStones',
    'Block_Ground',
    'Block_Ground_Angle',
    'Block_Ground_Corner',
    'Block_Ground_Reverse_Corner',
    'Block_Dry_Ground',
    'Block_Dry_Ground_Angle',
    'Block_Dry_Ground_Corner',
    'Block_Dry_Ground_Reverse_Corner',
    'Block_Grass',
    'Block_Grass_Angle',
    'Block_Grass_Corner',
    'Block_Grass_Reverse_Corner',
    'Block_Sand',
    'Block_Sand_Angle',
    'Block_Sand_Corner',
    'Block_Sand_Reverse_Corner',
    'Block_Snow',
    'Block_Snow_Angle',
    'Block_Snow_Corner',
    'Block_Snow_Reverse_Corner',
    'Block_Snow_Falling',
    'Block_Gravel',
    'Block_Gravel_Angle',
    'Block_Polished_Stone',
    'Block_Polished_Stone_Angle',
    'Block_Polished_Stone_Stairs',
    'Block_Polished_Stone_Stairs_Corner',
    'Block_Stone',
    'Block_Stone_Angle',
    'Block_Stone_Stairs',
    'Block_Stone_Stairs_Corner',
    'Block_Stone_Stairs_Half',
    'Block_Swamp_Ground',
    'Block_Swamp_Ground_Angle',
]);

const wetlandGroundBlockNames = new Set([
    'Block_Swamp_Ground',
    'Block_Swamp_Ground_Angle',
]);

export function isAnimalGroundBlockName(name: string) {
    return groundBlockNames.has(name);
}

export function isAnimalWaterBlockName(name: string) {
    return isWaterBlockName(name);
}

export function isAnimalWetlandBlockName(name: string) {
    return wetlandGroundBlockNames.has(name) || name === swampWaterBlockName;
}

function createAnimalGroundSurface({
    blockData,
    groundLift,
    stack,
}: {
    blockData: BlockData[] | null | undefined;
    groundLift: number;
    stack: Stack;
}): AnimalMovementSurface | null {
    const firstBlock = stack.blocks[0];
    if (!firstBlock || !isAnimalGroundBlockName(firstBlock.name)) {
        return null;
    }

    const firstBlockingIndex = stack.blocks.findIndex(
        (block, blockIndex) =>
            !isAnimalGroundBlockName(block.name) &&
            !isWalkwayBlockName(block.name) &&
            !isWaterCoveredByWalkway(stack, blockIndex),
    );
    const stopIndex =
        firstBlockingIndex === -1 ? stack.blocks.length : firstBlockingIndex;
    const supportBlock = stack.blocks[stopIndex - 1];
    if (!supportBlock) {
        return null;
    }

    const height = getStackHeight(blockData, stack, stack.blocks[stopIndex]);
    const surface: AnimalMovementSurface = {
        habitat: isAnimalWetlandBlockName(supportBlock.name)
            ? 'wetland'
            : 'general',
        kind: 'ground',
        sourceBlockName:
            winterTerrainNames.includes(supportBlock.name) ||
            supportBlock.name === 'WinterSteppingStones'
                ? supportBlock.name
                : firstBlock.name,
        x: stack.position.x,
        y: height > 0 ? height + groundLift : 0,
        z: stack.position.z,
    };

    const walkwayIndex = stack.blocks
        .slice(0, stopIndex)
        .findLastIndex((block) => isWalkwayBlockName(block.name));
    const walkway = stack.blocks[walkwayIndex];
    if (walkway) {
        const walkwayHeight = getStackBlockHeight(
            blockData,
            stack,
            walkway,
            walkwayIndex,
        );
        const visualTop =
            height - walkwayHeight + getWalkwayVisualTopOffset(stack, walkway);
        surface.y = visualTop > 0 ? visualTop + groundLift : 0;
    }

    const centerHeight = getSlopedGroundNormalizedHeight(
        supportBlock.name,
        0,
        0,
    );
    if (centerHeight !== null) {
        const bottomY =
            getStackHeight(blockData, stack, supportBlock) +
            (height > 0 ? groundLift : 0);
        const topY = surface.y;
        surface.bottomY = bottomY;
        surface.rotation = supportBlock.rotation * (Math.PI / 2);
        surface.slopeBlockName = supportBlock.name;
        surface.sourceBlockName = supportBlock.name;
        surface.topY = topY;
        surface.y = bottomY + (topY - bottomY) * centerHeight;
    }
    return surface;
}

export function createAnimalMovementSurfaces({
    blockData,
    groundLift,
    stacks,
    swimDepth,
}: {
    blockData: BlockData[] | null | undefined;
    groundLift: number;
    stacks: Stack[] | undefined;
    swimDepth: number;
}) {
    const surfaces: AnimalMovementSurface[] = [];

    for (const stack of stacks ?? []) {
        const topBlock = stack.blocks.at(-1);
        if (!topBlock) {
            continue;
        }

        if (isAnimalWaterBlockName(topBlock.name)) {
            surfaces.push({
                habitat: isAnimalWetlandBlockName(topBlock.name)
                    ? 'wetland'
                    : 'general',
                kind: 'water',
                sourceBlockName: topBlock.name,
                waterDepth: Math.max(
                    ...getWaterBlockDepthSamples({
                        block: topBlock,
                        blockData,
                        stack,
                    }),
                ),
                x: stack.position.x,
                y: Math.max(
                    0,
                    getWaterBlockColumnSurfaceY({
                        block: topBlock,
                        blockData,
                        stack,
                    }) - swimDepth,
                ),
                z: stack.position.z,
            });
            continue;
        }

        const surface = createAnimalGroundSurface({
            blockData,
            groundLift,
            stack,
        });
        if (surface) {
            surfaces.push(surface);
        }
    }

    return surfaces;
}

export type AnimalBlockedCellOptions = {
    /**
     * Catalog data is optional for compatibility with existing callers. When
     * supplied, multi-cell decoration footprints are blocked in full.
     */
    blockData?: BlockData[] | null;
    /** Chebyshev-distance clearance around every occupied cell. */
    clearanceCells?: number;
    /** Blocks that own a roaming actor can omit their persisted anchor. */
    ignoredBlockIds?: ReadonlySet<string> | readonly string[];
    /** Land animals can treat water cells as navigation blockers. */
    blockWater?: boolean;
};

function createIgnoredBlockIdSet(
    ignoredBlockIds: AnimalBlockedCellOptions['ignoredBlockIds'],
) {
    return ignoredBlockIds instanceof Set
        ? ignoredBlockIds
        : new Set(ignoredBlockIds ?? []);
}

function addBlockedCellWithClearance({
    blockedCells,
    clearanceCells,
    x,
    z,
}: {
    blockedCells: Map<string, AnimalMovementCell>;
    clearanceCells: number;
    x: number;
    z: number;
}) {
    for (let offsetX = -clearanceCells; offsetX <= clearanceCells; offsetX++) {
        for (
            let offsetZ = -clearanceCells;
            offsetZ <= clearanceCells;
            offsetZ++
        ) {
            const cell = {
                x: Math.round(x + offsetX),
                z: Math.round(z + offsetZ),
            };
            blockedCells.set(`${cell.x}:${cell.z}`, cell);
        }
    }
}

export function createAnimalBlockedCells(
    stacks: Stack[] | undefined,
    options: AnimalBlockedCellOptions = {},
) {
    const blockedCells = new Map<string, AnimalMovementCell>();
    const blockDataByName = new Map(
        options.blockData?.map((block) => [block.information.name, block]) ??
            [],
    );
    const clearanceCells = Math.max(0, Math.floor(options.clearanceCells ?? 0));
    const ignoredBlockIds = createIgnoredBlockIdSet(options.ignoredBlockIds);

    for (const stack of stacks ?? []) {
        const topBlock = stack.blocks.findLast(
            (block) => !ignoredBlockIds.has(block.id),
        );
        if (
            !topBlock ||
            isAnimalGroundBlockName(topBlock.name) ||
            (isAnimalWaterBlockName(topBlock.name) && !options.blockWater) ||
            passThroughDecorationNames.has(topBlock.name) ||
            (isFenceGateBlockName(topBlock.name) && isFenceGateOpen(topBlock))
        ) {
            continue;
        }

        const blockDefinition = blockDataByName.get(topBlock.name);
        const footprint = getGardenBlockFootprintOffsets(
            blockDefinition,
            topBlock.rotation,
        );
        for (const offset of footprint) {
            addBlockedCellWithClearance({
                blockedCells,
                clearanceCells,
                x: stack.position.x + offset.x,
                z: stack.position.z + offset.y,
            });
        }
    }

    return [...blockedCells.values()];
}

export function getAnimalMovementSurfaceHeight(
    surface: AnimalMovementSurface,
    localX: number,
    localZ: number,
) {
    if (!surface.slopeBlockName || surface.bottomY === undefined) {
        return surface.y;
    }

    const normalizedHeight = getSlopedGroundNormalizedHeight(
        surface.slopeBlockName,
        localX,
        localZ,
    );
    return normalizedHeight === null
        ? surface.y
        : surface.bottomY +
              ((surface.topY ?? surface.y) - surface.bottomY) *
                  normalizedHeight;
}

export function getAnimalMovementSurfaceAt(
    position: AnimalMovementCell,
    surfaces: AnimalMovementSurface[],
) {
    let selectedSurface: AnimalMovementSurface | null = null;

    for (const surface of surfaces) {
        const rotation = surface.rotation ?? 0;
        const cos = Math.cos(rotation);
        const sin = Math.sin(rotation);
        const dx = position.x - surface.x;
        const dz = position.z - surface.z;
        const localX = dx * cos - dz * sin;
        const localZ = dx * sin + dz * cos;
        const insideSurface =
            Math.abs(localX) <=
                (surface.halfWidth ?? movementSurfaceHalfSize) +
                    movementSurfaceEpsilon &&
            Math.abs(localZ) <=
                (surface.halfDepth ?? movementSurfaceHalfSize) +
                    movementSurfaceEpsilon;

        if (!insideSurface) continue;
        const surfaceY = getAnimalMovementSurfaceHeight(
            surface,
            localX,
            localZ,
        );
        if (!selectedSurface || surfaceY > selectedSurface.y) {
            selectedSurface =
                surfaceY === surface.y ? surface : { ...surface, y: surfaceY };
        }
    }

    return selectedSurface;
}

export function getAnimalMovementYAt(
    position: AnimalMovementCell,
    surfaces: AnimalMovementSurface[],
) {
    return getAnimalMovementSurfaceAt(position, surfaces)?.y ?? 0;
}

export function canAnimalTraverseGroundSegment({
    from,
    isBlocked,
    maxStepHeight = Number.POSITIVE_INFINITY,
    querySurface,
    to,
}: {
    from: AnimalMovementCell;
    isBlocked?: (position: AnimalMovementCell) => boolean;
    maxStepHeight?: number;
    querySurface: (
        position: AnimalMovementCell,
    ) => AnimalMovementSurface | null;
    to: AnimalMovementCell;
}) {
    const dx = to.x - from.x;
    const dz = to.z - from.z;
    const samples = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.12));
    let previousY: number | undefined;
    for (let sample = 0; sample <= samples; sample += 1) {
        const progress = sample / samples;
        const position = {
            x: from.x + dx * progress,
            z: from.z + dz * progress,
        };
        const surface = querySurface(position);
        if (
            surface?.kind !== 'ground' ||
            isBlocked?.(position) ||
            (previousY !== undefined &&
                Math.abs(surface.y - previousY) >
                    maxStepHeight + movementSurfaceEpsilon)
        ) {
            return false;
        }
        previousY = surface.y;
    }
    return true;
}

export function canAnimalSettleAt(
    position: AnimalMovementCell,
    surfaces: AnimalMovementSurface[],
    policy?: AnimalSettlementPolicy,
) {
    const surface = getAnimalMovementSurfaceAt(position, surfaces);
    if (!surface || (policy?.habitat && surface.habitat !== policy.habitat)) {
        return false;
    }

    if (surface.kind !== 'water') {
        return true;
    }

    return (
        policy?.waterMaxDepth !== undefined &&
        (surface.waterDepth ?? Number.POSITIVE_INFINITY) <= policy.waterMaxDepth
    );
}

export function isAnimalSwimmingAt(
    position: AnimalMovementCell,
    surfaces: AnimalMovementSurface[],
) {
    return getAnimalMovementSurfaceAt(position, surfaces)?.kind === 'water';
}

/** Build once for a synchronous navigation operation; retain exact slope/height selection. */
export function createAnimalMovementSurfaceQuery(
    surfaces: readonly AnimalMovementSurface[],
) {
    const index = new GardenSpatialIndex<AnimalMovementSurface>();
    surfaces.forEach((surface, order) => {
        const rotation = surface.rotation ?? 0;
        const halfWidth =
            (surface.halfWidth ?? movementSurfaceHalfSize) +
            movementSurfaceEpsilon;
        const halfDepth =
            (surface.halfDepth ?? movementSurfaceHalfSize) +
            movementSurfaceEpsilon;
        const xRadius =
            Math.abs(Math.cos(rotation)) * halfWidth +
            Math.abs(Math.sin(rotation)) * halfDepth;
        const zRadius =
            Math.abs(Math.sin(rotation)) * halfWidth +
            Math.abs(Math.cos(rotation)) * halfDepth;
        index.upsert({
            bounds: new Box3(
                new Vector3(surface.x - xRadius, 0, surface.z - zRadius),
                new Vector3(surface.x + xRadius, 0, surface.z + zRadius),
            ),
            key: String(order),
            order,
            value: surface,
        });
    });
    return (position: AnimalMovementCell) =>
        getAnimalMovementSurfaceAt(
            position,
            index.queryPoint(position.x, position.z),
        );
}
