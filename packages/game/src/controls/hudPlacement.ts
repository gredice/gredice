import type { BlockData } from '@gredice/client';
import { getDefaultGardenBlockRotation } from '@gredice/js/gardenBlockDefaultRotation';
import { getGardenBlockFootprintOffsets } from '@gredice/js/gardenBlocks';
import { resolveExactBlockPlacement } from '../hooks/optimisticBlockPlacement';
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
    rotation: number;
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
 * Resolve the initial quarter turns once so the model, support height and
 * occupied cells all use the same orientation.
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
    const turns =
        canRotatePlacedBlock(blockName) ||
        (blockName === 'Raised_Bed' && rotation !== undefined)
            ? (rotation ?? getDefaultGardenBlockRotation(blockName))
            : 0;
    const placement = resolveExactBlockPlacement(
        garden,
        blockData,
        blockName,
        { x: position.x, y: position.z },
        turns,
    );
    const support = placement.valid
        ? {
              baseBlocks:
                  getStackAtPosition(garden.stacks, position)?.blocks ?? [],
              hoverHeight: placement.placement.baseHeight,
          }
        : getHudPlacementSupport({
              blockData,
              blockName,
              position,
              rotation: turns,
              stacks: garden.stacks,
          });

    return {
        ...support,
        blockData: blockEntity,
        error: placement.valid ? null : placement.error,
        isBlocked: !placement.valid,
        position,
        rotation: turns,
    };
}
