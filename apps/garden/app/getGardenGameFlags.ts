import type { GameFeatureFlags } from '@gredice/game';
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
        enableAdventEpicTesting,
    ] = await Promise.all([
        enableDebugHudFlag(),
        enableGardenAvatarFlag(),
        enableSuncokretDebugFlag(),
        enableAdventCalendarRedesignFlag(),
        enableAdventCalendarDateSimulationFlag(),
        adventEpicPreview && enableAdventEpicTestingFlag(),
    ]);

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
