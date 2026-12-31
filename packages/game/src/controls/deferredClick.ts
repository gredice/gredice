import { areBlockInteractionsSuppressed } from './blockInteractionSuppression';
import { getPickupPointerMoveCancelDistance } from './instancedBlockInteractionCore';

/**
 * Whether a click ends a drag. A quick drag pans the garden and the block
 * stays under the pointer, so the release still arrives as a click on it. The
 * limit is the one that ends a hold or a double tap. A browser that does not
 * name the pointer of a click gets the wider limit of a finger.
 */
export function isDraggedClick({
    delta,
    nativeEvent,
}: {
    /** Distance between press and release in px. */
    delta: number;
    nativeEvent: Event;
}) {
    const pointerType =
        'pointerType' in nativeEvent
            ? String(nativeEvent.pointerType)
            : 'touch';
    return delta > getPickupPointerMoveCancelDistance(pointerType);
}

// Keep speculative work out of the input handler. Selection still waits for
// the full double-tap window, even when preparation finishes immediately.
export function scheduleDeferredClick(
    select: () => void,
    delayMs: number,
    prepare?: () => void,
) {
    const preparation =
        prepare && delayMs > 16
            ? setTimeout(() => {
                  if (!areBlockInteractionsSuppressed()) prepare();
              }, 16)
            : undefined;
    const selection = setTimeout(select, delayMs);
    return () => {
        clearTimeout(preparation);
        clearTimeout(selection);
    };
}
