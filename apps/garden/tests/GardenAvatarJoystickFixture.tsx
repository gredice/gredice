import { useState } from 'react';
import { GardenAvatarJoystick } from '../../../packages/game/src/hud/GardenAvatarJoystick';
import {
    createGameState,
    GameStateContext,
    useDisposeGameStateStore,
    useGameState,
} from '../../../packages/game/src/useGameState';

function MoveInputReadout() {
    const input = useGameState((state) => state.gardenAvatarMoveInput);
    return (
        <output
            data-forward={input.forward.toFixed(2)}
            data-right={input.right.toFixed(2)}
            data-testid="move-input"
        />
    );
}

export function GardenAvatarJoystickFixture() {
    const [store] = useState(() =>
        createGameState({
            appBaseUrl: '',
            freezeTime: null,
            isMock: true,
            winterMode: 'summer',
        }),
    );
    useDisposeGameStateStore(store);
    return (
        <GameStateContext.Provider value={store}>
            <div className="grid h-screen w-screen place-items-center">
                <GardenAvatarJoystick />
                <MoveInputReadout />
            </div>
        </GameStateContext.Provider>
    );
}
