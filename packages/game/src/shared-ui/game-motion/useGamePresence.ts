'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import { readReducedMotion } from '../../hooks/usePrefersReducedMotion';
import { gameMotionExitMs } from './gameMotionClassNames';

/**
 * Keeps something mounted while it leaves. `present` says whether to render
 * it and `exiting` whether its exit is playing, which takes `exitMs`
 * (nothing waits under reduced motion beyond a short fade). What leaves before
 * it was ever drawn goes at once, such as the loader of a garden that opens
 * again on Back.
 */
export function useGamePresence(visible: boolean, exitMs = gameMotionExitMs) {
    const [present, setPresent] = useState(visible);
    const [entered, setEntered] = useState(false);
    const drawnRef = useRef(false);

    if (visible && !present) {
        setPresent(true);
        setEntered(true);
    }

    useLayoutEffect(() => {
        if (!present) return;
        const frameId = window.requestAnimationFrame(() => {
            drawnRef.current = true;
        });
        return () => {
            window.cancelAnimationFrame(frameId);
            drawnRef.current = false;
        };
    }, [present]);

    useLayoutEffect(() => {
        if (visible || !present) return;
        if (!drawnRef.current) {
            setPresent(false);
            return;
        }
        const timeoutId = window.setTimeout(
            () => setPresent(false),
            readReducedMotion() ? Math.min(exitMs, 100) : exitMs,
        );
        return () => window.clearTimeout(timeoutId);
    }, [visible, present, exitMs]);

    return {
        /** True once it has appeared after being absent, not on first mount. */
        entered,
        exiting: present && !visible,
        present,
    };
}
