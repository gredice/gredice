'use client';

import { CalendarDatePicker } from '@gredice/ui/CalendarDatePicker';
import { Collapse } from '@gredice/ui/Collapse';
import { GameCalendarIcon } from '@gredice/ui/GameIcons';
import {
    Cloud,
    Custom,
    Droplets,
    Lightning,
    Moon,
    Reset,
    Snowflake,
    Sun,
    Wind,
} from '@gredice/ui/icons';
import { Popper } from '@gredice/ui/Popper';
import { Row } from '@gredice/ui/Row';
import { Slider } from '@gredice/ui/Slider';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import { cx } from '@gredice/ui/utils';
import { useCallback, useEffect, useState } from 'react';
import { useControlledSandbox } from '../controlledSandbox';
import { useGameSceneDetails } from '../GameSceneDetailContext';
import { useLiveTime } from '../hooks/useLiveTime';
import { useGamePresence } from '../shared-ui/game-motion';
import {
    GameMedallion,
    gameCandyClassName,
    gameCardClassName,
    gameCardRuleClassName,
    gameChipTabClassName,
} from '../shared-ui/game-pieces/GamePieces';
import { type GameState, useGameState } from '../useGameState';
import { clampTimeOfDay, createDateForGameTimeOfDay } from '../utils/timeOfDay';
import { HudCard } from './components/HudCard';
import { HudClock } from './components/TimeDisplay';
import { TimeOfDayVisualization } from './components/TimeOfDayVisualization';
import { weatherIcons } from './components/weather/WeatherIcons';
import styles from './WeatherHud.module.css';

type SandboxWeather = NonNullable<GameState['weather']>;

const sandboxWeatherDefaults = {
    cloudy: 0,
    rainy: 0,
    snowy: 0,
    foggy: 0,
    thundery: 0,
    windSpeed: 0,
    windDirection: 0,
    snowAccumulation: 0,
} satisfies SandboxWeather;

const weatherPresets = [
    {
        label: 'Vedro',
        symbol: 1,
        weather: sandboxWeatherDefaults,
    },
    {
        label: 'Kiša',
        symbol: 27,
        weather: {
            cloudy: 0.75,
            rainy: 0.8,
            snowy: 0,
            foggy: 0.12,
            thundery: 0,
            windSpeed: 1,
            windDirection: 0,
            snowAccumulation: 0,
        },
    },
    {
        label: 'Snijeg',
        symbol: 37,
        weather: {
            cloudy: 0.8,
            rainy: 0,
            snowy: 1,
            foggy: 0.1,
            thundery: 0,
            windSpeed: 1,
            windDirection: 0,
            snowAccumulation: 30,
        },
    },
    {
        label: 'Magla',
        symbol: 10,
        weather: {
            cloudy: 0.5,
            rainy: 0,
            snowy: 0,
            foggy: 0.85,
            thundery: 0,
            windSpeed: 0,
            windDirection: 0,
            snowAccumulation: 0,
        },
    },
    {
        label: 'Oluja',
        symbol: 31,
        weather: {
            cloudy: 1,
            rainy: 1,
            snowy: 0,
            foggy: 0.25,
            thundery: 1,
            windSpeed: 3,
            windDirection: 0,
            snowAccumulation: 0,
        },
    },
] as const;

const popperClassName = cx(
    gameCardClassName,
    'w-[22rem] max-w-[calc(100vw-1rem)] overflow-hidden p-0',
);

/** Composed weather artwork for a provider symbol, as in the weather HUD. */
function WeatherArtwork({
    className,
    symbol,
}: {
    className?: string;
    symbol: number;
}) {
    const Icon = weatherIcons[symbol];
    return Icon ? <Icon.day aria-hidden className={className} /> : null;
}

function formatPercent(value: number) {
    return `${Math.round(clampTimeOfDay(value) * 100)}%`;
}

function formatWholeNumber(value: number) {
    return Math.round(value).toString();
}

function formatCentimeters(value: number) {
    return `${Math.round(value)} cm`;
}

function formatDateInputValue(date: Date) {
    const year = date.getFullYear().toString().padStart(4, '0');
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    const day = date.getDate().toString().padStart(2, '0');
    return `${year}-${month}-${day}`;
}

function parseDateInputValue(value: string, referenceDate: Date) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/u.exec(value);
    if (!match) {
        return null;
    }

    const [, yearValue, monthValue, dayValue] = match;
    const year = Number(yearValue);
    const month = Number(monthValue);
    const day = Number(dayValue);
    if (
        !Number.isFinite(year) ||
        !Number.isFinite(month) ||
        !Number.isFinite(day)
    ) {
        return null;
    }

    const nextDate = new Date(referenceDate);
    nextDate.setFullYear(year, month - 1, day);
    return nextDate;
}

function formatTime(date: Date) {
    return date.toLocaleTimeString('hr-HR', {
        hour: '2-digit',
        minute: '2-digit',
    });
}

function formatShortDate(date: Date) {
    return date.toLocaleDateString('hr-HR', {
        day: '2-digit',
        month: '2-digit',
    });
}

function isPresetActive(
    weather: SandboxWeather,
    presetWeather: SandboxWeather,
) {
    return (
        weather.cloudy === presetWeather.cloudy &&
        weather.rainy === presetWeather.rainy &&
        weather.snowy === presetWeather.snowy &&
        weather.foggy === presetWeather.foggy &&
        weather.thundery === presetWeather.thundery &&
        weather.windSpeed === presetWeather.windSpeed &&
        weather.snowAccumulation === presetWeather.snowAccumulation
    );
}

function weatherLabel(weather: SandboxWeather) {
    if ((weather.thundery ?? 0) > 0.05) {
        return 'Oluja';
    }

    if (weather.snowy > 0.05) {
        return 'Snijeg';
    }

    if (weather.rainy > 0.05) {
        return 'Kiša';
    }

    if (weather.foggy > 0.05) {
        return 'Magla';
    }

    if (weather.cloudy > 0.2) {
        return 'Oblačno';
    }

    return 'Vedro';
}

/** The provider weather symbol whose artwork matches the sandbox weather. */
function weatherSymbol(weather: SandboxWeather) {
    if ((weather.thundery ?? 0) > 0.05) {
        return 31;
    }

    if (weather.snowy > 0.05 || (weather.snowAccumulation ?? 0) > 0) {
        return 37;
    }

    if (weather.rainy > 0.05) {
        return 27;
    }

    if (weather.foggy > 0.05) {
        return 10;
    }

    if (weather.cloudy > 0.2) {
        return 5;
    }

    return 1;
}

function WeatherSliderLabel({
    icon: Icon,
    label,
    value,
}: {
    icon: typeof Cloud;
    label: string;
    value: string;
}) {
    return (
        <span className="flex w-full items-center justify-between gap-3">
            <span className="inline-flex min-w-0 items-center gap-2">
                <Icon className="size-4 shrink-0 text-muted-foreground" />
                <span className="truncate">{label}</span>
            </span>
            <span className="shrink-0 text-right tabular-nums text-muted-foreground">
                {value}
            </span>
        </span>
    );
}

const customWeatherFoldMs = 200;

export function SandboxEnvironmentHud({
    allowLiveWeather = false,
}: {
    allowLiveWeather?: boolean;
} = {}) {
    const currentTime = useLiveTime();
    const details = useGameSceneDetails();
    const layoutFarm = useControlledSandbox()?.farm ?? details.layoutFarm;
    const [customWeatherControlsOpen, setCustomWeatherControlsOpen] =
        useState(false);
    const weatherOverride = useGameState((state) => state.weather);
    const setWeather = useGameState((state) => state.setWeather);
    const setWeatherVisualizationDisabled = useGameState(
        (state) => state.setWeatherVisualizationDisabled,
    );
    const timeOfDay = useGameState((state) => state.timeOfDay);
    const setFreezeTime = useGameState((state) => state.setFreezeTime);
    const setSceneDate = useGameState((state) => state.setSceneDate);
    const setDayNightCycleDisabled = useGameState(
        (state) => state.setDayNightCycleDisabled,
    );

    const live = allowLiveWeather && !weatherOverride;
    const weather = {
        ...sandboxWeatherDefaults,
        ...(weatherOverride ?? {}),
    };
    const currentWeatherSymbol = weatherSymbol(weather);
    const activeWeatherPreset = weatherPresets.find((preset) =>
        isPresetActive(weather, preset.weather),
    );
    const customWeatherSelected =
        customWeatherControlsOpen || !activeWeatherPreset;
    // The sliders stay while they fold away, then leave.
    const customWeatherFold = useGamePresence(
        customWeatherSelected,
        customWeatherFoldMs,
    );

    useEffect(() => {
        if (allowLiveWeather || weatherOverride) {
            return;
        }

        setWeatherVisualizationDisabled(false);
        setWeather(sandboxWeatherDefaults);
    }, [
        allowLiveWeather,
        setWeather,
        setWeatherVisualizationDisabled,
        weatherOverride,
    ]);

    const updateWeather = (nextWeather: Partial<SandboxWeather>) => {
        setWeatherVisualizationDisabled(false);
        setWeather({
            ...sandboxWeatherDefaults,
            ...weather,
            ...nextWeather,
        });
    };

    const updateTimeOfDay = useCallback(
        (nextTimeOfDay: number) => {
            setDayNightCycleDisabled(false);
            setFreezeTime(
                createDateForGameTimeOfDay(
                    currentTime,
                    nextTimeOfDay,
                    layoutFarm,
                ),
            );
        },
        [currentTime, layoutFarm, setDayNightCycleDisabled, setFreezeTime],
    );

    const updateDate = (dateValue: string) => {
        const nextDate = parseDateInputValue(dateValue, currentTime);
        if (!nextDate) {
            return;
        }

        // The scene date moves while the clock stays where it is, so scrubbing
        // through the year does not drag the sun back to the old time of day.
        setDayNightCycleDisabled(false);
        setSceneDate(nextDate);
    };

    const resetTime = () => {
        setDayNightCycleDisabled(false);
        setFreezeTime(null);
    };

    return (
        <HudCard
            data-sandbox-environment-hud="true"
            open
            position="floating"
            className={cx(styles.card, 'static flex items-center p-0.5 md:p-0')}
        >
            <Popper
                side="bottom"
                sideOffset={12}
                className={cx(
                    popperClassName,
                    allowLiveWeather &&
                        'max-h-[min(70dvh,var(--available-height))] overflow-y-auto! overscroll-contain',
                )}
                trigger={
                    <button
                        type="button"
                        title={
                            allowLiveWeather
                                ? 'Prikaz vremena'
                                : 'Uvjeti u vrtu'
                        }
                        aria-label={
                            allowLiveWeather
                                ? live
                                    ? 'Prikaz vremena'
                                    : `Prikaz vremena · ${weatherLabel(weather)}`
                                : undefined
                        }
                        className={cx(
                            styles.segment,
                            'flex p-0.5 md:p-1 md:pr-3',
                        )}
                    >
                        <GameMedallion
                            tone="water"
                            className={styles.medallion}
                        >
                            {live ? (
                                <Custom className="size-6" />
                            ) : (
                                <WeatherArtwork symbol={currentWeatherSymbol} />
                            )}
                        </GameMedallion>
                        <span className="hidden text-base font-extrabold leading-5 md:inline">
                            {live ? 'Prikaz' : weatherLabel(weather)}
                            {allowLiveWeather && !live && (
                                <span className="block text-xs font-semibold leading-4 text-muted-foreground">
                                    Pregled
                                </span>
                            )}
                        </span>
                    </button>
                }
            >
                <Stack>
                    <div className="px-4 pt-3 pb-2">
                        <span className="text-[0.9375rem] font-extrabold">
                            {allowLiveWeather
                                ? 'Prikaz vremena na farmi'
                                : 'Uvjeti'}
                        </span>
                    </div>
                    <div className="px-4 pt-1 pb-4">
                        <div className="flex flex-wrap gap-1.5">
                            {allowLiveWeather && (
                                <button
                                    type="button"
                                    className={gameChipTabClassName}
                                    aria-pressed={
                                        live && !customWeatherSelected
                                    }
                                    onClick={() => {
                                        setCustomWeatherControlsOpen(false);
                                        setWeather(undefined);
                                    }}
                                >
                                    <Reset className="size-4" /> Uživo
                                </button>
                            )}
                            {weatherPresets.map((preset) => {
                                const active =
                                    !live &&
                                    !customWeatherSelected &&
                                    activeWeatherPreset?.label === preset.label;
                                return (
                                    <button
                                        key={preset.label}
                                        type="button"
                                        aria-pressed={active}
                                        className={gameChipTabClassName}
                                        onClick={() => {
                                            setCustomWeatherControlsOpen(false);
                                            updateWeather(preset.weather);
                                        }}
                                    >
                                        <WeatherArtwork
                                            symbol={preset.symbol}
                                            className="size-6 shrink-0"
                                        />
                                        {preset.label}
                                    </button>
                                );
                            })}
                            <button
                                type="button"
                                aria-pressed={customWeatherSelected}
                                className={gameChipTabClassName}
                                onClick={() =>
                                    setCustomWeatherControlsOpen(true)
                                }
                            >
                                <Custom className="size-4 shrink-0" />
                                Prilagođeno
                            </button>
                        </div>
                        {allowLiveWeather && (
                            <p className="text-sm text-muted-foreground">
                                Promjene vrijede samo za ovaj prikaz. Prognoza
                                ostaje stvarna.
                            </p>
                        )}
                        {/* The sliders unfold under the chips. The pop-up
                            hangs from its chip, so while its height eases
                            it keeps its place. */}
                        <Collapse
                            appear={customWeatherSelected}
                            duration={customWeatherFoldMs}
                        >
                            {customWeatherFold.present ? (
                                <Stack
                                    className="pt-4"
                                    inert={!customWeatherSelected || undefined}
                                    spacing={3}
                                >
                                    <Slider
                                        aria-label="Oblaci"
                                        label={
                                            <WeatherSliderLabel
                                                icon={Cloud}
                                                label="Oblaci"
                                                value={formatPercent(
                                                    weather.cloudy,
                                                )}
                                            />
                                        }
                                        min={0}
                                        max={1}
                                        step={0.01}
                                        value={[weather.cloudy]}
                                        onValueChange={([nextValue]) => {
                                            if (typeof nextValue === 'number') {
                                                updateWeather({
                                                    cloudy: clampTimeOfDay(
                                                        nextValue,
                                                    ),
                                                });
                                            }
                                        }}
                                    />
                                    <Slider
                                        aria-label="Kiša"
                                        label={
                                            <WeatherSliderLabel
                                                icon={Droplets}
                                                label="Kiša"
                                                value={formatPercent(
                                                    weather.rainy,
                                                )}
                                            />
                                        }
                                        min={0}
                                        max={1}
                                        step={0.01}
                                        value={[weather.rainy]}
                                        onValueChange={([nextValue]) => {
                                            if (typeof nextValue === 'number') {
                                                updateWeather({
                                                    rainy: clampTimeOfDay(
                                                        nextValue,
                                                    ),
                                                });
                                            }
                                        }}
                                    />
                                    <Slider
                                        aria-label="Snijeg"
                                        label={
                                            <WeatherSliderLabel
                                                icon={Snowflake}
                                                label="Snijeg"
                                                value={formatPercent(
                                                    weather.snowy,
                                                )}
                                            />
                                        }
                                        min={0}
                                        max={1}
                                        step={0.01}
                                        value={[weather.snowy]}
                                        onValueChange={([nextValue]) => {
                                            if (typeof nextValue === 'number') {
                                                updateWeather({
                                                    snowy: clampTimeOfDay(
                                                        nextValue,
                                                    ),
                                                });
                                            }
                                        }}
                                    />
                                    <Slider
                                        aria-label="Magla"
                                        label={
                                            <WeatherSliderLabel
                                                icon={Cloud}
                                                label="Magla"
                                                value={formatPercent(
                                                    weather.foggy,
                                                )}
                                            />
                                        }
                                        min={0}
                                        max={1}
                                        step={0.01}
                                        value={[weather.foggy]}
                                        onValueChange={([nextValue]) => {
                                            if (typeof nextValue === 'number') {
                                                updateWeather({
                                                    foggy: clampTimeOfDay(
                                                        nextValue,
                                                    ),
                                                });
                                            }
                                        }}
                                    />
                                    <Slider
                                        aria-label="Oluja"
                                        label={
                                            <WeatherSliderLabel
                                                icon={Lightning}
                                                label="Oluja"
                                                value={formatPercent(
                                                    weather.thundery ?? 0,
                                                )}
                                            />
                                        }
                                        min={0}
                                        max={1}
                                        step={0.01}
                                        value={[weather.thundery ?? 0]}
                                        onValueChange={([nextValue]) => {
                                            if (typeof nextValue === 'number') {
                                                updateWeather({
                                                    thundery:
                                                        clampTimeOfDay(
                                                            nextValue,
                                                        ),
                                                });
                                            }
                                        }}
                                    />
                                    <Slider
                                        aria-label="Vjetar"
                                        label={
                                            <WeatherSliderLabel
                                                icon={Wind}
                                                label="Vjetar"
                                                value={formatWholeNumber(
                                                    weather.windSpeed ?? 0,
                                                )}
                                            />
                                        }
                                        min={0}
                                        max={3}
                                        step={1}
                                        value={[weather.windSpeed ?? 0]}
                                        onValueChange={([nextValue]) => {
                                            if (typeof nextValue === 'number') {
                                                updateWeather({
                                                    windSpeed: Math.min(
                                                        3,
                                                        Math.max(0, nextValue),
                                                    ),
                                                });
                                            }
                                        }}
                                    />
                                    <Slider
                                        aria-label="Snježni pokrov"
                                        label={
                                            <WeatherSliderLabel
                                                icon={Snowflake}
                                                label="Snježni pokrov"
                                                value={formatCentimeters(
                                                    weather.snowAccumulation ??
                                                        0,
                                                )}
                                            />
                                        }
                                        min={0}
                                        max={50}
                                        step={1}
                                        value={[weather.snowAccumulation ?? 0]}
                                        onValueChange={([nextValue]) => {
                                            if (typeof nextValue === 'number') {
                                                updateWeather({
                                                    snowAccumulation: Math.min(
                                                        50,
                                                        Math.max(0, nextValue),
                                                    ),
                                                });
                                            }
                                        }}
                                    />
                                </Stack>
                            ) : null}
                        </Collapse>
                    </div>
                </Stack>
            </Popper>
            <span
                aria-hidden
                className={cx(gameCardRuleClassName, 'mx-1 h-8 w-0.5')}
            />
            <Popper
                side="bottom"
                sideOffset={12}
                className={cx(
                    popperClassName,
                    allowLiveWeather &&
                        'max-h-[min(70dvh,var(--available-height))] overflow-y-auto! overscroll-contain',
                )}
                trigger={
                    <button
                        type="button"
                        title="Doba dana"
                        className={cx(
                            styles.segment,
                            'flex py-1 pr-3 pl-2 md:pl-3',
                        )}
                    >
                        <HudClock hidePhaseOnPhone />
                    </button>
                }
            >
                <Stack>
                    <Row
                        className="px-4 pt-3 pb-2"
                        justifyContent="space-between"
                    >
                        <span className="text-[0.9375rem] font-extrabold">
                            Vrijeme
                        </span>
                        <button
                            type="button"
                            aria-label="Vrati na sada"
                            title="Vrati na sada"
                            data-tone="cream"
                            className={gameCandyClassName(
                                'grid size-8 place-items-center',
                            )}
                            onClick={resetTime}
                        >
                            <Reset className="size-4" />
                        </button>
                    </Row>
                    <Stack spacing={4} className="px-4 pt-1 pb-4">
                        <TimeOfDayVisualization
                            data-sandbox-time-visualization="true"
                            interactive
                            onChange={updateTimeOfDay}
                            timeOfDay={timeOfDay}
                        />
                        <Row justifyContent="space-between">
                            <Typography
                                level="body2"
                                className={cx(
                                    'inline-flex items-center gap-1 font-extrabold tabular-nums',
                                    timeOfDay >= 0.2 && timeOfDay <= 0.8
                                        ? 'text-amber-700 dark:text-amber-300'
                                        : 'text-blue-700 dark:text-blue-300',
                                )}
                            >
                                {timeOfDay >= 0.2 && timeOfDay <= 0.8 ? (
                                    <Sun className="size-4" />
                                ) : (
                                    <Moon className="size-4" />
                                )}
                                {formatTime(currentTime)}
                            </Typography>
                            <CalendarDatePicker
                                align="end"
                                onValueChange={updateDate}
                                side="bottom"
                                trigger={
                                    <button
                                        aria-label={`Promijeni datum ${formatShortDate(currentTime)}`}
                                        className={cx(
                                            gameChipTabClassName,
                                            'tabular-nums',
                                        )}
                                        title="Promijeni datum"
                                        type="button"
                                    >
                                        <GameCalendarIcon
                                            aria-hidden
                                            className="size-5 shrink-0"
                                        />
                                        {formatShortDate(currentTime)}
                                    </button>
                                }
                                value={formatDateInputValue(currentTime)}
                            />
                        </Row>
                    </Stack>
                </Stack>
            </Popper>
        </HudCard>
    );
}
