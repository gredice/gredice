import type { BlockData } from '@gredice/client';
import {
    getGardenBlockFootprintOffsets,
    normalizeGardenBlockRotation,
} from '@gredice/js/gardenBlocks';
import { canRotateSpanningDecorations } from '../entities/spanningDecorationPlacement';
import {
    createOptimisticBlockPlacement,
    resolveBlockPlacement,
} from '../hooks/optimisticBlockPlacement';
import type { Block } from '../types/Block';
import type { GardenStack } from '../types/Stack';
import { getStackHeight } from '../utils/stackHeightCore';

export type HudPlacementGridPosition = {
    x: number;
    z: number;
};

export type HudPlacementPreview = {
    baseBlocks: Block[];
    blockData: BlockData | undefined;
    error: string | null;
    hoverHeight: number;
    isBlocked: boolean;
    position: HudPlacementGridPosition;
};

const rotationBlockedPlacementError =
    'Invalid block rotation: the turned footprint needs free cells on one level';

type GardenWithStacks = {
    stacks: GardenStack[];
};

function getStackAtPosition(
    stacks: GardenStack[] | undefined,
    position: HudPlacementGridPosition,
) {
    return stacks?.find(
        (stack) =>
            stack.position.x === position.x && stack.position.z === position.z,
    );
}

function getHudPlacementSupport({
    blockData,
    blockName,
    position,
    rotation,
    stacks,
}: {
    blockData: BlockData[];
    blockName: string;
    position: HudPlacementGridPosition;
    rotation: number;
    stacks: GardenStack[] | undefined;
}) {
    const blockEntity = blockData.find(
        (block) => block.information.name === blockName,
    );
    let support = {
        baseBlocks: [] as Block[],
        hoverHeight: 0,
    };

    for (const offset of getGardenBlockFootprintOffsets(
        blockEntity,
        rotation,
    )) {
        const stack = getStackAtPosition(stacks, {
            x: position.x + offset.x,
            z: position.z + offset.y,
        });
        const hoverHeight = getStackHeight(blockData, stack);
        if (hoverHeight > support.hoverHeight) {
            support = {
                baseBlocks: stack?.blocks ?? [],
                hoverHeight,
            };
        }
    }

    return support;
}

const rotationCheckBlockId = 'hud-placement-preview:rotation-check';

/**
 * Whether a new item placed facing 0 at `position` can then be turned to
 * `rotation`: a turned long decoration needs free cells along its new
 * footprint. The purchase places it facing 0 and a rotate call follows, so
 * both steps must work.
 */
function canRotateNewHudPlacement({
    blockData,
    blockName,
    garden,
    position,
    rotation,
}: {
    blockData: BlockData[];
    blockName: string;
    garden: GardenWithStacks;
    position: HudPlacementGridPosition;
    rotation: number;
}) {
    const placed = createOptimisticBlockPlacement(
        garden,
        blockData,
        blockName,
        rotationCheckBlockId,
        { requestedPosition: { x: position.x, y: position.z } },
    );
    return (
        placed !== null &&
        canRotateSpanningDecorations({
            blockData,
            blockIds: new Set([rotationCheckBlockId]),
            rotation,
            stacks: placed.stacks,
        })
    );
}

/**
 * The preview of a new item at an exact cell. `rotation` (quarter turns,
 * default 0) is the way it will face once placed: the support under it
 * follows the turned footprint, and a turn that would not fit blocks it.
 */
export function resolveHudPlacementPreview({
    blockData,
    blockName,
    garden,
    position,
    rotation = 0,
}: {
    blockData: BlockData[] | null | undefined;
    blockName: string;
    garden: GardenWithStacks | null | undefined;
    position: HudPlacementGridPosition;
    rotation?: number;
}): HudPlacementPreview | null {
    if (!blockData || !garden) {
        return null;
    }

    const blockEntity = blockData.find(
        (block) => block.information.name === blockName,
    );
    const placement = resolveBlockPlacement(garden, blockData, blockName, {
        requestedPosition: { x: position.x, y: position.z },
    });
    const support = getHudPlacementSupport({
        blockData,
        blockName,
        position,
        rotation,
        stacks: garden.stacks,
    });
    const placementError = placement?.valid === false ? placement.error : null;
    const rotationBlocked =
        placement?.valid === true &&
        normalizeGardenBlockRotation(rotation) !== 0 &&
        !canRotateNewHudPlacement({
            blockData,
            blockName,
            garden,
            position,
            rotation,
        });
    return {
        baseBlocks: support.baseBlocks,
        blockData: blockEntity,
        error:
            placementError ??
            (rotationBlocked ? rotationBlockedPlacementError : null),
        hoverHeight: support.hoverHeight,
        isBlocked: placement?.valid !== true || rotationBlocked,
        position,
    };
}
