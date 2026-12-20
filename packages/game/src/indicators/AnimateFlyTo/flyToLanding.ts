'use client';

import { useSyncExternalStore } from 'react';

/*
 * Something flew into a HUD target and landed. The flight and the target
 * live in different parts of the HUD, so the flight reports the landing
 * here and the target counts landings to replay its own detail (the
 * basket hops, the sunflower chip bumps). Under reduced motion nothing
 * flies, but the landing is still reported so the target can react.
 */

export type FlyToTarget = 'shopping-cart' | 'sunflowers';

const landings: Record<FlyToTarget, number> = {
    'shopping-cart': 0,
    sunflowers: 0,
};
const listeners = new Set<() => void>();

export function reportFlyToLanding(target: FlyToTarget) {
    landings[target] += 1;
    for (const listener of Array.from(listeners)) {
        listener();
    }
}

function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}

/** How many things have landed on `target` so far; grows by one per landing. */
export function useFlyToLandings(target: FlyToTarget) {
    return useSyncExternalStore(
        subscribe,
        () => landings[target],
        () => 0,
    );
}
