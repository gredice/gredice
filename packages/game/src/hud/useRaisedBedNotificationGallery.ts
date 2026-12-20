import {
    type KeyboardEvent,
    type MouseEvent,
    type PointerEvent,
    useEffect,
    useEffectEvent,
    useRef,
    useState,
} from 'react';
import type { SelectedRaisedBedGardenNotification } from '../raisedBedNotifications';

export function useRaisedBedNotificationGallery(
    notifications: readonly SelectedRaisedBedGardenNotification[],
) {
    const card = useRef<HTMLElement>(null);
    const start = useRef<{ id: number; x: number; y: number } | null>(null);
    const suppressClick = useRef(false);
    const [selection, setSelection] = useState<{
        direction: 'backward' | 'forward';
        id: string;
        index: number;
    }>({ direction: 'forward', id: '', index: 0 });
    const count = notifications.length;
    // Keep the same item on refresh, or the nearest neighbour after dismissal.
    const selectedIndex = notifications.findIndex(
        ({ id }) => id === selection.id,
    );
    const index =
        selectedIndex < 0
            ? Math.min(selection.index, count - 1)
            : selectedIndex;

    function step(direction: number) {
        if (count < 2) return;
        const next = (index + direction + count) % count;
        setSelection({
            direction: direction < 0 ? 'backward' : 'forward',
            id: notifications[next].id,
            index: next,
        });
    }

    const onWheelStep = useEffectEvent(step);
    useEffect(() => {
        const element = card.current;
        if (!element || count < 2) return;
        let lastWheel = -Infinity;
        function wheel(event: WheelEvent) {
            if (event.ctrlKey) return;
            event.preventDefault();
            event.stopPropagation();
            const delta =
                Math.abs(event.deltaX) > Math.abs(event.deltaY)
                    ? event.deltaX
                    : event.deltaY;
            // A trackpad can send a long tail of events for a single flick.
            const newGesture = event.timeStamp - lastWheel > 140;
            lastWheel = event.timeStamp;
            if (newGesture && delta) onWheelStep(Math.sign(delta));
        }
        element.addEventListener('wheel', wheel, { passive: false });
        return () => element.removeEventListener('wheel', wheel);
    }, [count]);

    return {
        /**
         * Which way the last step went, for the next item's entrance; a
         * dismissed item is followed by its neighbour, from the right.
         */
        direction: selectedIndex < 0 ? 'forward' : selection.direction,
        index,
        /** The player has moved through the items or dismissed one. */
        stepped: selection.id !== '',
        notification: notifications[index],
        previous: () => step(-1),
        next: () => step(1),
        cardProps: {
            ref: card,
            onKeyDown(event: KeyboardEvent) {
                if (
                    count < 2 ||
                    !['ArrowLeft', 'ArrowRight'].includes(event.key)
                )
                    return;
                event.preventDefault();
                event.stopPropagation();
                step(event.key === 'ArrowRight' ? 1 : -1);
            },
            onPointerDown(event: PointerEvent) {
                event.stopPropagation();
                if (!event.isPrimary) return;
                suppressClick.current = false;
                start.current = {
                    id: event.pointerId,
                    x: event.clientX,
                    y: event.clientY,
                };
            },
            onPointerUp(event: PointerEvent) {
                event.stopPropagation();
                if (start.current?.id !== event.pointerId) return;
                const dx = event.clientX - start.current.x;
                const dy = event.clientY - start.current.y;
                start.current = null;
                suppressClick.current = Math.hypot(dx, dy) > 10;
                if (Math.abs(dx) >= 32 && Math.abs(dx) > Math.abs(dy)) {
                    step(-Math.sign(dx));
                }
            },
            onPointerCancel() {
                start.current = null;
            },
            onClick(event: MouseEvent) {
                event.stopPropagation();
            },
            onClickCapture(event: MouseEvent) {
                if (suppressClick.current && event.detail > 0) {
                    event.preventDefault();
                    event.stopPropagation();
                }
            },
        },
    };
}
