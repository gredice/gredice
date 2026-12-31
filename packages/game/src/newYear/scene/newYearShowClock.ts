import type { NewYearShowStore } from '../newYearShowStore';

/**
 * A longer gap than this between two frames is a sleeping laptop or a frozen
 * tab that told nobody, not a slow frame. The show waits for the viewer.
 */
const longestStepSeconds = 2;

/** Seconds of the show the viewer has been able to watch. */
export function createNewYearShowClock(startAtSeconds = 0) {
    let seconds = startAtSeconds;
    let previous: number | null = null;
    return {
        /** Moves to this wall-clock second and returns the show's own. */
        tick(now: number) {
            if (previous !== null) {
                seconds += Math.min(
                    longestStepSeconds,
                    Math.max(0, now - previous),
                );
            }
            previous = now;
            return seconds;
        },
        /** Stands still until the next tick, however long that takes. */
        pause() {
            previous = null;
        },
        read: () => seconds,
    };
}

export type NewYearShowClock = ReturnType<typeof createNewYearShowClock>;

const clocks = new WeakMap<
    NewYearShowStore,
    { clock: NewYearShowClock; showId: number }
>();

/**
 * One clock per show. A scene that mounts again, such as after a visit to
 * another page, continues the show where it stopped.
 */
export function getNewYearShowClock(store: NewYearShowStore) {
    const { showId, startAtSeconds } = store.getState();
    const existing = clocks.get(store);
    if (existing?.showId === showId) return existing.clock;
    const clock = createNewYearShowClock(startAtSeconds);
    clocks.set(store, { clock, showId });
    return clock;
}
