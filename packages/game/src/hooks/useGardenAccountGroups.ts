import { clientAuthenticated } from '@gredice/client';
import { collectCursorPages } from '@gredice/js/paginationClient';
import {
    type QueryClient,
    type QueryKey,
    queryOptions,
    useQuery,
} from '@tanstack/react-query';
import type { WinterMode } from '../useGameState';
import { currentGardenKeys, toCurrentGarden } from './currentGardenData';
import { useGardensKeys } from './useGardens';

export const gardenAccountGroupsKeys = [...useGardensKeys, 'accountGroups'];

type SceneBootstrap = {
    queryClient: QueryClient;
    selectedGardenId: number | null;
    winterMode: WinterMode;
};

function canSeedQuery(client: QueryClient, key: QueryKey) {
    const state = client.getQueryState(key);
    return (
        !state ||
        (state.data === undefined &&
            !state.isInvalidated &&
            state.fetchStatus === 'idle')
    );
}

export function gardenAccountGroupsQueryOptions(bootstrap?: SceneBootstrap) {
    return queryOptions({
        queryKey: gardenAccountGroupsKeys,
        queryFn: async ({ signal }) => {
            const endpoint = clientAuthenticated().api.accounts.gardens;
            const options = { init: { signal } };
            const coldStart =
                bootstrap &&
                bootstrap.queryClient.getQueryData(gardenAccountGroupsKeys) ===
                    undefined;
            const selectedGardenId = bootstrap?.selectedGardenId;
            let response = await endpoint.$get(
                {
                    query: coldStart
                        ? {
                              scene: 'true',
                              gardenId:
                                  selectedGardenId != null &&
                                  selectedGardenId > 0 &&
                                  Number.isSafeInteger(selectedGardenId)
                                      ? String(selectedGardenId)
                                      : undefined,
                          }
                        : {},
                },
                options,
            );
            if (
                coldStart &&
                !signal.aborted &&
                !response.ok &&
                response.status !== 401
            ) {
                // A failed snapshot must not prevent selection or account switching.
                response = await endpoint.$get({ query: {} }, options);
            }
            if (response.status === 401) return null;
            if (!response.ok)
                throw new Error(
                    `Failed to fetch account garden groups: ${response.status}`,
                );
            const first = await response.json();
            if (
                coldStart &&
                !signal.aborted &&
                'scene' in first &&
                first.scene
            ) {
                const { queryClient, winterMode } = bootstrap;
                const { currentAccountGardens, garden } = first.scene;
                if (
                    (garden || currentAccountGardens.length === 0) &&
                    canSeedQuery(queryClient, useGardensKeys)
                ) {
                    queryClient.setQueryData(
                        useGardensKeys,
                        currentAccountGardens,
                    );
                }
                if (garden) {
                    const key = currentGardenKeys(winterMode, garden.id);
                    if (canSeedQuery(queryClient, key)) {
                        queryClient.setQueryData(key, toCurrentGarden(garden));
                    }
                }
            }
            return collectCursorPages(async (cursor) => {
                if (!cursor) return first;
                const page = await endpoint.$get(
                    { query: { cursor } },
                    options,
                );
                if (!page.ok)
                    throw new Error(
                        `Failed to fetch account garden groups: ${page.status}`,
                    );
                return page.json();
            });
        },
        retry: false,
        staleTime: 1000 * 60 * 5,
    });
}

export function useGardenAccountGroups(
    disabled?: boolean,
    bootstrap?: SceneBootstrap,
) {
    return useQuery({
        ...gardenAccountGroupsQueryOptions(bootstrap),
        enabled: !disabled,
    });
}

export type GardenAccountGroups = NonNullable<
    ReturnType<typeof useGardenAccountGroups>['data']
>;
