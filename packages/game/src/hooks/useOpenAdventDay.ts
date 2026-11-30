import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useGameState } from '../useGameState';
import {
    type AdventCalendar,
    type AdventReceipt,
    AdventRequestError,
    type AdventScope,
    adventCalendarQuery,
    openAdventDayWithRecovery,
    postAdventDay,
} from './adventCampaignRequests';
import { adventDiscoveryKey } from './useAdventCalendar';
import { currentAccountKeys } from './useCurrentAccount';
import { currentGardenKeys } from './useCurrentGarden';
import { inventoryQueryKey } from './useInventory';

export function useOpenAdventDay(scope: AdventScope) {
    const queryClient = useQueryClient();
    const winterMode = useGameState((state) => state.winterMode);
    const request = adventCalendarQuery(scope);

    async function readDayFromServer(day: number) {
        // A read already in flight may have started before the attempted grant.
        await queryClient.cancelQueries({
            queryKey: request.queryKey,
            exact: true,
        });
        const calendar = await queryClient.fetchQuery({
            ...request,
            retry: false,
            staleTime: 0,
        });
        return calendar.days.find((entry) => entry.day === day);
    }

    return useMutation({
        retry: false,
        mutationFn: async ({
            day,
            verifyFirst = false,
        }: {
            day: number;
            verifyFirst?: boolean;
        }) => {
            if (verifyFirst) {
                const current = await readDayFromServer(day);
                if (current?.receipt) return current.receipt;
                if (current?.status !== 'available')
                    throw new AdventRequestError(409, 'ADVENT_DAY_UNAVAILABLE');
            }

            return openAdventDayWithRecovery(
                () => postAdventDay(scope, day),
                async () => (await readDayFromServer(day))?.receipt ?? null,
            );
        },
        onError: (error) => {
            if (!(error instanceof AdventRequestError)) return;
            if (error.code === 'ADVENT_ACCOUNT_CHANGED') {
                void queryClient.invalidateQueries({
                    queryKey: currentAccountKeys,
                });
            } else if (error.status === 404) {
                void queryClient.invalidateQueries({
                    queryKey: adventDiscoveryKey,
                });
            } else if (error.code === 'ADVENT_DAY_UNAVAILABLE') {
                void queryClient.invalidateQueries({
                    queryKey: request.queryKey,
                });
            }
        },
        onSuccess: (receipt: AdventReceipt) => {
            // Both the POST and the recovery read return a confirmed receipt.
            queryClient.setQueryData<AdventCalendar>(
                request.queryKey,
                (calendar) => {
                    if (!calendar) return calendar;
                    const existing = calendar.days.find(
                        (day) => day.day === receipt.day,
                    );
                    if (!existing || existing.status === 'opened')
                        return calendar;
                    return {
                        ...calendar,
                        openedCount: calendar.openedCount + 1,
                        days: calendar.days.map((day) =>
                            day.day === receipt.day
                                ? { ...day, status: 'opened', receipt }
                                : day,
                        ),
                    };
                },
            );
            void queryClient.invalidateQueries({ queryKey: request.queryKey });
            void queryClient.invalidateQueries({
                queryKey: currentAccountKeys,
            });
            void queryClient.invalidateQueries({
                queryKey: currentGardenKeys(winterMode),
            });
            void queryClient.invalidateQueries({ queryKey: inventoryQueryKey });
        },
    });
}
