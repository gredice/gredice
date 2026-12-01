'use client';

import { cx } from '@gredice/ui/utils';
import { useCallback } from 'react';
import { useGameFlags } from '../../GameFlagsContext';
import { useLiveTime } from '../../hooks/useLiveTime';
import { useGameState } from '../../useGameState';
import { createDateForGameTimeOfDay } from '../../utils/timeOfDay';
import { TimeOfDayVisualization } from './TimeOfDayVisualization';

export function TimeOfDayDetails({
    className,
    compact = false,
}: {
    className?: string;
    compact?: boolean;
}) {
    const { enableDebugHudFlag = false } = useGameFlags();
    const currentTime = useLiveTime();
    const timeOfDay = useGameState((state) => state.timeOfDay);
    const sunrise = useGameState((state) => state.sunriseTime);
    const sunset = useGameState((state) => state.sunsetTime);
    const setFreezeTime = useGameState((state) => state.setFreezeTime);
    const setDayNightCycleDisabled = useGameState(
        (state) => state.setDayNightCycleDisabled,
    );

    const isDaytime = timeOfDay >= 0.2 && timeOfDay <= 0.8;
    const updateTimeOfDay = useCallback(
        (nextTimeOfDay: number) => {
            setDayNightCycleDisabled(false);
            setFreezeTime(
                createDateForGameTimeOfDay(currentTime, nextTimeOfDay),
            );
        },
        [currentTime, setDayNightCycleDisabled, setFreezeTime],
    );

    return (
        <div
            className={cx(
                'flex min-w-0 flex-col gap-0.5',
                // Compact, it is a band across the whole panel, edge to edge.
                compact ? 'overflow-hidden bg-tertiary/20 pb-2' : 'px-4 py-3',
                className,
            )}
            data-time-of-day-details="true"
        >
            <TimeOfDayVisualization
                className={compact ? 'mb-1 rounded-none' : 'mb-2'}
                compact={compact}
                interactive={enableDebugHudFlag}
                onChange={updateTimeOfDay}
                timeOfDay={timeOfDay}
            />
            <div
                className={cx(
                    'flex items-center justify-between gap-3',
                    compact && 'px-4',
                )}
            >
                <span className="whitespace-nowrap text-xs font-semibold text-muted-foreground tabular-nums">
                    {(isDaytime ? sunrise : sunset)?.toLocaleTimeString(
                        'hr-HR',
                        { hour: '2-digit', minute: '2-digit' },
                    )}
                </span>
                <span className="min-w-0 whitespace-nowrap text-center text-base font-extrabold tabular-nums">
                    {currentTime?.toLocaleTimeString('hr-HR', {
                        hour: '2-digit',
                        minute: '2-digit',
                    })}
                </span>
                <span className="whitespace-nowrap text-xs font-semibold text-muted-foreground tabular-nums">
                    {(isDaytime ? sunset : sunrise)?.toLocaleTimeString(
                        'hr-HR',
                        { hour: '2-digit', minute: '2-digit' },
                    )}
                </span>
            </div>
            <span
                className={cx(
                    'text-center font-semibold text-muted-foreground',
                    compact ? 'px-4 text-xs' : 'text-sm',
                )}
            >
                {currentTime.toLocaleDateString('hr-HR', {
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                })}
            </span>
        </div>
    );
}
