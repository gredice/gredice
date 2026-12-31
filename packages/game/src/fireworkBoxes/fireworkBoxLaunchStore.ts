import { useStore } from 'zustand';
import { createStore } from 'zustand/vanilla';
import { type GameStateStore, useGameStateStore } from '../useGameState';
import type { FireworkBoxName } from './fireworkBoxes';

export type FireworkBoxLaunch = {
    id: number;
    blockId: string;
    box: FireworkBoxName;
    /** The top of the box in the scene, where the fireworks come out. */
    position: { x: number; y: number; z: number };
};

export type FireworkBoxLaunchState = {
    launches: readonly FireworkBoxLaunch[];
    /**
     * Lights a box. The box entity calls this on a tap and the fireworks
     * scene draws it. Returns false while the same box is still firing.
     */
    launch: (launch: Omit<FireworkBoxLaunch, 'id'>) => boolean;
    /** Called by the fireworks scene when the last ember is out. */
    finish: (id: number) => void;
};

export function createFireworkBoxLaunchStore() {
    let nextId = 1;
    return createStore<FireworkBoxLaunchState>((set, get) => ({
        launches: [],
        launch: (launch) => {
            const { launches } = get();
            if (launches.some(({ blockId }) => blockId === launch.blockId)) {
                return false;
            }
            set({ launches: [...launches, { ...launch, id: nextId }] });
            nextId += 1;
            return true;
        },
        finish: (id) =>
            set(({ launches }) => ({
                launches: launches.filter((launch) => launch.id !== id),
            })),
    }));
}

const stores = new WeakMap<
    GameStateStore,
    ReturnType<typeof createFireworkBoxLaunchStore>
>();

/** One set of launches per garden scene, kept beside its game store. */
export function getFireworkBoxLaunchStore(gameStore: GameStateStore) {
    const existing = stores.get(gameStore);
    if (existing) return existing;
    const created = createFireworkBoxLaunchStore();
    stores.set(gameStore, created);
    return created;
}

export function useFireworkBoxLaunchStore() {
    return getFireworkBoxLaunchStore(useGameStateStore());
}

/** Whether this box is firing, for its lid, its fuse and its outline. */
export function useFireworkBoxFiring(blockId: string) {
    return useStore(useFireworkBoxLaunchStore(), ({ launches }) =>
        launches.some((launch) => launch.blockId === blockId),
    );
}
