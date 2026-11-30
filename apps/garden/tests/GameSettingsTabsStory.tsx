import { useMemo } from 'react';
import { GameTab } from '../../../packages/game/src/modals/components/GameTab';
import { SoundTab } from '../../../packages/game/src/modals/components/SoundTab';
import {
    createGameState,
    GameStateContext,
} from '../../../packages/game/src/useGameState';

/**
 * The game and sound settings pages of the overview, on a fresh game
 * state, with the quality set to custom so its advanced settings show.
 */
export function GameSettingsTabsStory() {
    const gameState = useMemo(() => {
        const state = createGameState({
            appBaseUrl: '',
            freezeTime: new Date('2026-06-01T12:00:00.000Z'),
            isMock: false,
        });
        state.getState().setGameQualitySetting('custom');
        return state;
    }, []);

    return (
        <div
            className="flex max-w-2xl flex-col gap-6 bg-background p-4 text-foreground"
            data-testid="settings-tabs"
        >
            <GameStateContext.Provider value={gameState}>
                <GameTab />
                <SoundTab />
            </GameStateContext.Provider>
        </div>
    );
}
