import { useEffect, useState, useSyncExternalStore } from 'react';
import * as SunCalc from 'suncalc';
import {
    DAY_NIGHT_CYCLE_DISABLED_CHANGE_EVENT,
    DAY_NIGHT_CYCLE_DISABLED_STORAGE_KEY,
    isDayNightCycleDisabled,
} from '../utils/dayNightCycle';
import { defaultGameLocation } from '../utils/timeOfDay';
import { resolveDayNightTheme } from './dayNightTheme';
import { gameThemeSource } from './gameThemeSource';
import { startThemeManagerClock } from './themeManagerClock';

function isDaytime(now: Date): boolean {
    const { lat, lon } = defaultGameLocation;
    const times = SunCalc.getTimes(now, lat, lon);
    const { sunrise, sunset } = times;

    if (sunrise && sunset) {
        return now >= sunrise && now < sunset;
    }

    if (times.alwaysUp) {
        return true;
    }

    if (times.alwaysDown) {
        return false;
    }

    return SunCalc.getPosition(now, lat, lon).altitude >= 0;
}

/**
 * Follows the mounted garden's sky, with real sunrise/sunset elsewhere.
 * Only the real-clock theme is safe to persist across tabs.
 */
export function useThemeManager() {
    // Let next-themes restore the stored theme before the client clock runs.
    const [clockTheme, setClockTheme] =
        useState<ReturnType<typeof resolveDayNightTheme>>();
    const sceneTheme = useSyncExternalStore(
        gameThemeSource.subscribe,
        gameThemeSource.getTheme,
        () => undefined,
    );

    useEffect(() => {
        function syncClockTheme() {
            setClockTheme(
                resolveDayNightTheme({
                    dayNightCycleDisabled: isDayNightCycleDisabled(),
                    isDaytime: isDaytime(new Date()),
                }),
            );
        }

        function syncSharedDayNightSetting(event: StorageEvent) {
            if (
                event.key === DAY_NIGHT_CYCLE_DISABLED_STORAGE_KEY &&
                event.storageArea === window.localStorage
            ) {
                syncClockTheme();
            }
        }

        const stopClock = startThemeManagerClock({
            clearTimeout: (handle) => globalThis.clearTimeout(Number(handle)),
            documentTarget: document,
            now: Date.now,
            setTimeout: (callback, delayMs) =>
                globalThis.setTimeout(callback, delayMs),
            sync: syncClockTheme,
            windowTarget: window,
        });
        window.addEventListener(
            DAY_NIGHT_CYCLE_DISABLED_CHANGE_EVENT,
            syncClockTheme,
        );
        window.addEventListener('storage', syncSharedDayNightSetting);
        return () => {
            stopClock();
            window.removeEventListener(
                DAY_NIGHT_CYCLE_DISABLED_CHANGE_EVENT,
                syncClockTheme,
            );
            window.removeEventListener('storage', syncSharedDayNightSetting);
        };
    }, []);

    return { clockTheme, effectiveTheme: sceneTheme ?? clockTheme };
}
