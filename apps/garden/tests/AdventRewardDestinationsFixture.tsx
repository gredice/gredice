import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
    AppRouterContext,
    type AppRouterInstance,
} from 'next/dist/shared/lib/app-router-context.shared-runtime';
import {
    PathnameContext,
    SearchParamsContext,
} from 'next/dist/shared/lib/hooks-client-context.shared-runtime';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import { useMemo, useState } from 'react';
import { GameFlagsContext } from '../../../packages/game/src/GameFlagsContext';
import { AdventHud } from '../../../packages/game/src/hud/AdventHud';
import { AdventModal } from '../../../packages/game/src/modals/advent/AdventModal';
import {
    createGameState,
    GameStateContext,
} from '../../../packages/game/src/useGameState';

const pathname = '/pregled-vrta';

export function AdventRewardDestinationsFixture({
    withGarden,
    accountId,
}: {
    withGarden: boolean;
    accountId: string;
}) {
    const [queryClient] = useState(() => {
        const client = new QueryClient();
        client.setQueryData(['currentUser'], {
            id: 'advent-destination-user',
            isTemporary: false,
        });
        client.setQueryData(['accounts', 'current'], {
            id: accountId,
        });
        return client;
    });
    const [gameStore] = useState(() =>
        createGameState({ appBaseUrl: '', isMock: false, freezeTime: null }),
    );
    const [destination, setDestination] = useState(
        () => `${pathname}?${withGarden ? 'vrt=1&' : ''}advent=open`,
    );
    const router = useMemo(
        () =>
            ({
                back: () => undefined,
                bfcacheId: 'advent-destinations-test',
                forward: () => undefined,
                prefetch: () => undefined,
                push: () => undefined,
                refresh: () => undefined,
                replace: setDestination,
            }) satisfies AppRouterInstance,
        [],
    );
    const params = new URL(destination, 'https://vrt.gredice.com').searchParams;

    return (
        <AppRouterContext.Provider value={router}>
            <PathnameContext.Provider value={pathname}>
                <SearchParamsContext.Provider value={params}>
                    <NuqsTestingAdapter hasMemory searchParams={params}>
                        <QueryClientProvider client={queryClient}>
                            <GameStateContext.Provider value={gameStore}>
                                <GameFlagsContext.Provider
                                    value={{
                                        enableAdventCalendarRedesignFlag: true,
                                    }}
                                >
                                    <AdventHud />
                                    <AdventModal />
                                    <output data-testid="reward-destination">
                                        {destination}
                                    </output>
                                </GameFlagsContext.Provider>
                            </GameStateContext.Provider>
                        </QueryClientProvider>
                    </NuqsTestingAdapter>
                </SearchParamsContext.Provider>
            </PathnameContext.Provider>
        </AppRouterContext.Provider>
    );
}
