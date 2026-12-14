import { pickupHoldDelayMs } from '../controls/instancedBlockInteractionCore';
import type {
    GameStateStore,
    HudPlacementDragStart,
    HudPlacementPointerUpdate,
} from '../useGameState';

// Each game store owns its own placement drag, even with multiple mounted roots.
const activeHudDragSessions = new WeakMap<GameStateStore, symbol>();

// The price chip's enlarged hit area (.priceChip::before) extends 6px
// beyond its face. It can overflow even when every item is fully visible.
const priceChipHitAreaPx = 6;

/** Only a grid with more rows to browse needs a hold before dragging. */
export function prepareHudTouchDrag(
    socket: HTMLElement,
    grid: HTMLElement | null | undefined,
    signal: AbortSignal,
) {
    if (!grid || grid.scrollHeight - grid.clientHeight <= priceChipHitAreaPx) {
        return { ready: true };
    }

    const touch = { ready: false };
    const scrollTop = grid.scrollTop;
    const timer = window.setTimeout(() => {
        // A touch that stops a fling can move the grid under a still finger.
        if (grid.scrollTop !== scrollTop) return;
        touch.ready = true;
        socket.dataset.active = 'true';
    }, pickupHoldDelayMs);
    signal.addEventListener('abort', () => {
        window.clearTimeout(timer);
        delete socket.dataset.active;
    });
    return touch;
}

export function createHudDragSession(store: GameStateStore) {
    const id = Symbol();
    const ownsDrag = () => activeHudDragSessions.get(store) === id;

    function releaseDrag() {
        if (!ownsDrag()) {
            return false;
        }

        activeHudDragSessions.delete(store);
        return true;
    }

    return {
        id,
        begin(drag: HudPlacementDragStart) {
            activeHudDragSessions.set(store, id);
            store.getState().beginHudPlacementDrag(drag);
        },
        update(pointer: HudPlacementPointerUpdate) {
            if (!ownsDrag()) {
                return false;
            }

            store.getState().updateHudPlacementDragPointer(pointer);
            return true;
        },
        drop(pointer: HudPlacementPointerUpdate) {
            if (!releaseDrag()) {
                return false;
            }

            const { hudPlacementDrag, requestHudPlacementDrop } =
                store.getState();
            if (hudPlacementDrag?.pointerId !== pointer.pointerId) {
                return false;
            }

            requestHudPlacementDrop(pointer);
            return true;
        },
        cancel() {
            if (!releaseDrag()) {
                return;
            }

            const { hudPlacementDrag, clearHudPlacementDrag } =
                store.getState();
            if (hudPlacementDrag?.dropRequest === null) {
                clearHudPlacementDrag();
            }
        },
    };
}
