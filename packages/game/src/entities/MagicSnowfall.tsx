import { useMemo } from 'react';
import { useSceneBlockData } from '../scene/SceneBlockDataContext';
import Snow from '../scene/Snow/Snow';
import type { Stack } from '../types/Stack';
import { useGameState } from '../useGameState';
import { getStackHeight } from '../utils/getStackHeight';
import {
    magicSnowfallField,
    resolveMagicSnowfallAreas,
} from './magicSnowfallAreas';

/** The middle of a block, above the height its stack reaches below it. */
const blockMiddle = 0.2;

/**
 * Snow falling over every patch of snow that holds a magic snow block
 * (`resolveMagicSnowfallAreas`). The blocks themselves are drawn with the
 * other snow blocks in `EntityInstances`.
 */
export function MagicSnowfall({ stacks }: { stacks: Stack[] | undefined }) {
    const blockData = useSceneBlockData();
    // Weather visuals off (a player setting, or a preview capture) hides the
    // falling flakes; a frozen frame would show them hanging in mid-air.
    const weatherVisualizationDisabled = useGameState(
        (state) => state.weatherVisualizationDisabled,
    );
    const areas = useMemo(() => resolveMagicSnowfallAreas(stacks), [stacks]);
    if (weatherVisualizationDisabled) return null;

    return areas.map((area) => {
        const base = getStackHeight(blockData, area.stack, area.block);
        const { count, size } = magicSnowfallField(area.width, area.depth);
        return (
            <group
                key={area.block.id}
                name="MagicSnowfall"
                position={[area.x, base + blockMiddle, area.z]}
            >
                <Snow
                    count={count}
                    followCamera={false}
                    size={size}
                    height={10}
                    heightOffset={1}
                    groundLevel={-base}
                    windSpeed={0}
                />
            </group>
        );
    });
}
