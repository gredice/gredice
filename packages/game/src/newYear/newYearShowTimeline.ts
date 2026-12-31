import { fireworkShowSeconds } from './fireworks/fireworkShow';

/** The camera flies down to the ground and tilts up to the sky. */
export const newYearArrivalFlightSeconds = 3.2;
/** The flight, then a moment to look around before the countdown. */
export const newYearArrivalSeconds = 9;
export const newYearCountdownFrom = 10;

/** When the fireworks start, in seconds from the start of the whole show. */
export const newYearFireworksStartAt =
    newYearArrivalSeconds + newYearCountdownFrom;
export const newYearShowTotalSeconds =
    newYearFireworksStartAt + fireworkShowSeconds;

export type NewYearShowMoment =
    | { stage: 'arrival'; count: null }
    | { stage: 'countdown'; count: number }
    | { stage: 'fireworks'; count: null }
    | { stage: 'finished'; count: null };

/** What the show is doing, so many seconds after it was started. */
export function getNewYearShowMoment(seconds: number): NewYearShowMoment {
    if (seconds < newYearArrivalSeconds)
        return { stage: 'arrival', count: null };
    if (seconds < newYearFireworksStartAt) {
        return {
            stage: 'countdown',
            count:
                newYearCountdownFrom -
                Math.floor(seconds - newYearArrivalSeconds),
        };
    }
    return seconds < newYearShowTotalSeconds
        ? { stage: 'fireworks', count: null }
        : { stage: 'finished', count: null };
}
