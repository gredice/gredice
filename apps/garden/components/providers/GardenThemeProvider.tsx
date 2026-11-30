'use client';

import { useThemeManager } from '@gredice/game/theme';
import { ThemeProvider, useTheme } from 'next-themes';
import { type PropsWithChildren, useEffect, useRef } from 'react';
import { themeStorageKey } from '../../lib/theme/gardenThemeBootstrap';

function readBootstrapTheme() {
    const theme = document.documentElement.style.colorScheme;
    return theme === 'light' || theme === 'dark' ? theme : undefined;
}

function PersistClockTheme({
    clockTheme,
}: Pick<ReturnType<typeof useThemeManager>, 'clockTheme'>) {
    const { setTheme } = useTheme();
    const lastClockTheme = useRef<typeof clockTheme>(undefined);

    useEffect(() => {
        if (clockTheme === undefined || clockTheme === lastClockTheme.current) {
            return;
        }
        // A storage event can change next-themes' setter without changing the clock.
        lastClockTheme.current = clockTheme;
        try {
            if (window.localStorage.getItem(themeStorageKey) === clockTheme) {
                return;
            }
        } catch {
            return;
        }
        setTheme(clockTheme);
    }, [clockTheme, setTheme]);

    return null;
}

export function GardenThemeProvider({ children }: PropsWithChildren) {
    const { clockTheme, effectiveTheme } = useThemeManager(readBootstrapTheme);

    return (
        <ThemeProvider
            attribute="class"
            defaultTheme="light"
            forcedTheme={effectiveTheme}
            // The head script owns first paint, even if storage writes fail.
            scriptProps={{ type: 'text/plain' }}
            storageKey={themeStorageKey}
        >
            <PersistClockTheme clockTheme={clockTheme} />
            {children}
        </ThemeProvider>
    );
}
