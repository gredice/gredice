import { useEffect } from 'react';
import { useGameStateStore } from '../useGameState';
import { type GameThemeOwner, gameThemeSource } from './gameThemeSource';

export function useGameThemeScene(owner: GameThemeOwner | undefined) {
    const store = useGameStateStore();
    useEffect(() => {
        if (owner) {
            return gameThemeSource.register(owner, store);
        }
    }, [owner, store]);
}

export function GameThemeScene({ owner }: { owner: GameThemeOwner }) {
    useGameThemeScene(owner);
    return null;
}
