import type { BlockData } from '@gredice/client';
import {
    createGardenBlockPlacementValidator,
    getGardenBlockFootprintOffsets,
} from '@gredice/js/gardenBlocks';
import {
    createBlockDataByName,
    createBlockNameById,
    createBlockRotationById,
    createPlacementStacks,
    resolveRotatedBlockPlacement,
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
    rotation,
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
    const cell = { x: position.x, y: position.z };
    const rotatedPlacement =
        rotation !== undefined && canRotatePlacedBlock(blockName)
            ? resolveRotatedBlockPlacement(
                  garden,
                  blockData,
                  blockName,
                  cell,
                  rotation,
              )
            : null;
    const placement =
        rotatedPlacement ??
        createGardenBlockPlacementValidator({
            blockName,
            stacks: createPlacementStacks(garden.stacks),
            blockNameById: createBlockNameById(garden.stacks),
            blockRotationById: createBlockRotationById(garden.stacks),
            blockDataByName: createBlockDataByName(blockData),
        }).validate(cell);
    const support = rotatedPlacement?.valid
        ? {
              baseBlocks:
                  getStackAtPosition(garden.stacks, position)?.blocks ?? [],
              hoverHeight: rotatedPlacement.placement.baseHeight,
          }
        : getHudPlacementSupport({
              blockData,
              blockName,
              position,
              rotation: rotation ?? 0,
              stacks: garden.stacks,
          });

    return {
        ...support,
        blockData: blockEntity,
        error: placement.valid ? null : placement.error,
        isBlocked: !placement.valid,
        position,
    };
}
