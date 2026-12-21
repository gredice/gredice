import {
    type AnimationEvent,
    type CSSProperties,
    useEffect,
    useLayoutEffect,
    useRef,
    useState,
} from 'react';

/**
 * A frame that takes the next step's height smoothly instead of jumping to
 * it, the way the checkout dialog's steps do in the game. The frame
 * remembers its last height and, when the step changes, eases from it to
 * the new step's own height: `resizingClassName` animates `height` from
 * `--step-from-height` to `auto`. Browsers that cannot interpolate `auto`,
 * and reduced motion, simply take the new height.
 */
export function useStepFrameHeight(step: string, resizingClassName: string) {
    // Held in state: a dialog unmounts its content while it is closed, so
    // the frame can be a new element on the next opening.
    const [frame, setFrame] = useState<HTMLDivElement | null>(null);
    const lastHeight = useRef<number | null>(null);
    const lastStep = useRef(step);
    const [fromHeight, setFromHeight] = useState<number | null>(null);

    useEffect(() => {
        if (!frame || typeof ResizeObserver === 'undefined') return;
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
            window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
            typeof CSS === 'undefined' ||
            !CSS.supports('interpolate-size', 'allow-keywords')
        ) {
            return;
        }
        setFromHeight(lastHeight.current);
    }, [step]);

    const style:
        | (CSSProperties & { '--step-from-height': string })
        | undefined =
        fromHeight === null
            ? undefined
            : { '--step-from-height': `${fromHeight}px` };

    return {
        className: fromHeight === null ? undefined : resizingClassName,
        onAnimationEnd: (event: AnimationEvent<HTMLDivElement>) => {
            if (event.target === event.currentTarget) setFromHeight(null);
        },
        ref: setFrame,
        style,
    };
}
