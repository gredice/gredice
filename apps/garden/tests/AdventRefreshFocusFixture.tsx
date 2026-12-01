import { useState } from 'react';
import { GameFlagsContext } from '../../../packages/game/src/GameFlagsContext';
import { getAdventSimulationCalendar } from '../../../packages/game/src/hud/adventDateSimulation';
import { AdventCalendarFlow } from '../../../packages/game/src/modals/advent/AdventCalendarFlow';
import { GameModal } from '../../../packages/game/src/shared-ui/game-modal';
import {
    createGameState,
    GameStateContext,
} from '../../../packages/game/src/useGameState';

const date = new Date('2026-12-12T12:00:00+01:00');
const calendar = getAdventSimulationCalendar(date, []);

export function AdventRefreshFocusFixture({
    redesign,
    refreshFailed,
}: {
    redesign: boolean;
    refreshFailed: boolean;
}) {
    const [store] = useState(() =>
        createGameState({ appBaseUrl: '', freezeTime: date, isMock: true }),
    );

    return (
        <GameStateContext.Provider value={store}>
            <GameFlagsContext.Provider
                value={{ enableAdventCalendarRedesignFlag: redesign }}
            >
                <GameModal title="Adventski kalendar" open>
                    <AdventCalendarFlow
                        calendar={calendar}
                        openDay={async () => {
                            throw new Error(
                                'Opening a reward is outside this test',
                            );
                        }}
                        refresh={() => undefined}
                        refreshFailed={refreshFailed}
                        simulated
                    />
                </GameModal>
            </GameFlagsContext.Provider>
        </GameStateContext.Provider>
    );
}
