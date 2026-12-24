import type { GameFeatureFlags } from '@gredice/game';
import { getFeatureFlagRequest } from '@gredice/ui/FeatureFlagOverrides/server';
import { evaluate } from 'flags/next';
import { isAdventEpicPreviewEnabled } from './adventEpicPreview';
import {
    enableAdventCalendarDateSimulationFlag,
    enableAdventCalendarRedesignFlag,
    enableAdventEpicTestingFlag,
    enableDebugHudFlag,
    enableGardenAvatarFlag,
    enableGardenChunkyPlantsFlag,
    enableGardenMeadowFlag,
    enableGardenPlantDetailsFlag,
    enableGardenSandDetailsFlag,
    enableGardenSoilDetailsFlag,
    enableGardenStaticCacheEverywhereFlag,
    enableGardenStoneDetailsFlag,
    enableGardenSwampDetailsFlag,
    enableGardenTreeDetailsFlag,
    enableGardenWebGpuFlag,
    enableSuncokretDebugFlag,
} from './flags';

export async function getGardenGameFlags(): Promise<GameFeatureFlags> {
    const adventEpicPreview = isAdventEpicPreviewEnabled(
        process.env.VERCEL_ENV,
        process.env.GREDICE_ADVENT_EPIC_PREVIEW,
    );
    const [
        enableDebugHud,
        enableGardenAvatar,
        enableGardenMeadow,
        enableGardenSwampDetails,
        enableGardenSandDetails,
        enableGardenSoilDetails,
        enableGardenStoneDetails,
        enableGardenTreeDetails,
        enableGardenPlantDetails,
        enableGardenWebGpu,
        enableGardenStaticCacheEverywhere,
        enableSuncokretDebug,
        enableAdventCalendarRedesign,
        enableAdventCalendarDateSimulation,
        enableGardenChunkyPlants,
    ] = await evaluate(
        [
            enableDebugHudFlag,
            enableGardenAvatarFlag,
            enableGardenMeadowFlag,
            enableGardenSwampDetailsFlag,
            enableGardenSandDetailsFlag,
            enableGardenSoilDetailsFlag,
            enableGardenStoneDetailsFlag,
            enableGardenTreeDetailsFlag,
            enableGardenPlantDetailsFlag,
            enableGardenWebGpuFlag,
            enableGardenStaticCacheEverywhereFlag,
            enableSuncokretDebugFlag,
            enableAdventCalendarRedesignFlag,
            enableAdventCalendarDateSimulationFlag,
            enableGardenChunkyPlantsFlag,
        ],
        await getFeatureFlagRequest('garden'),
    );
    const enableAdventEpicTesting =
        adventEpicPreview && (await enableAdventEpicTestingFlag());

    return {
        enableDebugHudFlag: enableDebugHud || enableAdventEpicTesting,
        enableGardenAvatarFlag: enableGardenAvatar,
        enableGardenChunkyPlantsFlag: enableGardenChunkyPlants,
        enableGardenMeadowFlag: enableGardenMeadow,
        enableGardenSwampDetailsFlag: enableGardenSwampDetails,
        enableGardenSandDetailsFlag: enableGardenSandDetails,
        enableGardenSoilDetailsFlag: enableGardenSoilDetails,
        enableGardenStoneDetailsFlag: enableGardenStoneDetails,
        enableGardenTreeDetailsFlag: enableGardenTreeDetails,
        enableGardenPlantDetailsFlag: enableGardenPlantDetails,
        enableGardenWebGpuFlag: enableGardenWebGpu,
        enableGardenStaticCacheEverywhereFlag:
            enableGardenStaticCacheEverywhere,
        enableSuncokretDebugFlag: enableSuncokretDebug,
        enableAdventCalendarRedesignFlag:
            enableAdventCalendarRedesign || enableAdventEpicTesting,
        enableAdventCalendarDateSimulationFlag:
            enableAdventCalendarDateSimulation || enableAdventEpicTesting,
    };
}
