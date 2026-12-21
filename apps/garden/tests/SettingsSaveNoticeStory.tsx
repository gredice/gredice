import * as ReactQuery from '@tanstack/react-query';
import { type PropsWithChildren, useMemo, useState } from 'react';
import { GameAnalyticsProvider } from '../../../packages/game/src/analytics/GameAnalyticsContext';
import { GardenNameCard } from '../../../packages/game/src/modals/components/GardenNameCard';
import { UserProfileCard } from '../../../packages/game/src/modals/components/UserProfileCard';
import {
    createGameState,
    GameStateContext,
} from '../../../packages/game/src/useGameState';

const settingsSaveNoticeUser = {
    avatarUrl: null,
    birthday: null,
    birthdayLastRewardAt: null,
    birthdayLastUpdatedAt: null,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    displayName: 'Vrtlarica',
    email: 'test@example.com',
    id: 'test-user',
    userName: 'test-user',
    whatsNewLastSeenAt: null,
    whatsNewPopupDisabled: false,
};

const gardens = [
    { id: 42, name: 'Prvi vrt' },
    { id: 43, name: 'Drugi vrt' },
];

function Providers({ children }: PropsWithChildren) {
    const queryClient = useMemo(() => {
        const client = new ReactQuery.QueryClient({
            defaultOptions: {
                mutations: { retry: false },
                queries: { retry: false, staleTime: Infinity },
            },
        });
        client.setQueryData(['currentUser'], settingsSaveNoticeUser);
        return client;
    }, []);
    const gameState = useMemo(
        () =>
            createGameState({
                appBaseUrl: 'http://localhost',
                freezeTime: new Date('2026-08-12T10:00:00.000Z'),
                isMock: false,
                winterMode: 'summer',
            }),
        [],
    );

    return (
        <ReactQuery.QueryClientProvider client={queryClient}>
            <GameStateContext.Provider value={gameState}>
                <GameAnalyticsProvider capture={() => undefined}>
                    {children}
                </GameAnalyticsProvider>
            </GameStateContext.Provider>
        </ReactQuery.QueryClientProvider>
    );
}

/**
 * The garden name card of the selected garden, with a switch to another
 * garden that keeps the card mounted, and the profile card.
 */
export function SettingsSaveNoticeStory() {
    const [gardenIndex, setGardenIndex] = useState(0);
    const garden = gardens[gardenIndex] ?? gardens[0];

    return (
        <Providers>
            <div className="flex w-[28rem] flex-col gap-4 p-4">
                <button
                    onClick={() => setGardenIndex((index) => (index + 1) % 2)}
                    type="button"
                >
                    Promijeni vrt
                </button>
                {garden ? (
                    <GardenNameCard
                        gardenId={garden.id}
                        gardenName={garden.name}
                    />
                ) : null}
                <UserProfileCard />
            </div>
        </Providers>
    );
}
