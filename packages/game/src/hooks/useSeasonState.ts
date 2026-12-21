import { defaultSeasonState } from '../scene/seasonState';
import { useOptionalGameState } from '../useGameState';

/**
 * Read the shared time-of-year state. Seasonal effects use this instead of
 * reading `new Date()` themselves so a frozen debug date keeps every effect on
 * the same clock as the lighting.
 */
export function useSeasonState() {
    return useOptionalGameState(
        (state) => state.seasonState,
        defaultSeasonState,
    );
}

/** Blossoms follow the same clock and weather switches as the leaves. */
export function useSpringBlossom(weatherDisabled?: boolean) {
    const spring = useOptionalGameState(
        (state) =>
            state.seasonState.season === 'spring' &&
            !state.weatherVisualizationDisabled,
        false,
    );
    return spring && !weatherDisabled;
}
