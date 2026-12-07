import { clientAuthenticated } from '@gredice/client';
import { collectCursorPages } from '@gredice/js/paginationClient';
import { skipToken, useQuery } from '@tanstack/react-query';

export const queryKeys = {
    byBed: (raisedBedId: number) => ['raisedBeds', raisedBedId, 'ai-history'],
    byId: (gardenId: number, raisedBedId: number) => [
        ...queryKeys.byBed(raisedBedId),
        gardenId,
    ],
};

export function useRaisedBedAiHistory(
    gardenId: number,
    raisedBedId: number,
    options: { enabled?: boolean } = {},
) {
    const canFetch = Boolean(gardenId && raisedBedId);
    return useQuery({
        queryKey: queryKeys.byId(gardenId, raisedBedId),
        queryFn: canFetch
            ? async () => {
                  const entries = await collectCursorPages(async (cursor) => {
                      const response = await clientAuthenticated().api.gardens[
                          ':gardenId'
                      ]['raised-beds'][':raisedBedId']['ai-history'].$get({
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
                          throw new Error('Failed to fetch AI history');
                      return response.json();
                  });
                  return entries.map((entry) => ({
                      ...entry,
                      timestamp: new Date(entry.timestamp),
                  }));
              }
            : skipToken,
        staleTime: 5 * 60 * 1000,
        enabled: canFetch && (options.enabled ?? true),
    });
}
