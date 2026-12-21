'use client';

import { type CSSProperties, useLayoutEffect, useRef, useState } from 'react';
import { readReducedMotion } from '../../hooks/usePrefersReducedMotion';
import styles from './GameMotion.module.css';

/**
 * Ease between keyed steps while leaving the frame at its natural height
 * for ordinary content changes. ResizeObserver remembers the last painted
 * height, including intermediate frames of an interrupted step.
 */
export function useStepFrameHeight(step: string) {
    // Held in state: a dialog unmounts its content while it is closed, so
    // the frame can be a new element on the next opening.
    const [frame, setFrame] = useState<HTMLDivElement | null>(null);
    const lastHeight = useRef<number | null>(null);
    const lastStep = useRef(step);
    const [fromHeight, setFromHeight] = useState<number | null>(null);

    useLayoutEffect(() => {
        if (!frame || typeof ResizeObserver === 'undefined') return;
        lastHeight.current = frame.offsetHeight;
        const observer = new ResizeObserver(([entry]) => {
            const height = entry?.borderBoxSize[0]?.blockSize;
            if (typeof height === 'number') lastHeight.current = height;
        });
        observer.observe(frame);
        return () => {
            observer.disconnect();
            // A frame that comes back later has no height to ease from,
            // and must not replay an ease it left half way.
            lastHeight.current = null;
            setFromHeight(null);
        };
    }, [frame]);

    useLayoutEffect(() => {
        if (lastStep.current === step) return;
        lastStep.current = step;
        if (
            readReducedMotion() ||
            typeof CSS === 'undefined' ||
            !CSS.supports('interpolate-size', 'allow-keywords')
        ) {
            setFromHeight(null);
            return;
        }
        // Reusing the same CSS animation name keeps its old playhead.
        // On a quick Back the new destination would take effect halfway
        // through the ease. Start over at the last displayed height.
        for (const animation of frame?.getAnimations() ?? []) {
            if (animation instanceof CSSAnimation) animation.currentTime = 0;
        }
        setFromHeight(lastHeight.current);
    }, [frame, step]);

    useLayoutEffect(() => {
        if (!frame || fromHeight === null) return;
        // Seeking back into the delay also emits animationend. Wait for
        // actual completion, including cancellation on a motion change.
        let current = true;
        const done = () => {
            if (current) setFromHeight(null);
        };
        const animation = frame
            .getAnimations()
            .find((item) => item instanceof CSSAnimation);
        if (animation) void animation.finished.then(done, done);
        else done();
        return () => {
            current = false;
        };
    }, [frame, fromHeight]);

    const style:
        | (CSSProperties & { '--step-from-height': string })
        | undefined =
        fromHeight === null
            ? undefined
            : { '--step-from-height': `${fromHeight}px` };

    return {
        className: fromHeight === null ? undefined : styles.stepResizing,
        ref: setFrame,
        style,
    };
}
