export const DAY_NIGHT_CYCLE_DISABLED_STORAGE_KEY =
    'game-day-night-cycle-disabled';
let unsavedDayNightCycleDisabled: boolean | undefined;

export const DAY_NIGHT_CYCLE_DISABLED_CHANGE_EVENT =
    'game-day-night-cycle-disabled-change';

// Normalized midpoint of the day-night cycle, equivalent to noon.
export const ALWAYS_DAY_TIME = 0.5;

export function isDayNightCycleDisabled() {
    if (unsavedDayNightCycleDisabled !== undefined) {
        return unsavedDayNightCycleDisabled;
    }

    try {
        return (
            typeof window !== 'undefined' &&
            window.localStorage.getItem(
                DAY_NIGHT_CYCLE_DISABLED_STORAGE_KEY,
            ) === 'true'
        );
    } catch {
        return false;
    }
}

export function setDayNightCycleDisabled(disabled: boolean) {
    if (typeof window === 'undefined') {
        return;
    }

    try {
        window.localStorage.setItem(
            DAY_NIGHT_CYCLE_DISABLED_STORAGE_KEY,
            String(disabled),
        );
        unsavedDayNightCycleDisabled = undefined;
    } catch {
        unsavedDayNightCycleDisabled = disabled;
    }
    window.dispatchEvent(new Event(DAY_NIGHT_CYCLE_DISABLED_CHANGE_EVENT));
}
