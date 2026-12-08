import { clientPublic } from '@gredice/client';
import { collectCursorPages } from '@gredice/js/paginationClient';
import { useQuery } from '@tanstack/react-query';

export const pickupLocationsQueryKey = ['delivery', 'pickupLocations'];

export function usePickupLocations() {
    return useQuery({
        queryKey: pickupLocationsQueryKey,
        queryFn: () =>
            collectCursorPages(async (cursor) => {
                const response = await clientPublic().api.delivery[
                    'pickup-locations'
                ].$get({
                    query: { cursor, limit: 100 },
                });
                if (response.status !== 200) {
                    throw new Error('Failed to fetch pickup locations');
                }
                return response.json();
            }),
        staleTime: 1000 * 60 * 60, // 1 hour
    });
}

export type PickupLocationData = NonNullable<
    Awaited<ReturnType<typeof usePickupLocations>['data']>
>[0];
