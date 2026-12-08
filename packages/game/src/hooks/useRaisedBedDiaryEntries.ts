import { clientAuthenticated } from '@gredice/client';
import { collectCursorPages } from '@gredice/js/paginationClient';
import { useQuery } from '@tanstack/react-query';

export const queryKeys = {
    byId: (raisedBedId: number) => ['raisedBeds', raisedBedId, 'diary'],
};

export function useRaisedBedDiaryEntries(
    gardenId: number,
    raisedBedId: number,
    options: { enabled?: boolean } = {},
) {
    return useQuery({
        queryKey: queryKeys.byId(raisedBedId),
        queryFn: async () => {
            const entries = await collectCursorPages(async (cursor) => {
                const response = await clientAuthenticated().api.gardens[
                    ':gardenId'
                ]['raised-beds'][':raisedBedId']['diary-entries'].$get({
                    query: { cursor },
                    param: {
                        gardenId: gardenId.toString(),
                        raisedBedId: raisedBedId.toString(),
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
            Boolean(raisedBedId),
    });
}
