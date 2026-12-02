import { useMemo } from 'react';
import {
    createActiveDragPreviewTarget,
    findActiveDragPreviewTargetOffset,
    getActiveDragPreviewTargetPositionOffset,
} from '../dragPreviewIdentity';
import { useSceneBlockData } from '../scene/SceneBlockDataContext';
import type { Stack } from '../types/Stack';
import { useGameState } from '../useGameState';
import { getStackBlockHeight, getStackHeight } from '../utils/stackHeightCore';
import { activeDragPreviewTouchesBlockNames } from './EntityInstancesBlock';
import { useEntityBlockInstanceIndex } from './entityBlockInstanceIndex';
import { MagicSnowFlakes, type MagicSnowFrame } from './MagicSnowFlakes';
import {
    magicSnowBlockName,
    resolveMagicSnowfallAreas,
    snowBlockNames,
} from './magicSnowfallAreas';

/**
 * Snow falling over every patch of snow that holds a magic snow block
 * (`resolveMagicSnowfallAreas`): the flakes of normal snowfall, over that
 * area only (`MagicSnowFlakes`). The blocks themselves are drawn with the
 * other snow blocks in `EntityInstances`. A magic block that is being
 * carried takes its snowfall with it.
 *
 * `stacks` are the stacks the scene draws; `frame` is the weather frame, or
 * its stand-in where there is no weather (`useStandaloneMagicSnowFrame`).
 */
export function MagicSnowfall({
    frame,
    stacks,
}: {
    frame: MagicSnowFrame;
    stacks: Stack[] | undefined;
}) {
    const blockData = useSceneBlockData();
    // Weather visuals off (a player setting, or a preview capture) hides the
    // falling flakes; a frozen frame would show them hanging in mid-air.
    const weatherVisualizationDisabled = useGameState(
        (state) => state.weatherVisualizationDisabled,
    );
    // A garden without a magic snow block has no snowfall to work out, and
    // needs no index of its blocks here.
    const snowingStacks = useMemo(
        () =>
            stacks?.some((stack) =>
                stack.blocks.some((block) => block.name === magicSnowBlockName),
            )
                ? stacks
                : undefined,
        [stacks],
    );
    // Only a drag that carries a snow block changes the snowfalls.
    const { blockNameByActiveDragTargetKey } =
        useEntityBlockInstanceIndex(snowingStacks);
    const activeDragPreview = useGameState((state) =>
        activeDragPreviewTouchesBlockNames(
            state.activeDragPreview,
            blockNameByActiveDragTargetKey,
            undefined,
            snowBlockNames,
        )
            ? state.activeDragPreview
            : null,
    );
    const carried = activeDragPreview?.targets;
    const areas = useMemo(
        () =>
            resolveMagicSnowfallAreas(
                snowingStacks,
                carried &&
                    ((stack, block, blockIndex) =>
                        Boolean(
                            findActiveDragPreviewTargetOffset(
                                carried,
                                createActiveDragPreviewTarget({
                                    blockId: block.id,
                                    blockIndex,
                                    stackPosition: stack.position,
                                }),
                            ),
                        )),
            ),
        [snowingStacks, carried],
    );
    if (weatherVisualizationDisabled) return null;

    return areas.map((area) => {
        // The top of the magic block: the flakes land on it.
        const top = blockData
            ? getStackHeight(blockData, area.stack, area.block) +
              getStackBlockHeight(
                  blockData,
                  area.stack,
                  area.block,
                  area.blockIndex,
              )
            : 0;
        const carry = area.lifted
            ? getActiveDragPreviewTargetPositionOffset(
                  createActiveDragPreviewTarget({
                      blockId: area.block.id,
                      blockIndex: area.blockIndex,
                      stackPosition: area.stack.position,
                  }),
                  activeDragPreview,
              )
            : null;
        return (
            <group
                key={area.block.id}
                name="MagicSnowfall"
                position={[
                    area.x + (carry?.x ?? 0),
                    top + (carry?.y ?? 0),
                    area.z + (carry?.z ?? 0),
                ]}
            >
                <MagicSnowFlakes
                    depth={area.depth}
                    frame={frame}
                    seedKey={area.block.id}
                    width={area.width}
                />
            </group>
        );
    });
}
