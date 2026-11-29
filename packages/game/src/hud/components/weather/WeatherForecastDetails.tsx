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
import { Link } from '@gredice/ui/Link';
import { cx } from '@gredice/ui/utils';
import Image from 'next/image';
import { type FC, useState } from 'react';
import { useWeatherForecast } from '../../../hooks/useWeatherForecast';
import {
    GameMedallion,
    gameChipTabClassName,
} from '../../../shared-ui/game-pieces/GamePieces';
import { TimeOfDayDetails } from '../TimeOfDayDetails';
import { RainIcon } from './icons/RainIcon';
import { WeatherHistoryPanel } from './WeatherHistoryModal';
import { weatherIcons } from './WeatherIcons';
import { WeatherSuncokretButton } from './WeatherSuncokretButton';
import {
    WeatherChipGroup,
    type WeatherPopoverView,
    WeatherViewToggle,
} from './WeatherViewToggle';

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

export function WeatherForecastDetails() {
    // TODO: Add loading indicator
    // TODO: Add error message
    const [view, setView] = useState<WeatherPopoverView>('weather');
    const [showExtendedForecast, setShowExtendedForecast] = useState(false);
    const { data } = useWeatherForecast();
    const hasExtendedForecast = (data?.length ?? 0) > 3;
    const forecastLimit = showExtendedForecast ? (data?.length ?? 3) : 3;

    return (
        <div
            className={cx(
                'flex max-h-[min(calc(100vh-6rem),44rem)] min-h-0 flex-col overflow-hidden',
                view === 'graph'
                    ? 'w-[min(calc(100vw-2rem),44rem)]'
                    : 'w-[min(calc(100vw-2rem),22rem)]',
            )}
            data-weather-forecast-details="true"
        >
            <div className="flex shrink-0 items-center justify-between gap-2 px-4 pt-3 pb-2">
                <span className="text-[0.9375rem] font-extrabold">
                    {view === 'graph' ? 'Vremenske prilike' : 'Prognoza'}
                </span>
                <div className="flex items-center gap-1.5">
                    {view === 'weather' && hasExtendedForecast && (
                        <WeatherChipGroup legend="Dani prognoze">
                            <button
                                type="button"
                                aria-pressed={!showExtendedForecast}
                                className={gameChipTabClassName}
                                onClick={() => setShowExtendedForecast(false)}
                            >
                                3d
                            </button>
                            <button
                                type="button"
                                aria-pressed={showExtendedForecast}
                                className={gameChipTabClassName}
                                onClick={() => setShowExtendedForecast(true)}
                            >
                                Sve
                            </button>
                        </WeatherChipGroup>
                    )}
                    <WeatherViewToggle value={view} onValueChange={setView} />
                </div>
            </div>
            <TimeOfDayDetails compact className="mx-3 shrink-0" />
            <div
                className="min-h-0 overflow-y-auto overscroll-contain"
                data-weather-forecast-scroll="true"
            >
                {view === 'graph' ? (
                    <WeatherHistoryPanel className="p-3" />
                ) : (
                    <WeatherForecastDays limit={forecastLimit} />
                )}
            </div>
            <div className="shrink-0 px-3 pt-1">
                <WeatherSuncokretButton
                    label="Pitaj Suncokreta o vremenskoj prognozi"
                    view="forecast"
                />
            </div>
            <div className="flex shrink-0 items-center px-4 pt-2 pb-3">
                <Link
                    href={
                        'https://meteo.hr/proizvodi.php?section=podaci&param=xml_korisnici'
                    }
                    target="_blank"
                >
                    <span className="flex items-center gap-1 text-xs font-semibold text-muted-foreground">
                        <span>Izvor podataka</span>
                        <Image
                            className="inline"
                            width={18}
                            height={18}
                            alt="DHMZ logo"
                            src="data:image/svg+xml;base64,PHN2ZyBpZD0ibWV0ZW8tbG9nbyIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIiB2aWV3Qm94PSIwIDAgMzM3LjcgMjk3LjE2Ij48ZGVmcz48c3R5bGU+LmNscy0xe2ZpbGw6I2Y2YjUzYTt9LmNscy0xLC5jbHMtMntmaWxsLXJ1bGU6ZXZlbm9kZDt9LmNscy0ye2ZpbGw6IzAwNTc4YTt9PC9zdHlsZT48L2RlZnM+PHRpdGxlPmxvZ288L3RpdGxlPjxwYXRoIGNsYXNzPSJjbHMtMSIgZD0iTTQ1LDM5Ljg3czM1LjIyLTI3LjU1LDYzLjctMzUuOTJhMTAyLjU5LDEwMi41OSwwLDAsMSw1My40LS44M1pNMTgzLjM0LDE1LDE2MC40OSwyLjI3bC0xNTUsODFMNC40LDg3LjU1LDE4Ny44NCwzMy4zNiwyLjc1LDEzMy40NiwwLDE0MmwxODMuMzMtNTYuNEwyLjUxLDE3NS4xOS44MSwxODEuMDhsMTYxLjM1LTQyLjYxTDYuNDMsMjE2Ljc4bDQuOTMsNi41NEwxNjQsMTgyLjA2LDIzLjIzLDI1Ni42OGw5LjkxLDYuODlMMTU2LjgsMjMzLjMyLDY4LjUxLDI3OS4yczM1LjQzLDExLjg4LDY5LjA2LDQuNjdhMTY0LjQyLDE2NC40MiwwLDAsMCw1OC4xOS0yNS42NmwtODYsMTQuNzNMMjY0LDE4Ny4zM2wtMTkxLDUyLjgsMTgwLjItOTYuMjctNjguODIsMTcuODgtODcuODQsMjIsMTM5LjItNjQuMjUsMzIuNTQtMjQuOTJMODMuNTgsMTQ1Ljg0LDIzNy41MSw2NS41N2wtNi43MS0xMS43NUw5My44LDkzLjIzLDIxMCwzMi41OGwtMTYuODktMTMuM0wxMjIsNDMuNTdaIi8+PHBhdGggY2xhc3M9ImNscy0yIiBkPSJNMTE4LjQxLDQ3LjUzczIzLTIxLjI4LDU4LTMxLDY1Ljc3LS42LDY1Ljc3LS42Wk0yNDEuNjIsMTUuNjQsOTMuOCw5My4yM2wxNzguNi00Ny4zMUw4My41OCwxNDUuODQsMjYyLjQsMTAwbC0xNjUuOCw4My44LDg3Ljg0LTIyLDEzOC4zLTc0LjExLTYtMTEuMzdMMTkzLjY2LDEwOS40MywyOTcuODQsNTMuMjNsLTE5LjA1LTE3TDE5NC43NSw1OGw2OC41LTMyWm05My4zMiwxMDYuNTEtODEuNjksMjEuNzFMNzMuMDUsMjQwLjEzLDI0OCwxOTUsMTAxLjkzLDI3Ny4zNCwyMzYuNDQsMjQ5LjhsLTg3Ljg3LDQzLjUxczQzLjc2LDEzLjgxLDkxLTEwLjkyYzI0Ljg5LTEzLDc5LjMzLTU4Ljc1LDc5LjMzLTU4Ljc1bDQuNjQtNy44Mi0xNTMuNCw0MEwzMzcuNywxNjcuNjZsLS40LTUuN0wxOTcuMDcsMTk5LjE1LDMzNS44LDEyNy45M1oiLz48L3N2Zz4="
                        />
                        <span>DHMZ</span>
                    </span>
                </Link>
            </div>
        </div>
    );
}
