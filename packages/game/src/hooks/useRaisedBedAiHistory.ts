import { clientAuthenticated } from '@gredice/client';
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
                  const entries = await clientAuthenticated().api.gardens[
                      ':gardenId'
                  ]['raised-beds'][':raisedBedId']['ai-history'].$get({
                      param: {
                          gardenId: gardenId.toString(),
                          raisedBedId: raisedBedId.toString(),
                      },
                  });
                  if (entries.status === 400) {
                      console.error(
                          'Failed to fetch AI history entries - bad request',
                          entries,
                      );
                      return [];
                  }
                  if (entries.status === 404) {
                      console.error(
                          'Raised bed not found or no AI history available',
                          entries,
                      );
                      return [];
                  }
                  return (await entries.json()).map((entry) => ({
                      ...entry,
                      timestamp: new Date(entry.timestamp),
                  }));
              }
            : skipToken,
        staleTime: 5 * 60 * 1000,
        enabled: canFetch && (options.enabled ?? true),
    });
}
