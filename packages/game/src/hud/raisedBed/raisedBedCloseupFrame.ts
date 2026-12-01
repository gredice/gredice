import { useStore } from 'zustand';
import { createStore } from 'zustand/vanilla';
import { type GameStateStore, useGameStateStore } from '../../useGameState';

/**
 * How the close-up HUD wants a raised bed framed: the size it draws the
 * fields at and where on the screen their middle is. The HUD publishes it
 * (`RaisedBedFieldHud`) and the close-up camera follows it
 * (`GameCameraRig`), so the bed stays under its fields when they are made
 * smaller or moved to fit between the HUD bars.
 */
export type RaisedBedCloseupFrame = {
    /** 1 is the full-size close-up, 300 px per garden block. */
    scale: number;
    /** Pixels from the middle of the scene to the middle of the bed. */
    offsetX: number;
    offsetY: number;
};

type RaisedBedCloseupFrameState = {
    /** `null` while no close-up HUD is mounted: the bed is centred. */
    frame: RaisedBedCloseupFrame | null;
    setFrame: (frame: RaisedBedCloseupFrame | null) => void;
};

function isSameFrame(
    a: RaisedBedCloseupFrame | null,
    b: RaisedBedCloseupFrame | null,
) {
    return (
        a === b ||
        (a !== null &&
            b !== null &&
            a.scale === b.scale &&
            a.offsetX === b.offsetX &&
            a.offsetY === b.offsetY)
    );
}

function createRaisedBedCloseupFrameStore() {
    return createStore<RaisedBedCloseupFrameState>((set, get) => ({
        frame: null,
        setFrame: (frame) => {
            if (!isSameFrame(get().frame, frame)) {
                set({ frame });
            }
        },
    }));
}

type RaisedBedCloseupFrameStore = ReturnType<
    typeof createRaisedBedCloseupFrameStore
>;

// Each game store has its own frame; kept out of `useGameState.ts`, like
// the pending HUD placement.
const raisedBedCloseupFrameStores = new WeakMap<
    GameStateStore,
    RaisedBedCloseupFrameStore
>();

export function getRaisedBedCloseupFrameStore(gameStore: GameStateStore) {
    let store = raisedBedCloseupFrameStores.get(gameStore);
    if (!store) {
        store = createRaisedBedCloseupFrameStore();
        raisedBedCloseupFrameStores.set(gameStore, store);
    }
    return store;
}

/** The frame the close-up HUD asked for, or `null` without a HUD. */
export function useRaisedBedCloseupFrame() {
    return useStore(
        getRaisedBedCloseupFrameStore(useGameStateStore()),
        (state) => state.frame,
    );
}

export function useSetRaisedBedCloseupFrame() {
    return useStore(
        getRaisedBedCloseupFrameStore(useGameStateStore()),
        (state) => state.setFrame,
    );
}
