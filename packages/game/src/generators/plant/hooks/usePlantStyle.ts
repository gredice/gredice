'use client';

import { useGameFlags } from '../../../GameFlagsContext';
import { useGameState } from '../../../useGameState';
import type { PlantStyle } from '../lib/plant-definition-types';

/**
 * Style of raised-bed crops: `chunky` while the `enableGardenChunkyPlants`
 * prototype flag is on, unless the debug HUD overrides it.
 */
export function usePlantStyle(): PlantStyle {
    const { enableGardenChunkyPlantsFlag = false } = useGameFlags();
    const chunky = useGameState(
        (state) =>
            state.chunkyPlantsDebugOverride ?? enableGardenChunkyPlantsFlag,
    );
    return chunky ? 'chunky' : 'default';
}
