'use client';

import { useEffect, useState } from 'react';
import { readReducedMotion } from '../../hooks/usePrefersReducedMotion';
import { gameMotionExitMs } from './gameMotionClassNames';

/**
 * Keeps something mounted while it leaves. `present` says whether to render
 * it and `exiting` whether its exit is playing, which takes `exitMs`
 * (nothing waits under reduced motion beyond a short fade).
 */
export function useGamePresence(visible: boolean, exitMs = gameMotionExitMs) {
    const [present, setPresent] = useState(visible);
    const [entered, setEntered] = useState(false);

    if (visible && !present) {
        setPresent(true);
        setEntered(true);
    }

    useEffect(() => {
        if (visible || !present) return;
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
