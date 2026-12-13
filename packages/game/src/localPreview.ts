import { createContext, useContext } from 'react';
import type { GameStateStore } from './useGameState';
import { withPreviewHaptics } from './utils/haptics';
import { resolveGameTimeOfDay } from './utils/timeOfDay';

export const LocalHudPreviewContext = createContext(false);

export function useIsLocalHudPreview() {
    return useContext(LocalHudPreviewContext);
}

export function isLocalHudPreviewEnabled(
    requested: boolean | undefined,
    storageKey: string | undefined,
) {
    return Boolean(requested && storageKey);
}

export function keepLocalPreviewPreferencesInMemory(
    store: GameStateStore,
    isLocalHudPreview: boolean,
) {
    const state = store.getState();
    state.audio.disableConfigPersistence();

    store.setState({
        setDayNightCycleDisabled: (disabled) => {
            store.setState(({ freezeTime, timeLocation }) => ({
                dayNightCycleDisabled: disabled,
                timeOfDay: resolveGameTimeOfDay(
                    freezeTime ?? new Date(),
                    disabled,
                    timeLocation,
                ),
            }));
        },
        setGameQualityCustomProfile: (profile) =>
            store.setState({
                gameQualityCustomProfile: profile,
                gameQualitySetting: 'custom',
            }),
        setGameQualitySetting: (setting) =>
            store.setState({ gameQualitySetting: setting }),
        setWeatherVisualizationDisabled: (disabled) =>
            store.setState({ weatherVisualizationDisabled: disabled }),
    });

    // Only the profile HUD has separate haptic preferences.
    if (!isLocalHudPreview) return;
    store.setState({
        cycleBackgroundPalette: withPreviewHaptics(
            state.cycleBackgroundPalette,
        ),
        setView: withPreviewHaptics(state.setView),
        setGardenAvatarView: withPreviewHaptics(state.setGardenAvatarView),
        setGardenAvatarBoatId: withPreviewHaptics(state.setGardenAvatarBoatId),
        setGardenAvatarSeatId: withPreviewHaptics(state.setGardenAvatarSeatId),
    });
}
