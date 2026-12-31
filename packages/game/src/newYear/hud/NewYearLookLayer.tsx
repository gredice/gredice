import { type PointerEvent, useRef } from 'react';
import { useNewYearShowStore } from '../newYearShowStore';
import styles from './NewYearShowHud.module.css';
import { dragNewYearLook } from './newYearLook';

/**
 * Covers the garden during the show and turns drags into looking around. It
 * also keeps taps away from the animals and blocks under it.
 */
export function NewYearLookLayer() {
    const store = useNewYearShowStore();
    const dragRef = useRef<{ id: number; x: number; y: number } | null>(null);

    const stopDrag = (event: PointerEvent<HTMLDivElement>) => {
        if (dragRef.current?.id === event.pointerId) dragRef.current = null;
    };

    return (
        // biome-ignore lint/a11y/noStaticElementInteractions: only looks around on a drag; `NewYearShowHud` does the same for the arrow keys.
        <div
            className={styles.look}
            data-new-year-look=""
            onContextMenu={(event) => event.preventDefault()}
            onLostPointerCapture={stopDrag}
            onPointerCancel={stopDrag}
            onPointerDown={(event) => {
                if (!event.isPrimary || event.button !== 0) return;
                event.currentTarget.setPointerCapture(event.pointerId);
                dragRef.current = {
                    id: event.pointerId,
                    x: event.clientX,
                    y: event.clientY,
                };
            }}
            onPointerMove={(event) => {
                const drag = dragRef.current;
                if (drag?.id !== event.pointerId) return;
                dragNewYearLook(
                    store.getState().look,
                    event.clientX - drag.x,
                    event.clientY - drag.y,
                );
                drag.x = event.clientX;
                drag.y = event.clientY;
            }}
            onPointerUp={stopDrag}
        />
    );
}
