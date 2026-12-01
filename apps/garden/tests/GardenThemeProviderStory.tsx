import { useTheme } from 'next-themes';
import { useEffect } from 'react';
import { gameThemeSource } from '../../../packages/game/src/hooks/gameThemeSource';
import { GardenThemeProvider } from '../components/providers/GardenThemeProvider';

function ThemeScene({ timeOfDay }: { timeOfDay: number }) {
    const { resolvedTheme } = useTheme();
    useEffect(
        () =>
            gameThemeSource.register('foreground', {
                getState: () => ({
                    timeOfDay,
                    dayNightCycleDisabled: false,
                }),
                subscribe: () => () => {},
            }),
        [timeOfDay],
    );
    return <span data-testid="stored-theme">{resolvedTheme}</span>;
}

export function GardenThemeProviderStory({
    timeOfDay = 0.95,
}: {
    timeOfDay?: number;
}) {
    return (
        <GardenThemeProvider>
            <ThemeScene timeOfDay={timeOfDay} />
        </GardenThemeProvider>
    );
}
