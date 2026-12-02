'use client';

import { useSyncExternalStore } from 'react';

const reducedMotionQuery = '(prefers-reduced-motion: reduce)';

function subscribeReducedMotion(listener: () => void) {
    if (typeof window === 'undefined' || !window.matchMedia) return () => {};
    const media = window.matchMedia(reducedMotionQuery);
    media.addEventListener('change', listener);
    return () => media.removeEventListener('change', listener);
}

export function readReducedMotion() {
    return (
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia(reducedMotionQuery).matches
    );
}

/** Follows the system setting, including changes while the garden is open. */
export function usePrefersReducedMotion() {
    return useSyncExternalStore(
        subscribeReducedMotion,
        readReducedMotion,
        () => false,
    );
}
