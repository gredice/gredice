import { useMemo } from 'react';
import {
    createActiveDragPreviewTarget,
    findActiveDragPreviewTargetOffset,
    getActiveDragPreviewTargetPositionOffset,
} from '../dragPreviewIdentity';
import { useSceneBlockData } from '../scene/SceneBlockDataContext';
import Snow from '../scene/Snow/Snow';
import type { Stack } from '../types/Stack';
import { useGameState } from '../useGameState';
import { getStackHeight } from '../utils/getStackHeight';
import { activeDragPreviewTouchesBlockNames } from './EntityInstancesBlock';
import { useEntityBlockInstanceIndex } from './entityBlockInstanceIndex';
import {
    magicSnowfallField,
    resolveMagicSnowfallAreas,
    snowBlockNames,
} from './magicSnowfallAreas';

/** The middle of a block, above the height its stack reaches below it. */
const blockMiddle = 0.2;

/**
 * Snow falling over every patch of snow that holds a magic snow block
 * (`resolveMagicSnowfallAreas`). The blocks themselves are drawn with the
 * other snow blocks in `EntityInstances`. A magic block that is being
 * carried takes its snowfall with it.
 */
export function MagicSnowfall({ stacks }: { stacks: Stack[] | undefined }) {
    const blockData = useSceneBlockData();
    // Weather visuals off (a player setting, or a preview capture) hides the
    // falling flakes; a frozen frame would show them hanging in mid-air.
    const weatherVisualizationDisabled = useGameState(
        (state) => state.weatherVisualizationDisabled,
    );
    // Only a drag that carries a snow block changes the snowfalls.
    const { blockNameByActiveDragTargetKey } =
        useEntityBlockInstanceIndex(stacks);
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
                stacks,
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
        [stacks, carried],
    );
    if (weatherVisualizationDisabled) return null;

    return areas.map((area) => {
        const base = getStackHeight(blockData, area.stack, area.block);
        const { count, size } = magicSnowfallField(area.width, area.depth);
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
        const y = base + (carry?.y ?? 0);
        return (
            <group
                key={area.block.id}
                name="MagicSnowfall"
                position={[
                    area.x + (carry?.x ?? 0),
                    y + blockMiddle,
                    area.z + (carry?.z ?? 0),
                ]}
            >
                <Snow
                    count={count}
                    followCamera={false}
                    size={size}
                    height={10}
                    heightOffset={1}
                    groundLevel={-y}
                    windSpeed={0}
                />
            </group>
        );
    });
}
