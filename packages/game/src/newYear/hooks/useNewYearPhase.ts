import {
    getNewYearCelebrationChangeDelay,
    getNewYearCelebrationPhase,
} from '@gredice/js/newYear';
import { useCallback, useSyncExternalStore } from 'react';

/**
 * Timers stop while a computer sleeps and break past 24 days, so look at the
 * clock again at least this often.
 */
const longestWaitMs = 60_000;

function subscribeNewYearPhase(clockOffset: number, onChange: () => void) {
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    const wait = () => {
        const delay = getNewYearCelebrationChangeDelay(
            Date.now() + clockOffset,
        );
        if (delay === null) return;
        timeoutId = setTimeout(
            () => {
                onChange();
                wait();
            },
            Math.min(delay, longestWaitMs),
        );
    };
    wait();
    return () => clearTimeout(timeoutId);
}

/**
 * Whether the celebration is open, changing in an open tab too. It follows
 * the real clock and never the game's `freezeTime`. `clockOffset` corrects
 * the device's clock, in milliseconds.
 */
export function useNewYearPhase(clockOffset = 0) {
    const subscribe = useCallback(
        (onChange: () => void) => subscribeNewYearPhase(clockOffset, onChange),
        [clockOffset],
    );
    return useSyncExternalStore(
        subscribe,
        () => getNewYearCelebrationPhase(Date.now() + clockOffset),
        () => 'upcoming',
    );
}
