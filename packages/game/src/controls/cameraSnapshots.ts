import { useStore } from 'zustand';
import { createStore } from 'zustand/vanilla';
import { type GameStateStore, useGameStateStore } from '../useGameState';
import type { GameCameraSnapshot } from './GameCameraRigApi';

function createCameraSnapshots() {
    return createStore<GameCameraSnapshot | null>(() => null);
}

// Like the HUD's close-up frame, the pose belongs to one game. Only pose
// readers need synchronous notifications on every pan and zoom step.
const snapshots = new WeakMap<
    GameStateStore,
    ReturnType<typeof createCameraSnapshots>
>();

export function getCameraSnapshots(game: GameStateStore) {
    let store = snapshots.get(game);
    if (!store) {
        store = createCameraSnapshots();
        snapshots.set(game, store);
    }
    return store;
}

export function useCameraSnapshots() {
    return getCameraSnapshots(useGameStateStore());
}

export function useCameraSnapshot<T>(
    read: (snapshot: GameCameraSnapshot | null) => T,
) {
    return useStore(useCameraSnapshots(), read);
}
