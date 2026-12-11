import { getDirectoryEntities } from '@gredice/client';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { isDeterministicEmptyMockGardenProfile } from '../mockGardenProfilePolicy';
import { useOptionalGameState } from '../useGameState';

async function getPlantSorts() {
    const sorts = await getDirectoryEntities('/entities/plantSort');
    return sorts.sort((a, b) =>
        a.information.name.localeCompare(b.information.name),
    );
}

export function usePlantSorts(plantId: number | null | undefined) {
    const { data: sorts } = useAllSorts(Boolean(plantId));
    return useQuery({
        queryKey: ['plants', plantId, 'sorts'],
        queryFn: async () => {
            return (
                sorts?.filter(
                    (sort) => sort.information.plant.id === plantId,
                ) ?? []
            );
        },
        enabled: Boolean(sorts) && Boolean(plantId),
        staleTime: 1000 * 60 * 60, // 1 hour
    });
}

export function usePlantSort(sortId: number | null | undefined) {
    const { data: sorts } = useAllSorts(Boolean(sortId));
    return useQuery({
        queryKey: ['plants', 'sorts', sortId],
        queryFn: async () => {
            return sorts?.find((sort) => sort.id === sortId) ?? null;
        },
        enabled: Boolean(sorts) && Boolean(sortId),
        staleTime: 1000 * 60 * 60, // 1 hour
    });
}

export function useAllSortsQueryOptions() {
    const isMock = useOptionalGameState((state) => state.isMock, false);
    const mockGardenProfile = useOptionalGameState(
        (state) => state.mockGardenProfile,
        'default',
    );
    const isDeterministicEmptyMock =
        isMock && isDeterministicEmptyMockGardenProfile(mockGardenProfile);

    return queryOptions({
        queryKey: isDeterministicEmptyMock
            ? ['sorts', mockGardenProfile]
            : ['sorts'],
        queryFn: async () => {
            if (isDeterministicEmptyMock) {
                return [];
            }
            const sorts = await getPlantSorts();
            return sorts ?? [];
        },
        staleTime: 1000 * 60 * 60, // 1 hour
    });
}

export function useAllSorts(enabled = true) {
    return useQuery({ ...useAllSortsQueryOptions(), enabled });
}

export function useSorts(sortIds: number[] | null | undefined) {
    const { data: sorts } = useAllSorts(Boolean(sortIds?.length));
    return useQuery({
        queryKey: ['sorts', sortIds],
        queryFn: async () => {
            if (!sortIds || sortIds.length === 0) return [];
            return sorts?.filter((sort) => sortIds.includes(sort.id)) ?? [];
        },
        enabled: Boolean(sorts) && Boolean(sortIds && sortIds.length > 0),
        staleTime: 1000 * 60 * 60, // 1 hour
    });
}
