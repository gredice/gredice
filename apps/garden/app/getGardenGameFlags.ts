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
    enableGardenMeadowFlag,
    enableGardenPlantDetailsFlag,
    enableGardenSandDetailsFlag,
    enableGardenSoilDetailsFlag,
    enableGardenStoneDetailsFlag,
    enableGardenSunflowerDetailsFlag,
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
        enableGardenSunflowerDetails,
        enableGardenWebGpu,
        enableSuncokretDebug,
        enableAdventCalendarRedesign,
        enableAdventCalendarDateSimulation,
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
            enableGardenSunflowerDetailsFlag,
            enableGardenWebGpuFlag,
            enableSuncokretDebugFlag,
            enableAdventCalendarRedesignFlag,
            enableAdventCalendarDateSimulationFlag,
        ],
        await getFeatureFlagRequest('garden'),
    );
    const enableAdventEpicTesting =
        adventEpicPreview && (await enableAdventEpicTestingFlag());

    return {
        enableDebugHudFlag: enableDebugHud || enableAdventEpicTesting,
        enableGardenAvatarFlag: enableGardenAvatar,
        enableGardenMeadowFlag: enableGardenMeadow,
        enableGardenSwampDetailsFlag: enableGardenSwampDetails,
        enableGardenSandDetailsFlag: enableGardenSandDetails,
        enableGardenSoilDetailsFlag: enableGardenSoilDetails,
        enableGardenStoneDetailsFlag: enableGardenStoneDetails,
        enableGardenTreeDetailsFlag: enableGardenTreeDetails,
        enableGardenPlantDetailsFlag: enableGardenPlantDetails,
        enableGardenSunflowerDetailsFlag: enableGardenSunflowerDetails,
        enableGardenWebGpuFlag: enableGardenWebGpu,
        enableSuncokretDebugFlag: enableSuncokretDebug,
        enableAdventCalendarRedesignFlag:
            enableAdventCalendarRedesign || enableAdventEpicTesting,
        enableAdventCalendarDateSimulationFlag:
            enableAdventCalendarDateSimulation || enableAdventEpicTesting,
    };
}
