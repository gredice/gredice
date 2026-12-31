import { newYearCelebration } from '@gredice/js/newYear';
import { useSyncExternalStore } from 'react';

/*
 * The one attempt to start the show that has not led to a show yet. The
 * server may have recorded it although its answer never arrived, and sending
 * the same attempt again is then answered as if for the first time. It is
 * stored so that also works after a reload.
 */

const listeners = new Set<() => void>();
/** For browsers that keep nothing in storage. */
const attempts = new Map<string, string>();

function storageKey(userId: string) {
    return `gredice:${newYearCelebration.id}:attempt:${userId}`;
}

function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}

function announce() {
    for (const listener of [...listeners]) listener();
}

function readAttempt(userId: string) {
    const attempt = attempts.get(userId);
    if (attempt) return attempt;
    try {
        return localStorage.getItem(storageKey(userId));
    } catch {
        return null;
    }
}

/** The waiting attempt, or a new one. */
export function claimNewYearAttempt(userId: string) {
    const existing = readAttempt(userId);
    if (existing) return existing;
    const attemptId = globalThis.crypto.randomUUID();
    attempts.set(userId, attemptId);
    try {
        localStorage.setItem(storageKey(userId), attemptId);
    } catch {
        // The attempt still lasts for the current page.
    }
    announce();
    return attemptId;
}

/** The show has started, or the server has turned the attempt down. */
export function forgetNewYearAttempt(userId: string) {
    attempts.delete(userId);
    try {
        localStorage.removeItem(storageKey(userId));
    } catch {
        // Nothing was stored either.
    }
    announce();
}

/** Whether an attempt still waits for its show. */
export function useNewYearAttemptWaiting(userId: string | null) {
    return useSyncExternalStore(
        subscribe,
        () => userId !== null && readAttempt(userId) !== null,
        () => false,
    );
}
