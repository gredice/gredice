import { clientAuthenticated } from '@gredice/client';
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
            : async () => {
                  const response = await clientAuthenticated().api.gardens[
                      ':gardenId'
                  ]['raised-beds'][':raisedBedId'].sensors.$get({
                      param: {
                          gardenId: gardenId.toString(),
                          raisedBedId: raisedBedId.toString(),
                      },
                  });
                  if (response.status === 400) {
                      console.error(
                          'Failed to fetch sensor data - bad request',
                          response,
                      );
                      return null;
                  }
                  if (response.status === 404) {
                      console.error(
                          'Raised bed not found or no sensors available',
                          response,
                      );
                      return [];
                  }
                  return await response.json();
              },
        staleTime: 5 * 60 * 1000, // 5 minutes
        enabled: Boolean(gardenId) && Boolean(raisedBedId),
    });
}
