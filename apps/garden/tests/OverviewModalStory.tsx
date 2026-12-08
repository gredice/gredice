import * as ReactQuery from '@tanstack/react-query';
import {
    AppRouterContext,
    type AppRouterInstance,
} from 'next/dist/shared/lib/app-router-context.shared-runtime';
import {
    PathnameContext,
    SearchParamsContext,
} from 'next/dist/shared/lib/hooks-client-context.shared-runtime';
import { useMemo } from 'react';
import { currentAccountKeys } from '../../../packages/game/src/hooks/useCurrentAccount';
import { dailyRewardKeys } from '../../../packages/game/src/hooks/useDailyReward';
import {
    type SunflowerPackageCatalog,
    sunflowerPackageKeys,
} from '../../../packages/game/src/hooks/useSunflowerPackages';
import { OverviewModal } from '../../../packages/game/src/modals/OverviewModal';

const dailyRewards = [5, 10, 15, 20, 25, 50, 50];

function createOverviewModalQueryClient(dailyRewardDay?: number) {
    const queryClient = new ReactQuery.QueryClient({
        defaultOptions: {
            queries: { retry: false, staleTime: Infinity },
        },
    });
    queryClient.setQueryData(['currentUser'], {
        avatarUrl: null,
        displayName: 'Test User',
        id: 'test-user',
        userName: 'test@example.com',
    });
    if (dailyRewardDay) {
        queryClient.setQueryData(currentAccountKeys, {
            id: 'test-account',
            name: 'Test Account',
            sunflowers: { amount: 9034, history: [], nextCursor: null },
        });
        // The days before `dailyRewardDay` are claimed and it is due today.
        queryClient.setQueryData(dailyRewardKeys, {
            canClaim: true,
            current: {
                amount: dailyRewards[dailyRewardDay - 1],
                day: dailyRewardDay,
            },
            expiresAt: '2026-12-02T23:00:00.000Z',
            next: {
                amount: dailyRewards[Math.min(dailyRewardDay, 6)],
                day: Math.min(dailyRewardDay + 1, 7),
            },
            streak: dailyRewards
                .slice(0, dailyRewardDay - 1)
                .map((amount, index) => ({
                    amount,
                    claimedAt: '2026-11-30T08:00:00.000Z',
                    day: index + 1,
                })),
        });
        queryClient.setQueryData(sunflowerPackageKeys, {
            groups: { initialOffer: [], main: [], upsell: [] },
            packages: [],
        } satisfies SunflowerPackageCatalog);
    }
    return queryClient;
}

export function OverviewModalStory({
    dailyRewardDay,
    section = 'test',
}: {
    /**
     * Seeds the account and a daily reward that is due on this day, for
     * the `suncokreti` section.
     */
    dailyRewardDay?: number;
    /** The `pregled` section the modal opens on. */
    section?: string;
} = {}) {
    const queryClient = useMemo(
        () => createOverviewModalQueryClient(dailyRewardDay),
        [dailyRewardDay],
    );
    const router = useMemo(
        () =>
            ({
                back: () => undefined,
                bfcacheId: 'overview-modal-test',
                forward: () => undefined,
                prefetch: () => undefined,
                push: () => undefined,
                refresh: () => undefined,
                replace: () => undefined,
            }) satisfies AppRouterInstance,
        [],
    );
    const searchParams = useMemo(
        () => new URLSearchParams({ pregled: section }),
        [section],
    );

    return (
        <AppRouterContext.Provider value={router}>
            <PathnameContext.Provider value="/">
                <SearchParamsContext.Provider value={searchParams}>
                    <ReactQuery.QueryClientProvider client={queryClient}>
                        <OverviewModal />
                    </ReactQuery.QueryClientProvider>
                </SearchParamsContext.Provider>
            </PathnameContext.Provider>
        </AppRouterContext.Provider>
    );
}
