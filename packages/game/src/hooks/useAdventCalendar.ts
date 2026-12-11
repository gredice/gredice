import { clientAuthenticated, clientPublic } from '@gredice/client';
import { focusManager, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { getAdventRefreshAt } from '../hud/adventCalendarPeriod';
import { useGameState } from '../useGameState';
import {
    AdventRequestError,
    adventCalendarQuery,
    isAdventAuthorityError,
} from './adventCampaignRequests';
import { currentAccountKeys, useCurrentAccount } from './useCurrentAccount';
import { useCurrentUser } from './useCurrentUser';

export const adventDiscoveryKey = ['occasions', 'advent', 'active'];

export function useAdventCalendar(live = true) {
    const enabled = useGameState(
        (state) =>
            live &&
            state.authenticatedGardenQueriesEnabled &&
            !state.isMock &&
            state.localSandboxStorageKey === null,
    );
    const user = useCurrentUser(enabled);
    const userId =
        enabled && user.isSuccess && !user.data?.isTemporary
            ? user.data?.id
            : null;
    const account = useCurrentAccount(Boolean(userId));
    const queryClient = useQueryClient();
    const discovery = useQuery({
        queryKey: adventDiscoveryKey,
        queryFn: async ({ signal }) => {
            const response =
                await clientPublic().api.occasions.advent.active.$get(
                    {},
                    { init: { signal } },
                );
            if (!response.ok) throw await AdventRequestError.from(response);
            return response.json();
        },
        enabled: Boolean(userId),
        retry: false,
        staleTime: 30_000,
        refetchOnWindowFocus: 'always',
        refetchOnReconnect: 'always',
    });
    const campaign = discovery.isSuccess ? discovery.data.campaign : null;
    const campaignId = campaign?.id;
    const accountId = account.isSuccess ? account.data?.id : undefined;
    const scope =
        campaignId && accountId && userId
            ? { campaignId, accountId, userId }
            : null;
    const request = adventCalendarQuery(scope);
    const calendarQuery = useQuery({
        ...request,
        queryFn: async (context) => {
            try {
                return await request.queryFn(context);
            } catch (error) {
                if (error instanceof AdventRequestError) {
                    if (error.code === 'ADVENT_ACCOUNT_CHANGED') {
                        void queryClient.invalidateQueries({
                            queryKey: currentAccountKeys,
                        });
                    } else if (error.code === 'ADVENT_CAMPAIGN_NOT_FOUND') {
                        void queryClient.invalidateQueries({
                            queryKey: adventDiscoveryKey,
                        });
                    }
                }
                throw error;
            }
        },
        enabled: Boolean(scope),
        staleTime: 30_000,
        refetchOnReconnect: 'always',
        refetchOnWindowFocus: 'always',
        retry: false,
    });

    // The calendar can change without a player action at its next time boundary.
    const refreshAt = getAdventRefreshAt(
        campaign,
        discovery.dataUpdatedAt,
        calendarQuery.data?.days,
    );
    useEffect(() => {
        if (!userId || refreshAt === null) return;

        const delay = Math.max(0, refreshAt - Date.now());
        if (delay > 2_147_483_647) return;

        const timeout = setTimeout(() => {
            if (!focusManager.isFocused()) return;
            const options = { cancelRefetch: false };
            void queryClient.invalidateQueries(
                { queryKey: adventDiscoveryKey, exact: true },
                options,
            );
            if (campaignId && accountId) {
                void queryClient.invalidateQueries(
                    {
                        queryKey: adventCalendarQuery({
                            campaignId,
                            accountId,
                            userId,
                        }).queryKey,
                        exact: true,
                    },
                    options,
                );
            }
        }, delay);
        return () => clearTimeout(timeout);
    }, [accountId, campaignId, queryClient, refreshAt, userId]);

    const visible = Boolean(
        scope && !isAdventAuthorityError(calendarQuery.error),
    );

    return {
        ...calendarQuery,
        scope: visible ? scope : null,
        data: visible ? calendarQuery.data : undefined,
    };
}

export function useAdventCalendar2025(live = true) {
    const enabled = useGameState(
        (state) =>
            live &&
            state.authenticatedGardenQueriesEnabled &&
            !state.isMock &&
            state.localSandboxStorageKey === null,
    );
    const { data: user } = useCurrentUser(enabled);
    const { data: account } = useCurrentAccount(enabled && Boolean(user));
    return useQuery({
        queryKey: [
            'occasions',
            'advent',
            'calendar-2025',
            account?.id,
            user?.id,
        ],
        enabled: enabled && Boolean(account && user),
        staleTime: 5 * 60_000,
        queryFn: async ({ signal }) => {
            if (!account?.id)
                throw new Error('Historical Advent account is unavailable');
            const response = await clientAuthenticated().api.occasions.advent[
                'calendar-2025'
            ].$get(
                { query: { expectedAccountId: account.id } },
                { init: { signal } },
            );
            if (!response.ok) throw await AdventRequestError.from(response);
            return response.json();
        },
    });
}
