import * as ReactQuery from '@tanstack/react-query';
import { NuqsTestingAdapter } from 'nuqs/adapters/testing';
import { useMemo } from 'react';
import { GameAnalyticsProvider } from '../../../packages/game/src/analytics/GameAnalyticsContext';
import { currentGardenKeys } from '../../../packages/game/src/hooks/useCurrentGarden';
import { useShoppingCart } from '../../../packages/game/src/hooks/useShoppingCart';
import { RaisedBedOnboardingModal } from '../../../packages/game/src/hud/RaisedBedOnboardingModal';
import { RaisedBedField } from '../../../packages/game/src/hud/raisedBed/RaisedBedField';
import {
    createGameState as createTestGameState,
    GameStateContext as TestGameStateContext,
    useGameState,
} from '../../../packages/game/src/useGameState';
import { onboardingSorts } from './raisedBedOnboardingFixtureData';

const now = '2026-06-11T00:00:00.000Z';
const gardenId = 101;
const raisedBedId = 201;

function createOnboardingQueryClient() {
    const queryClient = new ReactQuery.QueryClient({
        defaultOptions: {
            queries: { retry: false, staleTime: Infinity },
        },
    });
    const garden = {
        id: gardenId,
        name: 'Test garden',
        isSandbox: false,
        backgroundPalette: 'default',
        farmId: null,
        location: { lat: 45.739, lon: 16.572 },
        raisedBeds: [
            {
                id: raisedBedId,
                name: 'Početna gredica',
                blockId: 'raised-bed-1',
                physicalId: '1',
                fields: [],
                appliedOperations: [],
                status: 'new',
                abandonReason: null,
                isValid: true,
                orientation: 'horizontal',
                createdAt: now,
                updatedAt: now,
            },
        ],
        stacks: [
            {
                position: { x: 0, y: 0, z: 0 },
                blocks: [
                    {
                        id: 'raised-bed-1',
                        name: 'Raised_Bed',
                        rotation: 0,
                    },
                ],
            },
        ],
    };

    queryClient.setQueryData(['currentUser'], { id: 'test-user' });
    queryClient.setQueryData(['gardens'], [{ id: gardenId }]);
    queryClient.setQueryData(currentGardenKeys('summer', gardenId), garden);
    queryClient.setQueryData(['shopping-cart'], {
        allowPurchase: true,
        hasDeliverableItems: false,
        id: 1,
        items: [],
        notes: [],
        total: 0,
        totalSunflowers: 0,
    });
    queryClient.setQueryData(['sorts'], onboardingSorts);

    return queryClient;
}

function OnboardingHandoffBed() {
    const view = useGameState((state) => state.view);
    const { data: cart } = useShoppingCart();
    if (view !== 'closeup') {
        return null;
    }

    return (
        <div className="mx-auto h-[40rem] w-[16rem]" data-testid="editable-bed">
            <output data-testid="saved-cart-total">{cart?.total}</output>
            <RaisedBedField gardenId={gardenId} raisedBedId={raisedBedId} />
        </div>
    );
}

function RaisedBedOnboardingModalFrame({
    autoOpen = true,
    showTrigger,
    showHandoffBed,
}: {
    autoOpen?: boolean;
    showTrigger?: boolean;
    showHandoffBed?: boolean;
}) {
    const queryClient = useMemo(() => createOnboardingQueryClient(), []);
    const gameStore = useMemo(
        () =>
            createTestGameState({
                appBaseUrl: 'http://localhost',
                freezeTime: new Date('2026-06-11T12:00:00.000Z'),
                isMock: false,
                winterMode: 'summer',
            }),
        [],
    );

    return (
        <NuqsTestingAdapter>
            <ReactQuery.QueryClientProvider client={queryClient}>
                <TestGameStateContext.Provider value={gameStore}>
                    <GameAnalyticsProvider capture={() => undefined}>
                        <div className="min-h-dvh bg-green-950/20">
                            <RaisedBedOnboardingModal
                                autoOpen={autoOpen}
                                enabled
                                showTrigger={showTrigger}
                            />
                            {showHandoffBed && <OnboardingHandoffBed />}
                        </div>
                    </GameAnalyticsProvider>
                </TestGameStateContext.Provider>
            </ReactQuery.QueryClientProvider>
        </NuqsTestingAdapter>
    );
}

export function RaisedBedOnboardingModalStory() {
    return <RaisedBedOnboardingModalFrame />;
}

export function RaisedBedOnboardingModalReopenStory() {
    return <RaisedBedOnboardingModalFrame autoOpen={false} showTrigger />;
}

export function RaisedBedOnboardingModalEventStory() {
    return <RaisedBedOnboardingModalFrame autoOpen={false} />;
}

export function RaisedBedOnboardingHandoffStory() {
    return <RaisedBedOnboardingModalFrame showHandoffBed />;
}
