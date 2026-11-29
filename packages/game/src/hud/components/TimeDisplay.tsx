'use client';

import { cx } from '@gredice/ui/utils';
import { useLiveTime } from '../../hooks/useLiveTime';
import { gameCardRuleClassName } from '../../shared-ui/game-pieces/GamePieces';
import { useGameState } from '../../useGameState';
import { TimeOfDayDetails } from './TimeOfDayDetails';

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
 * The clock of the top-right HUD: the time in chunky tabular numbers over
 * the part of the day, such as "Dan".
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

export function TimeDisplay() {
    return (
        <div data-time-display="true" className="flex min-w-0 flex-col">
            <div className="flex items-center justify-between px-4 pt-3 pb-2">
                <span className="text-[0.9375rem] font-extrabold">
                    Doba dana
                </span>
            </div>
            <span
                aria-hidden
                className={cx(gameCardRuleClassName, 'mx-4 h-0.5')}
            />
            <TimeOfDayDetails />
        </div>
    );
}
