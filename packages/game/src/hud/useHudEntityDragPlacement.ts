import { cx } from '@gredice/ui/utils';
import {
    type DragEvent as ReactDragEvent,
    type MouseEvent as ReactMouseEvent,
    type PointerEvent as ReactPointerEvent,
    type RefObject,
    useCallback,
    useRef,
} from 'react';
import { getPickupPointerMoveCancelDistance } from '../controls/instancedBlockInteractionCore';
import { useGameStateStore } from '../useGameState';
import { createHudDragSession, prepareHudTouchDrag } from './hudDragSession';

const hudDragClickSuppressionDuration = 300;

export type HudDragOptions = {
    onHudDragEnd?: (sessionId: symbol) => void;
    onHudDragStart?: (sessionId: symbol) => void;
    pickerCloseSignal?: AbortSignal;
    pickerScrollRef?: RefObject<HTMLDivElement | null>;
};

type HudDragSession = {
    activated: boolean;
    element: HTMLElement;
    listeners: AbortController;
    onHudDragEnd: HudDragOptions['onHudDragEnd'];
    placement: ReturnType<typeof createHudDragSession>;
    pointerId: number;
    pointerType: string;
    startClientX: number;
    startClientY: number;
    touch: ReturnType<typeof prepareHudTouchDrag> | null;
};

type HudDragClickSuppression = {
    button: number;
    expiresAt: number;
    pointerId: number;
};

export function releasePointerCapture(element: HTMLElement, pointerId: number) {
    try {
        if (element.hasPointerCapture(pointerId)) {
            element.releasePointerCapture(pointerId);
        }
    } catch {
        // Synthetic test events do not always create a browser pointer capture.
    }
}

export function useHudEntityDragPlacement({
    blockName,
    enabled,
    onHudDragEnd,
    onHudDragStart,
    pickerCloseSignal,
    pickerScrollRef,
    variant,
}: HudDragOptions & {
    blockName: string;
    enabled: boolean;
    variant?: number;
}) {
    const sessionRef = useRef<HudDragSession | null>(null);
    const suppressedClickRef = useRef<HudDragClickSuppression | null>(null);
    const store = useGameStateStore();

    const cleanupSession = useCallback(() => {
        const session = sessionRef.current;
        sessionRef.current = null;
        if (session) {
            session.listeners.abort();
            releasePointerCapture(session.element, session.pointerId);
        }
        return session;
    }, []);

    const cancelSession = useCallback(() => {
        const session = cleanupSession();
        if (!session?.activated) {
            return;
        }

        session.placement.cancel();
        session.onHudDragEnd?.(session.placement.id);
    }, [cleanupSession]);

    const attachSocket = useCallback(
        (element: HTMLButtonElement | null) => {
            if (!element) {
                return;
            }

            // Register before touchstart so the first move after a hold can
            // stop native scrolling, even before crossing the drag threshold.
            const handleTouchMove = (event: TouchEvent) => {
                if (sessionRef.current?.touch?.ready && event.cancelable) {
                    event.preventDefault();
                }
            };
            element.addEventListener('touchmove', handleTouchMove, {
                passive: false,
            });
            return () => {
                element.removeEventListener('touchmove', handleTouchMove);
                if (sessionRef.current?.element === element) {
                    cancelSession();
                }
                suppressedClickRef.current = null;
            };
        },
        [cancelSession],
    );

    const handlePointerMove = useCallback(
        (event: PointerEvent) => {
            const session = sessionRef.current;
            if (!session || event.pointerId !== session.pointerId) {
                return;
            }

            const pointer = {
                clientX: event.clientX,
                clientY: event.clientY,
                pointerId: event.pointerId,
            };

            if (!session.activated) {
                const distance = Math.hypot(
                    event.clientX - session.startClientX,
                    event.clientY - session.startClientY,
                );
                if (
                    distance <=
                    getPickupPointerMoveCancelDistance(session.pointerType)
                ) {
                    return;
                }
                // Moving before the hold finishes gives the whole swipe to
                // the grid, even if the finger pauses or changes direction.
                if (session.touch && !session.touch.ready) {
                    cancelSession();
                    return;
                }

                session.activated = true;
                session.placement.begin({
                    blockName,
                    pointerType: session.pointerType,
                    variant,
                    ...pointer,
                });
                onHudDragStart?.(session.placement.id);
            } else if (!session.placement.update(pointer)) {
                return;
            }

            event.preventDefault();
        },
        [blockName, cancelSession, onHudDragStart, variant],
    );

    const handlePointerUp = useCallback(
        (event: PointerEvent) => {
            const session = sessionRef.current;
            if (!session || event.pointerId !== session.pointerId) {
                return;
            }

            cleanupSession();
            if (!session.activated) {
                return;
            }

            const didRequestDrop = session.placement.drop({
                clientX: event.clientX,
                clientY: event.clientY,
                pointerId: event.pointerId,
            });
            if (didRequestDrop) {
                suppressedClickRef.current = {
                    button: event.button,
                    expiresAt:
                        performance.now() + hudDragClickSuppressionDuration,
                    pointerId: event.pointerId,
                };
                event.preventDefault();
            }
            session.onHudDragEnd?.(session.placement.id);
        },
        [cleanupSession],
    );

    const handlePointerCancel = useCallback(
        (event: PointerEvent) => {
            if (sessionRef.current?.pointerId === event.pointerId) {
                cancelSession();
            }
        },
        [cancelSession],
    );

    const handlePointerDown = useCallback(
        (event: ReactPointerEvent<HTMLButtonElement>) => {
            if (
                event.button !== 0 ||
                event.isPrimary === false ||
                sessionRef.current
            ) {
                return;
            }

            const suppressedClick = suppressedClickRef.current;
            if (
                suppressedClick?.pointerId === event.pointerId &&
                suppressedClick.button === event.button
            ) {
                suppressedClickRef.current = null;
            }
            if (!enabled || pickerCloseSignal?.aborted) {
                return;
            }

            const element = event.currentTarget;
            try {
                element.setPointerCapture(event.pointerId);
            } catch {
                // Pointer capture is best-effort for browser-driven drags.
            }

            const listeners = new AbortController();
            const { signal } = listeners;
            const session = {
                activated: false,
                element,
                listeners,
                onHudDragEnd,
                placement: createHudDragSession(store),
                pointerId: event.pointerId,
                pointerType: event.pointerType,
                startClientX: event.clientX,
                startClientY: event.clientY,
                touch:
                    event.pointerType === 'touch'
                        ? prepareHudTouchDrag(
                              element,
                              pickerScrollRef?.current,
                              signal,
                          )
                        : null,
            };
            sessionRef.current = session;
            window.addEventListener('pointermove', handlePointerMove, {
                passive: false,
                signal,
            });
            window.addEventListener('pointerup', handlePointerUp, { signal });
            window.addEventListener('pointercancel', handlePointerCancel, {
                signal,
            });
            element.addEventListener(
                'lostpointercapture',
                handlePointerCancel,
                {
                    signal,
                },
            );
            pickerCloseSignal?.addEventListener('abort', cancelSession, {
                signal,
            });
        },
        [
            cancelSession,
            enabled,
            handlePointerCancel,
            handlePointerMove,
            handlePointerUp,
            onHudDragEnd,
            pickerCloseSignal,
            pickerScrollRef,
            store,
        ],
    );

    const handleClickCapture = useCallback(
        (event: ReactMouseEvent<HTMLElement>) => {
            const suppressedClick = suppressedClickRef.current;
            if (!suppressedClick) {
                return;
            }
            if (performance.now() >= suppressedClick.expiresAt) {
                suppressedClickRef.current = null;
                return;
            }
            if (
                event.detail === 0 ||
                event.button !== suppressedClick.button ||
                !('pointerId' in event.nativeEvent) ||
                event.nativeEvent.pointerId !== suppressedClick.pointerId
            ) {
                return;
            }

            // Pointer capture can deliver a click to the socket after a drop.
            // Intercept it before the popover trigger handles the click.
            suppressedClickRef.current = null;
            event.preventDefault();
            event.stopPropagation();
        },
        [],
    );

    const handleNativeDragStart = useCallback(
        (event: ReactDragEvent<HTMLElement>) => {
            event.preventDefault();
        },
        [],
    );

    return {
        className: enabled
            ? cx(
                  'cursor-grab select-none active:cursor-grabbing',
                  pickerScrollRef ? 'touch-pan-y' : 'touch-none',
              )
            : '',
        onClickCapture: handleClickCapture,
        onDragStart: handleNativeDragStart,
        onPointerDown: handlePointerDown,
        ref: attachSocket,
    };
}
