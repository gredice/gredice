import type { BlockData } from '@gredice/client';
import {
    createGardenBlockPlacementValidator,
    getGardenBlockFootprintOffsets,
    normalizeGardenBlockRotation,
} from '@gredice/js/gardenBlocks';
import {
    createBlockDataByName,
    createBlockNameById,
    createBlockRotationById,
    createPlacementStacks,
} from '../hooks/optimisticBlockPlacement';
import type { Block } from '../types/Block';
import type { GardenStack } from '../types/Stack';
import { getStackHeight } from '../utils/stackHeightCore';
import { canRotatePlacedBlock } from './blockRotation';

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
    let support: Pick<HudPlacementPreview, 'baseBlocks' | 'hoverHeight'> = {
        baseBlocks: [],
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
    const validator = createGardenBlockPlacementValidator({
        blockName,
        stacks: createPlacementStacks(garden.stacks),
        blockNameById: createBlockNameById(garden.stacks),
        blockRotationById: createBlockRotationById(garden.stacks),
        blockDataByName: createBlockDataByName(blockData),
    });
    const cell = { x: position.x, y: position.z };
    const placement = validator.validate(cell);
    const support = getHudPlacementSupport({
        blockData,
        blockName,
        position,
        rotation,
        stacks: garden.stacks,
    });
    // The purchase uses the facing-0 footprint. A later turn keeps the same
    // anchor and base height, so also validate the turned footprint against
    // the same garden without the proposed block in it.
    const placementError = placement.valid ? null : placement.error;
    const rotationBlocked =
        placement.valid &&
        canRotatePlacedBlock(blockName) &&
        normalizeGardenBlockRotation(rotation) !== 0 &&
        getGardenBlockFootprintOffsets(blockEntity, rotation).length > 1 &&
        !validator.validate(cell, rotation).valid;
    return {
        baseBlocks: support.baseBlocks,
        blockData: blockEntity,
        error:
            placementError ??
            (rotationBlocked ? rotationBlockedPlacementError : null),
        hoverHeight: support.hoverHeight,
        isBlocked: !placement.valid || rotationBlocked,
        position,
    };
}
