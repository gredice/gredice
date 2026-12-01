'use client';

import { cx } from '@gredice/ui/utils';
import { useLiveTime } from '../../hooks/useLiveTime';
import { useGameState } from '../../useGameState';

/**
 * The part of the day for a game time of day, where 0.2 is sunrise and 0.8
 * is sunset.
 */
export function timeOfDayPhaseLabel(timeOfDay: number) {
    if (timeOfDay < 0.2 || timeOfDay > 0.8) return 'Noć';
    if (timeOfDay < 0.3) return 'Jutro';
    if (timeOfDay > 0.7) return 'Večer';
    return 'Dan';
}

/**
 * The clock of the sandbox environment HUD: the time in chunky tabular
 * numbers over the part of the day, such as "Dan".
 */
export function HudClock({
    className,
    hidePhaseOnPhone = false,
}: {
    className?: string;
    hidePhaseOnPhone?: boolean;
}) {
    const currentTime = useLiveTime();
    const timeOfDay = useGameState((state) => state.timeOfDay);

    return (
        <span
            className={cx('flex flex-col items-end leading-none', className)}
            data-hud-clock="true"
        >
            <span className="text-base font-extrabold leading-5 tabular-nums">
                {currentTime.toLocaleTimeString('hr-HR', {
                    hour: '2-digit',
                    minute: '2-digit',
                })}
            </span>
            <span
                className={cx(
                    'text-xs font-semibold leading-4 text-muted-foreground',
                    hidePhaseOnPhone && 'hidden md:block',
                )}
            >
                {timeOfDayPhaseLabel(timeOfDay)}
            </span>
        </span>
    );
}
