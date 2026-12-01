import type { GameFeatureFlags } from '@gredice/game';
import {
    enableAdventCalendarDateSimulationFlag,
    enableAdventCalendarRedesignFlag,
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
    ] = await Promise.all([
        enableDebugHudFlag(),
        enableGardenAvatarFlag(),
        enableSuncokretDebugFlag(),
        enableAdventCalendarRedesignFlag(),
        enableAdventCalendarDateSimulationFlag(),
    ]);

    return {
        enableDebugHudFlag: enableDebugHud,
        enableGardenAvatarFlag: enableGardenAvatar,
        enableSuncokretDebugFlag: enableSuncokretDebug,
        enableAdventCalendarRedesignFlag: enableAdventCalendarRedesign,
        enableAdventCalendarDateSimulationFlag:
            enableAdventCalendarDateSimulation,
    };
}
