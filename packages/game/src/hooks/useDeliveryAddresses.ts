import { clientAuthenticated } from '@gredice/client';
import { collectCursorPages } from '@gredice/js/paginationClient';
import { useQuery } from '@tanstack/react-query';

export const deliveryAddressesQueryKey = ['delivery', 'addresses'];

export function useDeliveryAddresses() {
    return useQuery({
        queryKey: deliveryAddressesQueryKey,
        queryFn: () =>
            collectCursorPages(async (cursor) => {
                const response =
                    await clientAuthenticated().api.delivery.addresses.$get({
                        query: { cursor, limit: 100 },
                    });
                if (response.status !== 200) {
                    throw new Error('Failed to fetch delivery addresses');
                }
                return response.json();
            }),
        staleTime: 1000 * 60 * 60, // 1 hour
    });
}

export type DeliveryAddressData = NonNullable<
    Awaited<ReturnType<typeof useDeliveryAddresses>['data']>
>[0];
