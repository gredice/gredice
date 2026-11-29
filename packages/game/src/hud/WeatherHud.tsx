'use client';

import { Warning } from '@gredice/ui/icons';
import { Popper } from '@gredice/ui/Popper';
import { cx } from '@gredice/ui/utils';
import { useCurrentGarden } from '../hooks/useCurrentGarden';
import { useWeatherForecast } from '../hooks/useWeatherForecast';
import { useWeatherNow } from '../hooks/useWeatherNow';
import {
    GameMedallion,
    gameCardClassName,
    gameCardRuleClassName,
} from '../shared-ui/game-pieces/GamePieces';
import { HudCard } from './components/HudCard';
import { HudClock } from './components/TimeDisplay';
import { WeatherForecastDetails } from './components/weather/WeatherForecastDetails';
import {
    weatherConditionLabels,
    weatherIcons,
} from './components/weather/WeatherIcons';
import { WeatherNowDetails } from './components/weather/WeatherNowDetails';
import styles from './WeatherHud.module.css';

const weatherPopperClassName = cx(
    gameCardClassName,
    'w-fit max-w-[calc(100vw-1rem)] overflow-hidden p-0',
);

export function WeatherHud({ noWeather }: { noWeather?: boolean }) {
    const weatherEnabled = !noWeather;
    const { data: currentGarden } = useCurrentGarden();
    const farmId = currentGarden?.farmId;
    const { data: weatherData } = useWeatherNow(weatherEnabled, farmId);
    const { data: forecastData } = useWeatherForecast(weatherEnabled);
    if (!weatherEnabled) return null;
    // TODO: Add loading indicator
    // TODO: Add error message
    // TODO: Show night icons when it's night for weather
    if (!weatherData && !forecastData) return null;

    const WeatherIcon =
        weatherData?.symbol != null ? weatherIcons[weatherData.symbol] : null;
    const conditionLabel =
        weatherData?.symbol != null
            ? weatherConditionLabels[weatherData.symbol]
            : undefined;
    const hasAlerts = (weatherData?.alerts?.length ?? 0) > 0;
    const temperature =
        weatherData?.measuredTemperature?.toFixed(1) ??
        weatherData?.temperature ??
        '—';
    // Phones show only the temperature chip while there is weather to show.
    const clockClassName = weatherData ? 'hidden md:flex' : 'flex';

    return (
        <HudCard
            open
            position="floating"
            className={cx(styles.card, 'static flex items-center p-0.5 md:p-0')}
        >
            {weatherData && (
                <Popper
                    side="bottom"
                    sideOffset={12}
                    className={weatherPopperClassName}
                    trigger={
                        <button
                            type="button"
                            title="Trenutno vrijeme"
                            className={cx(
                                styles.segment,
                                'flex py-0.5 pr-3 pl-0.5 md:p-1 md:pr-3',
                            )}
                        >
                            <span className="relative shrink-0">
                                <GameMedallion
                                    tone="water"
                                    className={styles.medallion}
                                >
                                    {WeatherIcon ? <WeatherIcon.day /> : null}
                                </GameMedallion>
                                {hasAlerts && (
                                    <span className={styles.alertBadge}>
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
                                    {' °C'}
                                </span>
                            </span>
                        </button>
                    }
                >
                    <WeatherNowDetails farmId={farmId} />
                </Popper>
            )}
            {weatherData && (
                <span
                    aria-hidden
                    className={cx(
                        gameCardRuleClassName,
                        'mx-1 h-8 w-0.5',
                        clockClassName,
                    )}
                />
            )}
            {forecastData ? (
                <Popper
                    side="bottom"
                    sideOffset={12}
                    className={weatherPopperClassName}
                    trigger={
                        <button
                            type="button"
                            title="Prognoza vremena"
                            className={cx(
                                styles.segment,
                                'py-1 pr-3 pl-3',
                                clockClassName,
                            )}
                        >
                            <span className="sr-only">Prognoza vremena: </span>
                            <HudClock />
                        </button>
                    }
                >
                    <WeatherForecastDetails />
                </Popper>
            ) : (
                <HudClock className={cx('px-3 py-1', clockClassName)} />
            )}
        </HudCard>
    );
}
