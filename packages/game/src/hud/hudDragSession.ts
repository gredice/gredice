import type {
    GameStateStore,
    HudPlacementDragStart,
    HudPlacementPointerUpdate,
} from '../useGameState';

// Each game store owns its own placement drag, even with multiple mounted roots.
const activeHudDragSessions = new WeakMap<GameStateStore, symbol>();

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
