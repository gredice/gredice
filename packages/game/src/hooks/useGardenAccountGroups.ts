import { clientAuthenticated } from '@gredice/client';
import { collectCursorPages } from '@gredice/js/paginationClient';
import { useQuery } from '@tanstack/react-query';
import { useGardensKeys } from './useGardens';

export const gardenAccountGroupsKeys = [...useGardensKeys, 'accountGroups'];

export function useGardenAccountGroups(disabled?: boolean) {
    return useQuery({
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
        enabled: !disabled,
        staleTime: 1000 * 60 * 5,
    });
}

export type GardenAccountGroups = NonNullable<
    ReturnType<typeof useGardenAccountGroups>['data']
>;
