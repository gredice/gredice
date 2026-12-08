import { clientAuthenticated } from '@gredice/client';
import { collectCursorPages } from '@gredice/js/paginationClient';
import { useQuery } from '@tanstack/react-query';

export const queryKeys = {
    byId: (raisedBedId: number, positionIndex: number) => [
        'raisedBeds',
        raisedBedId,
        'fields',
        positionIndex,
        'diary',
    ],
};

export function raisedBedFieldDiaryEntriesQueryOptions(
    gardenId: number,
    raisedBedId: number,
    positionIndex: number,
    options: { enabled?: boolean } = {},
) {
    return {
        queryKey: queryKeys.byId(raisedBedId, positionIndex),
        queryFn: async () => {
            const entries = await collectCursorPages(async (cursor) => {
                const response = await clientAuthenticated().api.gardens[
                    ':gardenId'
                ]['raised-beds'][':raisedBedId'].fields[':positionIndex'][
                    'diary-entries'
                ].$get({
                    query: { cursor },
                    param: {
                        gardenId: gardenId.toString(),
                        raisedBedId: raisedBedId.toString(),
                        positionIndex: positionIndex.toString(),
                    },
                });
                if (
                    !cursor &&
                    (response.status === 400 || response.status === 404)
                )
                    return { items: [], nextCursor: null };
                if (!response.ok)
                    throw new Error('Failed to fetch diary entries');
                return response.json();
            });
            return entries.map((entry) => ({
                ...entry,
                timestamp: new Date(entry.timestamp),
            }));
        },
        staleTime: 5 * 60 * 1000, // 5 minutes
        enabled:
            (options.enabled ?? true) &&
            Boolean(gardenId) &&
            Boolean(raisedBedId) &&
            typeof positionIndex === 'number',
    };
}

export function useRaisedBedFieldDiaryEntries(
    gardenId: number,
    raisedBedId: number,
    positionIndex: number,
    options: { enabled?: boolean } = {},
) {
    return useQuery(
        raisedBedFieldDiaryEntriesQueryOptions(
            gardenId,
            raisedBedId,
            positionIndex,
            options,
        ),
    );
}
