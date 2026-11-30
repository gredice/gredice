'use client';

import { useThemeManager } from '@gredice/game/theme';
import { ThemeProvider, useTheme } from 'next-themes';
import { type PropsWithChildren, useEffect, useRef } from 'react';

const themeStorageKey = 'theme';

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
    const { clockTheme, effectiveTheme } = useThemeManager();

    return (
        <ThemeProvider
            attribute="class"
            defaultTheme="light"
            forcedTheme={effectiveTheme}
            storageKey={themeStorageKey}
        >
            <PersistClockTheme clockTheme={clockTheme} />
            {children}
        </ThemeProvider>
    );
}
