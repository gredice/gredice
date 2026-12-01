'use client';

import {
    ArrowDown,
    ArrowDownLeft,
    ArrowDownRight,
    ArrowLeft,
    ArrowRight,
    ArrowUp,
    ArrowUpLeft,
    ArrowUpRight,
    Empty,
    Wind,
} from '@gredice/ui/icons';
import { cx } from '@gredice/ui/utils';
import { type FC, useState } from 'react';
import { useWeatherForecast } from '../../../hooks/useWeatherForecast';
import {
    GameMedallion,
    gameChipTabClassName,
} from '../../../shared-ui/game-pieces/GamePieces';
import { RainIcon } from './icons/RainIcon';
import { weatherIcons } from './WeatherIcons';
import { WeatherChipGroup } from './WeatherViewToggle';

export const windDirectionIcons: Record<string, FC> = {
    N: ArrowUp,
    NE: ArrowUpRight,
    E: ArrowRight,
    SE: ArrowDownRight,
    S: ArrowDown,
    SW: ArrowDownLeft,
    W: ArrowLeft,
    NW: ArrowUpLeft,
};

/**
 * Forecast rows: the day, its weather medallion, rain and wind, then the
 * highest and lowest temperature. Today's row sits on a light cream fill.
 */
export function WeatherForecastDays({ limit = 3 }: { limit?: number } = {}) {
    const { data } = useWeatherForecast();
    if (!data) return null;
    const visibleDays = data.slice(0, limit);

    return (
        <ul className="flex flex-col gap-1 p-3">
            {visibleDays.map((day, index) => {
                const WeatherIcon = weatherIcons[day.symbol];
                const WindIcon = day.windDirection
                    ? windDirectionIcons[day.windDirection]
                    : Empty;

                // Write "Danas" for today, name of the day for other days (Ponedjeljak, Utorak, etc.)
                const dateName =
                    index === 0
                        ? 'danas'
                        : new Date(day.date).toLocaleDateString('hr-HR', {
                              weekday: 'long',
                          });

                // Chance of rain is a number between 0 and 1,
                // chance is 100 when there is 10 or more mm of rain
                const rainChance = day.rain > 10 ? 1 : 10 / day.rain;
                const hasRain = day.rain > 0;
                const hasWind = day.windStrength > 0;

                return (
                    <li
                        key={day.date}
                        className={cx(
                            'flex items-center gap-2.5 rounded-[0.875rem] px-2 py-1.5',
                            index === 0 && 'bg-tertiary/25',
                        )}
                        data-weather-forecast-today={
                            index === 0 ? 'true' : undefined
                        }
                    >
                        <GameMedallion tone="water" size="sm">
                            {WeatherIcon ? <WeatherIcon.day /> : null}
                        </GameMedallion>
                        <div className="flex min-w-0 flex-1 flex-col">
                            <span className="truncate text-sm font-extrabold capitalize">
                                {dateName}
                            </span>
                            {(hasRain || hasWind) && (
                                <span className="flex flex-wrap items-center gap-x-2 text-xs font-semibold text-muted-foreground">
                                    {hasRain && (
                                        <span className="flex items-center gap-1">
                                            <RainIcon chance={rainChance} />
                                            <span>{day.rain} mm</span>
                                        </span>
                                    )}
                                    {hasWind && (
                                        <span className="relative flex items-center gap-1">
                                            <Wind className="size-4 opacity-40" />
                                            <span className="flex">
                                                {Array(day.windStrength)
                                                    .fill(0)
                                                    .map((_, i) => (
                                                        <WindIcon
                                                            // biome-ignore lint/suspicious/noArrayIndexKey: Allowed
                                                            key={i}
                                                            className="-ml-1.5 size-4 first:ml-0"
                                                        />
                                                    ))}
                                            </span>
                                        </span>
                                    )}
                                </span>
                            )}
                        </div>
                        <span className="text-sm font-extrabold tabular-nums">
                            {day.maxTemp}°
                        </span>
                        <span className="min-w-7 text-right text-[0.8125rem] font-semibold text-muted-foreground tabular-nums">
                            {day.minTemp}°
                        </span>
                    </li>
                );
            })}
        </ul>
    );
}

/**
 * The forecast view of the weather panel: the next three days, with chips
 * to show every forecast day when there are more.
 */
export function WeatherForecastDetails() {
    // TODO: Add loading indicator
    // TODO: Add error message
    const [showExtendedForecast, setShowExtendedForecast] = useState(false);
    const { data } = useWeatherForecast();
    const hasExtendedForecast = (data?.length ?? 0) > 3;
    const forecastLimit = showExtendedForecast ? (data?.length ?? 3) : 3;

    return (
        <div className="flex flex-col pb-1">
            <WeatherForecastDays limit={forecastLimit} />
            {hasExtendedForecast && (
                <div className="flex justify-center px-3">
                    <WeatherChipGroup legend="Dani prognoze">
                        <button
                            type="button"
                            aria-pressed={!showExtendedForecast}
                            className={gameChipTabClassName}
                            onClick={() => setShowExtendedForecast(false)}
                        >
                            3 dana
                        </button>
                        <button
                            type="button"
                            aria-pressed={showExtendedForecast}
                            className={gameChipTabClassName}
                            onClick={() => setShowExtendedForecast(true)}
                        >
                            Svi dani
                        </button>
                    </WeatherChipGroup>
                </div>
            )}
        </div>
    );
}
