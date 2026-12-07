import { clientAuthenticated } from '@gredice/client';
import { collectCursorPages } from '@gredice/js/paginationClient';
import { skipToken, useQuery } from '@tanstack/react-query';
import { localSandboxGardenId } from '../localSandboxGarden';
import { raisedBedSensorsQueryKey } from './raisedBedSensorQueryKeys';

export function useRaisedBedSensors(gardenId: number, raisedBedId: number) {
    const isLocalSandbox = gardenId === localSandboxGardenId;
    return useQuery({
        queryKey: raisedBedSensorsQueryKey(gardenId, raisedBedId),
        initialData: isLocalSandbox ? [] : undefined,
        queryFn: isLocalSandbox
            ? skipToken
            : () =>
                  collectCursorPages(async (cursor) => {
                      const response = await clientAuthenticated().api.gardens[
                          ':gardenId'
                      ]['raised-beds'][':raisedBedId'].sensors.$get({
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
                          throw new Error('Failed to fetch sensors');
                      return response.json();
                  }),
        staleTime: 5 * 60 * 1000, // 5 minutes
        enabled: Boolean(gardenId) && Boolean(raisedBedId),
    });
}
