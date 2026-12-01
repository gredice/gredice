import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
    AppRouterContext,
    type AppRouterInstance,
} from 'next/dist/shared/lib/app-router-context.shared-runtime';
import {
    PathnameContext,
    SearchParamsContext,
} from 'next/dist/shared/lib/hooks-client-context.shared-runtime';
import { useMemo, useState, useSyncExternalStore } from 'react';
import { GameFlagsContext } from '../../../packages/game/src/GameFlagsContext';
import { AdventDateSimulationProvider } from '../../../packages/game/src/hud/AdventDateSimulationProvider';
import { AdventHud } from '../../../packages/game/src/hud/AdventHud';
import { AdventDateControl } from '../../../packages/game/src/hud/components/AdventDateControl';
import { AdventModal } from '../../../packages/game/src/modals/advent/AdventModal';
import {
    createGameState,
    GameStateContext,
} from '../../../packages/game/src/useGameState';

export function AdventDateSimulationFixture({
    previewAt = '2026-12-12T12:00:00+01:00',
    redesign = false,
    debug = true,
    dateSimulation = true,
    showControls = false,
}: {
    previewAt?: string | null;
    redesign?: boolean;
    debug?: boolean;
    dateSimulation?: boolean;
    showControls?: boolean;
}) {
    const [previewDate] = useState(() =>
        previewAt ? new Date(previewAt) : null,
    );
    const [queryClient] = useState(() => {
        const client = new QueryClient();
        client.setQueryData(['currentUser'], {
            id: 'real-user',
            isTemporary: false,
        });
        client.setQueryData(['accounts', 'current'], {
            id: 'real-account',
        });
        return client;
    });
    const [gameStore] = useState(() =>
        createGameState({
            appBaseUrl: '',
            isMock: false,
            freezeTime: previewDate,
        }),
    );
    const sceneDate = useSyncExternalStore(
        gameStore.subscribe,
        () => gameStore.getState().freezeTime,
    );
    const timeOfDay = useSyncExternalStore(
        gameStore.subscribe,
        () => gameStore.getState().timeOfDay,
    );
    const [searchParams, setSearchParams] = useState(
        () => new URLSearchParams(),
    );
    const router = useMemo(
        () =>
            ({
                back: () => undefined,
                bfcacheId: 'advent-preview-test',
                forward: () => undefined,
                prefetch: () => undefined,
                push: () => undefined,
                refresh: () => undefined,
                replace: (href) =>
                    setSearchParams(
                        new URL(href, window.location.origin).searchParams,
                    ),
            }) satisfies AppRouterInstance,
        [],
    );
    return (
        <AppRouterContext.Provider value={router}>
            <PathnameContext.Provider value="/vrt">
                <SearchParamsContext.Provider value={searchParams}>
                    <QueryClientProvider client={queryClient}>
                        <GameStateContext.Provider value={gameStore}>
                            <GameFlagsContext.Provider
                                value={{
                                    enableDebugHudFlag: debug,
                                    enableAdventCalendarDateSimulationFlag:
                                        dateSimulation,
                                    enableAdventCalendarRedesignFlag: redesign,
                                }}
                            >
                                <AdventDateSimulationProvider>
                                    <AdventHud />
                                    <AdventModal />
                                    {showControls && (
                                        <>
                                            <AdventDateControl />
                                            <output
                                                data-testid="scene-clock"
                                                data-time-of-day={timeOfDay}
                                            >
                                                {sceneDate?.toISOString() ??
                                                    'live'}
                                            </output>
                                        </>
                                    )}
                                    <button
                                        type="button"
                                        onClick={() =>
                                            gameStore
                                                .getState()
                                                .setFreezeTime(null)
                                        }
                                    >
                                        Reset time
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() =>
                                            gameStore
                                                .getState()
                                                .setFreezeTime(previewDate)
                                        }
                                    >
                                        Freeze time
                                    </button>
                                </AdventDateSimulationProvider>
                            </GameFlagsContext.Provider>
                        </GameStateContext.Provider>
                    </QueryClientProvider>
                </SearchParamsContext.Provider>
            </PathnameContext.Provider>
        </AppRouterContext.Provider>
    );
}
