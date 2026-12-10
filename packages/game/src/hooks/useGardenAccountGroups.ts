import { clientAuthenticated } from '@gredice/client';
import { collectCursorPages } from '@gredice/js/paginationClient';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { useGardensKeys } from './useGardens';

export const gardenAccountGroupsKeys = [...useGardensKeys, 'accountGroups'];

export function gardenAccountGroupsQueryOptions() {
    return queryOptions({
        queryKey: gardenAccountGroupsKeys,
        queryFn: async () => {
            const endpoint = clientAuthenticated().api.accounts.gardens;
            const first = await endpoint.$get({ query: {} });
            if (first.status === 401) return null;
            return collectCursorPages(async (cursor) => {
                const response = cursor
                    ? await endpoint.$get({ query: { cursor } })
                    : first;
                if (!response.ok)
                    throw new Error(
                        `Failed to fetch account garden groups: ${response.status}`,
                    );
                return response.json();
            });
        },
        retry: false,
        staleTime: 1000 * 60 * 5,
    });
}

export function useGardenAccountGroups(disabled?: boolean) {
    return useQuery({
        ...gardenAccountGroupsQueryOptions(),
        enabled: !disabled,
    });
}

export type GardenAccountGroups = NonNullable<
    ReturnType<typeof useGardenAccountGroups>['data']
>;
