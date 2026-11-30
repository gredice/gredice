import { useEffect, useState } from 'react';

const clickGraceMs = 400;

export function useAudioPauseNotice(isSuspended: boolean) {
    const [holdingNotice, setHoldingNotice] = useState(false);
    const showNotice = isSuspended || holdingNotice;

    useEffect(() => {
        if (!showNotice) return;

        const listeners = new AbortController();
        const capture = { capture: true, signal: listeners.signal };
        // A tracked pointer has a timer only after it is released.
        const presses = new Map<number, number | undefined>();

        function finishPress(pointerId: number) {
            const timer = presses.get(pointerId);
            if (!presses.delete(pointerId)) return;
            window.clearTimeout(timer);
            if (presses.size === 0) setHoldingNotice(false);
        }

        function schedulePressEnd(pointerId: number, delay: number) {
            window.clearTimeout(presses.get(pointerId));
            presses.set(
                pointerId,
                window.setTimeout(() => finishPress(pointerId), delay),
            );
        }

        function clearPresses() {
            for (const timer of presses.values()) {
                window.clearTimeout(timer);
            }
            presses.clear();
        }

        function recoverMissedRelease(event: PointerEvent) {
            if (
                event.buttons === 0 &&
                presses.get(event.pointerId) === undefined
            ) {
                finishPress(event.pointerId);
            }
        }

        // Capture the press before the audio mixer resumes on window pointerdown.
        window.addEventListener(
            'pointerdown',
            (event) => {
                if (presses.size === 0) setHoldingNotice(true);
                window.clearTimeout(presses.get(event.pointerId));
                presses.set(event.pointerId, undefined);
            },
            capture,
        );
        window.addEventListener(
            'pointerup',
            (event) => {
                if (presses.has(event.pointerId)) {
                    schedulePressEnd(event.pointerId, clickGraceMs);
                }
            },
            capture,
        );
        window.addEventListener(
            'click',
            (event) => {
                if (
                    event instanceof PointerEvent &&
                    presses.get(event.pointerId) !== undefined
                ) {
                    // Let the control handle the click before changing the layout.
                    schedulePressEnd(event.pointerId, 0);
                }
            },
            capture,
        );
        window.addEventListener(
            'pointercancel',
            (event) => finishPress(event.pointerId),
            capture,
        );
        window.addEventListener('pointerover', recoverMissedRelease, capture);
        window.addEventListener('pointermove', recoverMissedRelease, capture);
        window.addEventListener(
            'blur',
            () => {
                clearPresses();
                setHoldingNotice(false);
            },
            { signal: listeners.signal },
        );

        return () => {
            listeners.abort();
            clearPresses();
        };
    }, [showNotice]);

    return showNotice;
}
