import { clientPublic } from '@gredice/client';
import {
    type QueryClient,
    useQuery,
    useQueryClient,
} from '@tanstack/react-query';
import { useMemo } from 'react';
import { raisedBedPlantSortIds } from '../entities/raisedBed/raisedBedPlantSortIds';
import { isDeterministicEmptyMockGardenProfile } from '../mockGardenProfilePolicy';
import { useOptionalGameState } from '../useGameState';
import type { useAllSorts } from './usePlantSorts';

async function fetchPlantSortVisuals(ids: number[], signal: AbortSignal) {
    const requests = [];
    for (let start = 0; start < ids.length; start += 100) {
        requests.push(
            clientPublic()
                .api.data['plant-sort-visuals'].$get(
                    {
                        query: { ids: ids.slice(start, start + 100).join(',') },
                    },
                    { init: { signal } },
                )
                .then(async (response) => {
                    if (!response.ok)
                        throw new Error(
                            'Failed to fetch plant visual metadata',
                        );
                    return response.json();
                }),
        );
    }
    return (await Promise.all(requests)).flat();
}

type PlantSortVisuals = Awaited<ReturnType<typeof fetchPlantSortVisuals>>;

// Keep previously drawn plants visible while a cart or planting change loads a
// new set, including when that request fails. Query status still describes the
// complete requested set so the initial reveal waits for all its metadata.
export function retainedPlantSortVisuals(
    client: QueryClient,
    catalogKey: string[],
    ids: number[],
) {
    const wanted = new Set(ids);
    const rows = new Map<number, PlantSortVisuals[number]>();
    const cached = client
        .getQueryCache()
        .findAll({ queryKey: [...catalogKey, 'visuals'] })
        .sort((a, b) => a.state.dataUpdatedAt - b.state.dataUpdatedAt);
    for (const entry of cached) {
        const visuals = client.getQueryData<PlantSortVisuals>(entry.queryKey);
        for (const visual of visuals ?? []) {
            if (wanted.has(visual.id)) rows.set(visual.id, visual);
        }
    }
    return rows.size ? [...rows.values()] : undefined;
}

export function usePlantSortVisuals(ids: number[], enabled = true) {
    const queryClient = useQueryClient();
    const isMock = useOptionalGameState((state) => state.isMock, false);
    const profile = useOptionalGameState(
        (state) => state.mockGardenProfile,
        'default',
    );
    const emptyMock = isMock && isDeterministicEmptyMockGardenProfile(profile);
    const sortedIds = useMemo(
        () =>
            [
                ...new Set(
                    ids.filter(
                        (id) =>
                            Number.isSafeInteger(id) &&
                            id > 0 &&
                            id <= 2_147_483_647,
                    ),
                ),
            ].sort((a, b) => a - b),
        [ids],
    );
    const catalogKey = useMemo(
        () => (emptyMock ? ['sorts', profile] : ['sorts']),
        [emptyMock, profile],
    );
    const query = useQuery({
        queryKey: [...catalogKey, 'visuals', sortedIds],
        enabled: enabled && sortedIds.length > 0 && !emptyMock,
        queryFn: ({ signal }) => fetchPlantSortVisuals(sortedIds, signal),
        initialData: () => {
            if (emptyMock || !sortedIds.length) return [];
            const sorts =
                queryClient.getQueryData<
                    NonNullable<ReturnType<typeof useAllSorts>['data']>
                >(catalogKey);
            return sorts
                ?.filter((sort) => sortedIds.includes(sort.id))
                .map((sort) => {
                    const plant = sort.information?.plant;
                    return {
                        id: sort.id,
                        name: sort.information?.name ?? null,
                        plantName: plant?.information?.name ?? null,
                        latinName: plant?.information?.latinName ?? null,
                        seedingDistance:
                            plant?.attributes?.seedingDistance ?? null,
                        germinationWindowMax:
                            plant?.attributes?.germinationWindowMax ?? null,
                        growthWindowMax:
                            plant?.attributes?.growthWindowMax ?? null,
                    };
                });
        },
        initialDataUpdatedAt: () =>
            queryClient.getQueryState(catalogKey)?.dataUpdatedAt,
        staleTime: 60 * 60 * 1000,
    });
    const data = useMemo(
        () =>
            query.data ??
            retainedPlantSortVisuals(queryClient, catalogKey, sortedIds),
        [query.data, queryClient, catalogKey, sortedIds],
    );
    return {
        data,
        isPending: query.isPending,
        isLoadingError: query.isLoadingError,
        isEnabled: query.isEnabled,
        fetchStatus: query.fetchStatus,
    };
}

export function useRaisedBedPlantSortVisuals(
    garden: Parameters<typeof raisedBedPlantSortIds>[0],
    cart: Parameters<typeof raisedBedPlantSortIds>[1],
    enabled: boolean,
) {
    const ids = useMemo(
        () => raisedBedPlantSortIds(garden, cart),
        [garden, cart],
    );
    return usePlantSortVisuals(ids, enabled);
}
