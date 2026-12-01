import { getVisualNightAmount } from '../scene/visualDayNight';

export function resolveDayNightTheme({
    dayNightCycleDisabled,
    isDaytime,
}: {
    dayNightCycleDisabled: boolean;
    isDaytime: boolean;
}) {
    return dayNightCycleDisabled || isDaytime ? 'light' : 'dark';
}

export function resolveGameDayNightTheme({
    dayNightCycleDisabled,
    timeOfDay,
}: {
    dayNightCycleDisabled: boolean;
    timeOfDay: number;
}) {
    // The sky blends continuously at dawn and dusk. Switch at half night visibility.
    return resolveDayNightTheme({
        dayNightCycleDisabled,
        isDaytime: getVisualNightAmount(timeOfDay) < 0.5,
    });
}
