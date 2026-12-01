import { defaultGameBackgroundPaletteKey } from '@gredice/js/gameBackground';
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
import { useState } from 'react';
import { GardenOverview2DMap } from '../../../packages/game/src/GardenOverview2DMap';
import {
    type CurrentGarden,
    currentGardenKeys,
} from '../../../packages/game/src/hooks/useCurrentGarden';
import { gardenAccountGroupsKeys } from '../../../packages/game/src/hooks/useGardenAccountGroups';
import { useGardensKeys } from '../../../packages/game/src/hooks/useGardens';
import { GiftBoxModal } from '../../../packages/game/src/modals/GiftBoxModal';
import { createGardenPosition } from '../../../packages/game/src/types/Stack';
import {
    createGameState,
    GameStateContext,
} from '../../../packages/game/src/useGameState';

const pathname = '/pregled-vrta';
const searchParams = new URLSearchParams({ vrt: '1' });
const router = {
    back: () => undefined,
    bfcacheId: 'gift-box-test',
    forward: () => undefined,
    prefetch: () => undefined,
    push: () => undefined,
    refresh: () => undefined,
    replace: () => undefined,
} satisfies AppRouterInstance;

const garden = {
    id: 1,
    name: 'Testni vrt',
    isSandbox: false,
    isPublic: false,
    homeCamera: null,
    backgroundPalette: defaultGameBackgroundPaletteKey,
    stacks: [
        {
            position: createGardenPosition(0, 0, 0),
            blocks: [
                {
                    id: 'advent-test-gift',
                    name: 'GiftBox_RedWhite',
                    rotation: 0,
                },
            ],
        },
    ],
    raisedBeds: [],
    location: { lat: 45.8, lon: 16 },
} satisfies CurrentGarden;

export function GiftBoxModalFixture() {
    const [queryClient] = useState(() => {
        const client = new QueryClient();
        client.setQueryData(useGardensKeys, [garden]);
        client.setQueryData(gardenAccountGroupsKeys, []);
        client.setQueryData(currentGardenKeys('summer', garden.id), garden);
        return client;
    });
    const [gameStore] = useState(() =>
        createGameState({ appBaseUrl: '', isMock: false, freezeTime: null }),
    );
    return (
        <AppRouterContext.Provider value={router}>
            <PathnameContext.Provider value={pathname}>
                <SearchParamsContext.Provider value={searchParams}>
                    <NuqsTestingAdapter hasMemory searchParams={searchParams}>
                        <QueryClientProvider client={queryClient}>
                            <GameStateContext.Provider value={gameStore}>
                                <div className="relative h-[500px]">
                                    <GardenOverview2DMap
                                        blockData={[]}
                                        enableGiftBoxSelection
                                        garden={garden}
                                    />
                                </div>
                                <GiftBoxModal />
                            </GameStateContext.Provider>
                        </QueryClientProvider>
                    </NuqsTestingAdapter>
                </SearchParamsContext.Provider>
            </PathnameContext.Provider>
        </AppRouterContext.Provider>
    );
}
