'use client';

import {
    useEffect,
    useLayoutEffect,
    useMemo,
    useState,
    useSyncExternalStore,
} from 'react';
import {
    type RaisedBedCloseupInsets,
    type RaisedBedCloseupLayout,
    resolveRaisedBedCloseupLayout,
} from './raisedBedCloseupLayout';

/** Below the `md` breakpoint the close-up uses its phone layout. */
const compactQuery = '(max-width: 767.98px)';
/** Space kept between the title bar and the top-right HUD on phones. */
const titleObstacleGap = 8;

const useIsomorphicLayoutEffect =
    typeof window === 'undefined' ? useEffect : useLayoutEffect;

function subscribeCompact(listener: () => void) {
    if (typeof window === 'undefined' || !window.matchMedia) return () => {};
    const media = window.matchMedia(compactQuery);
    media.addEventListener('change', listener);
    return () => media.removeEventListener('change', listener);
}

function readCompact() {
    return (
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia(compactQuery).matches
    );
}

type CloseupMeasurements = {
    width: number;
    height: number;
    safeArea: RaisedBedCloseupInsets;
    titleHeight: number | undefined;
    actionBarHeight: number;
    /** Left edge of the top-right HUD (the sunflower balance), if shown. */
    topRightHudLeft: number | null;
    topRightHudTop: number;
};

function isSameMeasurements(
    a: CloseupMeasurements | null,
    b: CloseupMeasurements,
) {
    return (
        a !== null &&
        a.width === b.width &&
        a.height === b.height &&
        a.safeArea.top === b.safeArea.top &&
        a.safeArea.right === b.safeArea.right &&
        a.safeArea.bottom === b.safeArea.bottom &&
        a.safeArea.left === b.safeArea.left &&
        a.titleHeight === b.titleHeight &&
        a.actionBarHeight === b.actionBarHeight &&
        a.topRightHudLeft === b.topRightHudLeft &&
        a.topRightHudTop === b.topRightHudTop
    );
}

export type RaisedBedCloseupLayoutState = {
    /** `null` until the HUD has been measured in the browser. */
    layout: RaisedBedCloseupLayout | null;
    /** How wide the phone title bar may be before it meets the top-right HUD. */
    titleMaxWidth: number | null;
    /** Covers the whole HUD: attach to an `absolute inset-0` element. */
    setHudElement: (element: HTMLElement | null) => void;
    /** Covers the HUD inside its safe-area insets. */
    setSafeAreaElement: (element: HTMLElement | null) => void;
    setTitleElement: (element: HTMLElement | null) => void;
    setActionBarElement: (element: HTMLElement | null) => void;
};

/**
 * Measures the close-up HUD (its size, safe-area insets, title card, action
 * bar and the top-right HUD beside it) and lays the field grid out between
 * them. Layout sizes are used, so entrance and press transforms on HUD
 * pieces do not move the result.
 */
export function useRaisedBedCloseupLayout({
    gridHeight,
}: {
    gridHeight: number;
}): RaisedBedCloseupLayoutState {
    const compact = useSyncExternalStore(
        subscribeCompact,
        readCompact,
        () => false,
    );
    const [hudElement, setHudElement] = useState<HTMLElement | null>(null);
    const [safeAreaElement, setSafeAreaElement] = useState<HTMLElement | null>(
        null,
    );
    const [titleElement, setTitleElement] = useState<HTMLElement | null>(null);
    const [actionBarElement, setActionBarElement] =
        useState<HTMLElement | null>(null);
    const [measurements, setMeasurements] =
        useState<CloseupMeasurements | null>(null);

    useIsomorphicLayoutEffect(() => {
        if (!hudElement) {
            return;
        }

        // `GameHud` renders its regions beside the close-up HUD, in the
        // same positioned box.
        const topRightHud =
            hudElement
                .closest('[data-raised-bed-closeup-hud]')
                ?.parentElement?.querySelector<HTMLElement>(
                    ':scope > [data-game-hud-top-right]',
                ) ?? null;
        const measure = () => {
            const width = hudElement.offsetWidth;
            const height = hudElement.offsetHeight;
            if (width <= 0 || height <= 0) {
                return;
            }

            const next: CloseupMeasurements = {
                width,
                height,
                safeArea: safeAreaElement
                    ? {
                          top: safeAreaElement.offsetTop,
                          right:
                              width -
                              safeAreaElement.offsetLeft -
                              safeAreaElement.offsetWidth,
                          bottom:
                              height -
                              safeAreaElement.offsetTop -
                              safeAreaElement.offsetHeight,
                          left: safeAreaElement.offsetLeft,
                      }
                    : { top: 0, right: 0, bottom: 0, left: 0 },
                titleHeight: titleElement?.offsetHeight || undefined,
                actionBarHeight: actionBarElement?.offsetHeight ?? 0,
                // The resolved inset keeps fractional pixels and excludes
                // the HUD's slide-in transform.
                topRightHudLeft:
                    topRightHud &&
                    topRightHud.offsetWidth > 0 &&
                    topRightHud.offsetHeight > 0
                        ? Number.parseFloat(getComputedStyle(topRightHud).left)
                        : null,
                topRightHudTop: topRightHud?.offsetTop ?? 0,
            };
            setMeasurements((current) =>
                isSameMeasurements(current, next) ? current : next,
            );
        };

        measure();
        const observer =
            typeof ResizeObserver === 'undefined'
                ? null
                : new ResizeObserver(measure);
        for (const element of [
            hudElement,
            safeAreaElement,
            titleElement,
            actionBarElement,
            topRightHud,
        ]) {
            if (element) {
                observer?.observe(element);
            }
        }
        window.addEventListener('resize', measure);
        return () => {
            observer?.disconnect();
            window.removeEventListener('resize', measure);
        };
    }, [hudElement, safeAreaElement, titleElement, actionBarElement]);

    const layout = useMemo(
        () =>
            measurements
                ? resolveRaisedBedCloseupLayout({
                      width: measurements.width,
                      height: measurements.height,
                      compact,
                      safeArea: measurements.safeArea,
                      gridHeight,
                      titleHeight: measurements.titleHeight,
                      actionBarHeight: measurements.actionBarHeight,
                  })
                : null,
        [compact, gridHeight, measurements],
    );

    // On phones the title is a bar in the top row, where the sunflower
    // balance stands at the other end: it stops short of it.
    const titleMaxWidth =
        layout?.compact && measurements
            ? Math.max(
                  0,
                  (measurements.topRightHudLeft !== null &&
                  measurements.topRightHudTop < layout.title.bottom
                      ? measurements.topRightHudLeft - titleObstacleGap
                      : measurements.width -
                        measurements.safeArea.right -
                        titleObstacleGap) - layout.title.left,
              )
            : null;

    return {
        layout,
        titleMaxWidth,
        setHudElement,
        setSafeAreaElement,
        setTitleElement,
        setActionBarElement,
    };
}
