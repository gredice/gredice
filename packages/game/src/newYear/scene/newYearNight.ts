import type { GameBackgroundPaletteKey } from '../../scene/backgroundPalettes';
import type { GameState, GameStateStore } from '../../useGameState';
import {
    createDateForGameTimeOfDay,
    getGameTimeOfDay,
} from '../../utils/timeOfDay';

/** Full night, well after the last of the dusk. */
const showTimeOfDay = 0.93;
const nightStartsAt = 0.88;
/** The palette with the violet night the bursts are coloured for. */
const showPalette = 'current';

/** The same calendar day, so plants and seasons do not change. */
function createShowNight(day: Date, location: GameState['timeLocation']) {
    const night = createDateForGameTimeOfDay(day, showTimeOfDay, location);
    // The garden's evening falls on the next morning of a device that is set
    // to a far time zone. The device's midnight is dark in every one.
    return getGameTimeOfDay(location, night) < nightStartsAt
        ? createDateForGameTimeOfDay(day, 0, location)
        : night;
}

/**
 * Turns the garden's evening into a clear night for the show and returns the
 * way back. Nothing here is saved as the player's setting: the day and night
 * switch has a setter that writes to storage, so the store is set directly.
 */
export function startNewYearNight(
    store: GameStateStore,
    {
        readGardenPalette,
        snowAccumulation,
    }: {
        /**
         * The palette of the garden on screen, once that is another garden or
         * got another sky than the show started with. That sky then stays.
         */
        readGardenPalette?: () => GameBackgroundPaletteKey | null | undefined;
        /** Lying snow stays; without it the live weather decides. */
        snowAccumulation?: number;
    } = {},
) {
    const before = store.getState();
    const { backgroundPaletteKey, dayNightCycleDisabled, freezeTime } = before;
    const previousWeather = before.weather;
    const weather: GameState['weather'] = {
        cloudy: 0,
        foggy: 0,
        rainy: 0,
        snowy: 0,
        thundery: 0,
        windSpeed: 0.3,
        snowAccumulation: previousWeather?.snowAccumulation ?? snowAccumulation,
    };
    const night = createShowNight(
        freezeTime ?? new Date(),
        before.timeLocation,
    );
    store.setState({ dayNightCycleDisabled: false });
    before.setBackgroundPaletteKey(showPalette);
    before.setWeather(weather);
    before.setFreezeTime(night);

    let over = false;
    return () => {
        if (over) return;
        over = true;
        const now = store.getState();
        store.setState({ dayNightCycleDisabled });
        // A garden switch may already have set its own sky and weather.
        const gardenPalette = readGardenPalette?.();
        if (gardenPalette) now.setBackgroundPaletteKey(gardenPalette);
        else if (now.backgroundPaletteKey === showPalette) {
            now.setBackgroundPaletteKey(backgroundPaletteKey);
        }
        if (now.weather === weather) now.setWeather(previousWeather);
        // Last: it works out the time of day from everything above.
        if (now.freezeTime === night) now.setFreezeTime(freezeTime ?? null);
        else now.syncTimeOfDay();
    };
}
