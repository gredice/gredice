import { clientPublic } from '@gredice/client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getAdventRefreshInterval } from '../hud/adventCalendarPeriod';
import { useGameState } from '../useGameState';
import {
    AdventRequestError,
    adventCalendarQuery,
    isAdventAuthorityError,
} from './adventCampaignRequests';
import { currentAccountKeys, useCurrentAccount } from './useCurrentAccount';
import { useCurrentUser } from './useCurrentUser';

export const adventDiscoveryKey = ['occasions', 'advent', 'active'];
const failedRefreshInterval = 60_000;

export function useAdventCalendar() {
    const enabled = useGameState(
        (state) =>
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
        enabled: Boolean(userId),
        retry: false,
        staleTime: 30_000,
        refetchOnWindowFocus: 'always',
        refetchOnReconnect: 'always',
        refetchInterval: ({ state }) =>
            state.status === 'error'
                ? failedRefreshInterval
                : getAdventRefreshInterval(
                      state.data?.campaign,
                      state.dataUpdatedAt,
                  ),
        queryFn: async ({ signal }) => {
            const response =
                await clientPublic().api.occasions.advent.active.$get(
                    {},
                    { init: { signal } },
                );
            if (!response.ok) throw await AdventRequestError.from(response);
            return response.json();
        },
    });
    const campaign = discovery.isSuccess ? discovery.data.campaign : null;
    const scope =
        userId &&
        account.isSuccess &&
        account.data?.id &&
        campaign?.status === 'active'
            ? {
                  campaignId: campaign.id,
                  accountId: account.data.id,
                  userId,
              }
            : null;
    const request = adventCalendarQuery(scope);
    const calendarQuery = useQuery({
        ...request,
        enabled: Boolean(scope),
        staleTime: 30_000,
        refetchOnReconnect: 'always',
        refetchOnWindowFocus: 'always',
        retry: false,
        refetchInterval: ({ state }) =>
            state.status === 'error'
                ? failedRefreshInterval
                : getAdventRefreshInterval(
                      state.data?.campaign,
                      state.dataUpdatedAt,
                  ),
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
    });
    const visible = Boolean(
        scope &&
            !isAdventAuthorityError(calendarQuery.error) &&
            (!calendarQuery.data ||
                calendarQuery.data.campaign.status === 'active'),
    );

    return {
        ...calendarQuery,
        scope: visible ? scope : null,
        data: visible ? calendarQuery.data : undefined,
    };
}
