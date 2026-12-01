import {
    DAY_NIGHT_CYCLE_DISABLED_STORAGE_KEY,
    defaultGameLocation,
    getGardenClockTheme,
} from '@gredice/game/theme-clock';

export const themeStorageKey = 'theme';

function applyGardenTheme(
    resolveTheme: typeof getGardenClockTheme,
    location: typeof defaultGameLocation,
    dayNightStorageKey: string,
    storageKey: string,
) {
    let alwaysDay = false;
    try {
        alwaysDay = localStorage.getItem(dayNightStorageKey) === 'true';
    } catch {
        // Without storage, follow the current sun position.
    }

    const theme = resolveTheme(Date.now(), location, alwaysDay);
    const root = document.documentElement;
    root.classList.remove('light', 'dark');
    root.classList.add(theme);
    root.style.colorScheme = theme;

    try {
        if (localStorage.getItem(storageKey) !== theme) {
            localStorage.setItem(storageKey, theme);
        }
    } catch {
        // The document theme also works when storage writes fail.
    }
}

export function getGardenThemeBootstrapScript() {
    const args = [
        defaultGameLocation,
        DAY_NIGHT_CYCLE_DISABLED_STORAGE_KEY,
        themeStorageKey,
    ];
    return `(${applyGardenTheme.toString()})(${getGardenClockTheme.toString()}, ...${JSON.stringify(args)});`;
}
