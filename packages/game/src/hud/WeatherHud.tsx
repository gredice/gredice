'use client';

import { Warning } from '@gredice/ui/icons';
import { Popper } from '@gredice/ui/Popper';
import { cx } from '@gredice/ui/utils';
import { useEffect, useState } from 'react';
import { useGameSceneDetails } from '../GameSceneDetailContext';
import { useCurrentGarden } from '../hooks/useCurrentGarden';
import { useWeatherForecast } from '../hooks/useWeatherForecast';
import { useWeatherNow } from '../hooks/useWeatherNow';
import { gamePopClassName } from '../shared-ui/game-motion';
import {
    GameMedallion,
    gameCardClassName,
} from '../shared-ui/game-pieces/GamePieces';
import { HudCard } from './components/HudCard';
import { WeatherDetails } from './components/weather/WeatherDetails';
import {
    weatherConditionLabels,
    weatherIcons,
} from './components/weather/WeatherIcons';
import type { WeatherPopoverView } from './components/weather/WeatherViewToggle';
import styles from './WeatherHud.module.css';

const weatherPopperClassName = cx(
    gameCardClassName,
    styles.panel,
    'w-fit max-w-[calc(100vw-1rem)] p-0',
);

/** Opens the weather panel, e.g. from a tutorial task. */
export const WEATHER_HUD_OPEN_EVENT = 'gredice:weather-hud-open';

/** Opens the weather panel of the HUD on the given view. */
export function openWeatherHud(view: WeatherPopoverView = 'current') {
    window.dispatchEvent(
        new CustomEvent(WEATHER_HUD_OPEN_EVENT, { detail: view }),
    );
}

function isWeatherPopoverView(value: unknown): value is WeatherPopoverView {
    return value === 'current' || value === 'forecast' || value === 'graph';
}

export function WeatherHud({ noWeather }: { noWeather?: boolean }) {
    const weatherEnabled = !noWeather;
    const { data: currentGarden } = useCurrentGarden();
    const { layoutFarm } = useGameSceneDetails();
    const farmId = layoutFarm?.id ?? currentGarden?.farmId;
    const { data: weatherData } = useWeatherNow(weatherEnabled, farmId);
    const { data: forecastData } = useWeatherForecast(weatherEnabled);
    const [open, setOpen] = useState(false);
    const [view, setView] = useState<WeatherPopoverView>('current');

    useEffect(() => {
        function handleOpen(event: Event) {
            const requestedView =
                event instanceof CustomEvent &&
                isWeatherPopoverView(event.detail)
                    ? event.detail
                    : 'current';
            setView(requestedView);
            setOpen(true);
        }

        window.addEventListener(WEATHER_HUD_OPEN_EVENT, handleOpen);
        return () =>
            window.removeEventListener(WEATHER_HUD_OPEN_EVENT, handleOpen);
    }, []);

    if (!weatherEnabled) return null;
    // TODO: Add loading indicator
    // TODO: Add error message
    // TODO: Show night icons when it's night for weather
    if (!weatherData && !forecastData) return null;

    // Without the weather now, the chip shows today's forecast instead.
    const today = weatherData ? undefined : forecastData?.[0];
    const symbol = weatherData?.symbol ?? today?.symbol;
    const WeatherIcon = symbol != null ? weatherIcons[symbol] : null;
    const conditionLabel = weatherData
        ? weatherData.symbol != null
            ? weatherConditionLabels[weatherData.symbol]
            : undefined
        : 'Prognoza';
    const hasAlerts = (weatherData?.alerts?.length ?? 0) > 0;
    const temperature = weatherData
        ? `${weatherData.measuredTemperature?.toFixed(1) ?? weatherData.temperature ?? '—'} °C`
        : today
          ? `${today.maxTemp}° / ${today.minTemp}°`
          : '—';

    function handleOpenChange(nextOpen: boolean) {
        setOpen(nextOpen);
        // The chip opens the panel on the weather now. The view is reset
        // here and not on close, so the panel keeps what it shows while it
        // shrinks away. `openWeatherHud` picks its own view.
        if (nextOpen) setView('current');
    }

    return (
        <HudCard
            open
            position="floating"
            className={cx(styles.card, 'static flex items-center p-0.5 md:p-0')}
        >
            <Popper
                open={open}
                onOpenChange={handleOpenChange}
                align="end"
                alignOffset={0}
                side="bottom"
                sideOffset={12}
                positionerClassName="pointer-events-none"
                className={weatherPopperClassName}
                trigger={
                    <button
                        type="button"
                        title="Vrijeme"
                        className={cx(
                            styles.segment,
                            'flex py-0.5 pr-3 pl-0.5 md:p-1 md:pr-3',
                        )}
                    >
                        <span className="sr-only">Vrijeme: </span>
                        <span className="relative shrink-0">
                            <GameMedallion
                                tone="water"
                                className={styles.medallion}
                            >
                                {WeatherIcon ? (
                                    <WeatherIcon.day
                                        className={styles.weatherArt}
                                    />
                                ) : null}
                            </GameMedallion>
                            {hasAlerts && (
                                <span
                                    className={cx(
                                        styles.alertBadge,
                                        gamePopClassName,
                                    )}
                                >
                                    <Warning
                                        aria-hidden
                                        className="size-3 shrink-0"
                                    />
                                    <span className="sr-only">
                                        Vremensko upozorenje
                                    </span>
                                </span>
                            )}
                        </span>
                        <span className="flex min-w-0 flex-col">
                            {conditionLabel && (
                                <span className="hidden max-w-[9.5rem] truncate text-base font-extrabold leading-5 md:block">
                                    {conditionLabel}
                                </span>
                            )}
                            <span
                                className={cx(
                                    'whitespace-nowrap text-base font-extrabold leading-5 tabular-nums',
                                    conditionLabel &&
                                        'md:font-semibold md:text-muted-foreground md:text-xs md:leading-4',
                                )}
                            >
                                {temperature}
                            </span>
                        </span>
                    </button>
                }
            >
                <WeatherDetails
                    farmId={farmId}
                    view={view}
                    onViewChange={setView}
                />
            </Popper>
        </HudCard>
    );
}
