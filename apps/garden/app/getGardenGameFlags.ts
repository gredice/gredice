import type { GameFeatureFlags } from '@gredice/game';
import {
    enableAdventCalendarDateSimulationFlag,
    enableAdventCalendarRedesignFlag,
    enableAdventEpicTestingFlag,
    enableDebugHudFlag,
    enableGardenAvatarFlag,
    enableSuncokretDebugFlag,
} from './flags';

export async function getGardenGameFlags(): Promise<GameFeatureFlags> {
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
        enableAdventEpicTestingFlag(),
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
