import * as ReactQuery from '@tanstack/react-query';
import {
    AppRouterContext,
    type AppRouterInstance,
} from 'next/dist/shared/lib/app-router-context.shared-runtime';
import {
    PathnameContext,
    SearchParamsContext,
} from 'next/dist/shared/lib/hooks-client-context.shared-runtime';
import { type PropsWithChildren, useMemo } from 'react';
import { GameAnalyticsProvider } from '../../../packages/game/src/analytics/GameAnalyticsContext';
import { NotificationsCard } from '../../../packages/game/src/hud/AccountHud';
import { gameCardClassName } from '../../../packages/game/src/shared-ui/game-pieces/GamePieces';

const currentUser = {
    avatarUrl: null,
    birthday: null,
    birthdayLastRewardAt: null,
    birthdayLastUpdatedAt: null,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    displayName: 'Test User',
    email: 'test@example.com',
    id: 'test-user',
    userName: 'test-user',
    whatsNewLastSeenAt: null,
    whatsNewPopupDisabled: false,
};

const nextNavigationRouter = {
    back: () => undefined,
    bfcacheId: 'garden-test',
    forward: () => undefined,
    prefetch: () => undefined,
    push: () => undefined,
    refresh: () => undefined,
    replace: () => undefined,
} satisfies AppRouterInstance;

/**
 * `none` keeps the unread count loading, so the card shows the list's own
 * empty state; `allRead` has loaded an empty unread list.
 */
export type NotificationsCardState = 'none' | 'allRead';

function createQueryClient(state: NotificationsCardState) {
    const queryClient = new ReactQuery.QueryClient({
        defaultOptions: {
            mutations: { retry: false },
            queries: { retry: false, staleTime: Infinity },
        },
    });

    queryClient.setQueryData(['currentUser'], currentUser);
    queryClient.setQueryData(
        [
            'notifications',
            { read: undefined, page: 0, limit: 10, userId: currentUser.id },
        ],
        [],
    );
    if (state === 'allRead') {
        queryClient.setQueryData(['notifications'], []);
    } else {
        void queryClient.prefetchQuery({
            queryKey: ['notifications'],
            queryFn: () => new Promise<never>(() => undefined),
        });
    }

    return queryClient;
}

function Providers({
    children,
    state,
}: PropsWithChildren<{ state: NotificationsCardState }>) {
    const queryClient = useMemo(() => createQueryClient(state), [state]);
    const searchParams = useMemo(() => new URLSearchParams(), []);

    return (
        <AppRouterContext.Provider value={nextNavigationRouter}>
            <PathnameContext.Provider value="/vrt">
                <SearchParamsContext.Provider value={searchParams}>
                    <ReactQuery.QueryClientProvider client={queryClient}>
                        <GameAnalyticsProvider capture={() => undefined}>
                            {children}
                        </GameAnalyticsProvider>
                    </ReactQuery.QueryClientProvider>
                </SearchParamsContext.Provider>
            </PathnameContext.Provider>
        </AppRouterContext.Provider>
    );
}

export function NotificationsCardStory({
    state = 'none',
}: {
    state?: NotificationsCardState;
}) {
    return (
        <Providers state={state}>
            <div className="p-4">
                <div
                    className={`${gameCardClassName} w-[min(24rem,calc(100vw-1rem))] overflow-hidden`}
                    data-testid="notifications-card"
                >
                    <NotificationsCard onNotificationSelected={() => {}} />
                </div>
            </div>
        </Providers>
    );
}
