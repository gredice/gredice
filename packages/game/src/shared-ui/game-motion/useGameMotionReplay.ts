'use client';

import { type RefObject, useEffect, useRef, useState } from 'react';
import styles from './GameMotion.module.css';

const details = {
    bump: styles.bump,
    hop: styles.hop,
    shake: styles.shake,
    spin: styles.spin,
    stamp: styles.stamp,
    swing: styles.swing,
    wiggle: styles.wiggle,
};

export type GameMotionDetail = keyof typeof details;

export type GameMotionReplayTrigger =
    | string
    | number
    | boolean
    | null
    | undefined;

/**
 * Replays a one-shot detail on an element each time `trigger` changes,
 * without remounting it, so focus and state stay. Nothing plays for the
 * first value. With `when: 'increase'` only a larger number replays it,
 * for counts that should not celebrate going down.
 *
 * Spread the result onto the element: `<img {...replay} />`. To combine it
 * with other classes use `cx(replay.className, …)`.
 */
export function useGameMotionReplay<TElement extends HTMLElement>(
    trigger: GameMotionReplayTrigger,
    detail: GameMotionDetail = 'bump',
    { when = 'change' }: { when?: 'change' | 'increase' } = {},
): { className: string | undefined; ref: RefObject<TElement | null> } {
    const ref = useRef<TElement>(null);
    const [previous, setPrevious] = useState(trigger);
    const [plays, setPlays] = useState(0);
    const className = details[detail];

    // `Object.is`, so a NaN count does not look new on every render.
    if (!Object.is(previous, trigger)) {
        setPrevious(trigger);
        const increased =
            typeof trigger === 'number' &&
            typeof previous === 'number' &&
            trigger > previous;
        if (when === 'change' || increased) {
            setPlays((count) => count + 1);
        }
    }

    useEffect(() => {
        const element = ref.current;
        if (plays === 0 || !element) return;
        // Restart the animation: drop the class, flush styles, add it back.
        element.classList.remove(className);
        void element.offsetWidth;
        element.classList.add(className);
    }, [plays, className]);

    return { className: plays > 0 ? className : undefined, ref };
}
