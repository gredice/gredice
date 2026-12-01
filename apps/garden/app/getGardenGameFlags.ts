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
        enableSuncokretDebug,
        enableAdventCalendarRedesign,
        enableAdventCalendarDateSimulation,
    ] = await evaluate(
        [
            enableDebugHudFlag,
            enableGardenAvatarFlag,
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
        enableSuncokretDebugFlag: enableSuncokretDebug,
        enableAdventCalendarRedesignFlag:
            enableAdventCalendarRedesign || enableAdventEpicTesting,
        enableAdventCalendarDateSimulationFlag:
            enableAdventCalendarDateSimulation || enableAdventEpicTesting,
    };
}
