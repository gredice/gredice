import { useEffect, useState, useSyncExternalStore } from 'react';
import {
    DAY_NIGHT_CYCLE_DISABLED_CHANGE_EVENT,
    DAY_NIGHT_CYCLE_DISABLED_STORAGE_KEY,
    isDayNightCycleDisabled,
} from '../utils/dayNightCycle';
import {
    defaultGameLocation,
    getGardenClockTheme,
} from '../utils/gardenClockTheme';
import { gameThemeSource } from './gameThemeSource';
import { startThemeManagerClock } from './themeManagerClock';

function readClockTheme() {
    return getGardenClockTheme(
        Date.now(),
        defaultGameLocation,
        isDayNightCycleDisabled(),
    );
}

/**
 * Follows the mounted garden's sky, with real sunrise/sunset elsewhere.
 * Only the real-clock theme is safe to persist across tabs.
 */
export function useThemeManager(
    readInitialTheme?: () => ReturnType<typeof readClockTheme> | undefined,
) {
    const [clockTheme, setClockTheme] = useState(() => {
        if (typeof window !== 'undefined') {
            return readInitialTheme?.() ?? readClockTheme();
        }
    });
    const sceneTheme = useSyncExternalStore(
        gameThemeSource.subscribe,
        gameThemeSource.getTheme,
        () => undefined,
    );

    useEffect(() => {
        function syncClockTheme() {
            setClockTheme(readClockTheme());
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
