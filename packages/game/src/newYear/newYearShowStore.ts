import { useStore } from 'zustand';
import { createStore } from 'zustand/vanilla';
import { type GameStateStore, useGameStateStore } from '../useGameState';
import { getNewYearShowMoment } from './newYearShowTimeline';

/**
 * `finished` keeps the night and the camera on the ground, with the recap
 * open over them. Closing the recap goes back to the garden (`idle`).
 */
export type NewYearShowStage =
    | 'idle'
    | 'arrival'
    | 'countdown'
    | 'fireworks'
    | 'finished';

export type NewYearShowState = {
    stage: NewYearShowStage;
    /** 10 to 1 during the countdown. */
    count: number | null;
    recapOpen: boolean;
    /** Grows with every start, so a late callback can tell its show ended. */
    showId: number;
    /** Seconds into the show to start from. Only for testing. */
    startAtSeconds: number;
    /**
     * Where the viewer turned the camera, in radians from the direction it
     * faced on arrival. The HUD writes it on every pointer move and the scene
     * reads it on every frame, so it is changed in place and never rerenders.
     */
    look: { yaw: number; pitch: number };
    start: (options?: { startAtSeconds?: number }) => void;
    /** Called by the scene with its clock. Ignored when no show is running. */
    advanceTo: (seconds: number) => void;
    /** Leaves early: back to the garden, with the recap open. */
    leave: () => void;
    openRecap: () => void;
    /** Also ends a finished show. */
    closeRecap: () => void;
    /** Drops everything without a recap, such as when the garden changes. */
    reset: () => void;
};

export type NewYearShowStore = ReturnType<typeof createNewYearShowStore>;

export function createNewYearShowStore() {
    return createStore<NewYearShowState>((set, get) => ({
        stage: 'idle',
        count: null,
        recapOpen: false,
        showId: 0,
        startAtSeconds: 0,
        look: { yaw: 0, pitch: 0 },
        start: ({ startAtSeconds = 0 } = {}) => {
            if (get().stage !== 'idle') return;
            const { look, showId } = get();
            look.yaw = 0;
            look.pitch = 0;
            set({
                ...getNewYearShowMoment(startAtSeconds),
                recapOpen: false,
                showId: showId + 1,
                startAtSeconds,
            });
        },
        advanceTo: (seconds) => {
            const { count, stage } = get();
            if (stage === 'idle' || stage === 'finished') return;
            const moment = getNewYearShowMoment(seconds);
            if (moment.stage === stage && moment.count === count) return;
            set(
                moment.stage === 'finished'
                    ? { ...moment, recapOpen: true }
                    : moment,
            );
        },
        leave: () => {
            if (get().stage === 'idle') return;
            set({ stage: 'idle', count: null, recapOpen: true });
        },
        openRecap: () => set({ recapOpen: true }),
        closeRecap: () => {
            set({ stage: 'idle', count: null, recapOpen: false });
        },
        reset: () => {
            set({ stage: 'idle', count: null, recapOpen: false });
        },
    }));
}

const newYearShowStores = new WeakMap<GameStateStore, NewYearShowStore>();

/** One show per garden scene, kept beside its game store. */
export function getNewYearShowStore(gameStore: GameStateStore) {
    const existing = newYearShowStores.get(gameStore);
    if (existing) return existing;
    const created = createNewYearShowStore();
    newYearShowStores.set(gameStore, created);
    return created;
}

export function useNewYearShowStore() {
    return getNewYearShowStore(useGameStateStore());
}

export function useNewYearShow<T>(selector: (state: NewYearShowState) => T) {
    return useStore(useNewYearShowStore(), selector);
}

/** Whether the camera is on the ground and the garden's own controls wait. */
export function useNewYearShowActive() {
    return useNewYearShow((state) => state.stage !== 'idle');
}
