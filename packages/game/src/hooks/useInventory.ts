import { clientAuthenticated } from '@gredice/client';
import { useQuery } from '@tanstack/react-query';
import { useIsLocalHudPreview } from '../localPreview';
import { useCurrentUser } from './useCurrentUser';

export const inventoryQueryKey = ['inventory'];

export function useInventory() {
    const { data: user } = useCurrentUser();
    const isLocalHudPreview = useIsLocalHudPreview();
    return useQuery({
        queryKey: isLocalHudPreview
            ? [...inventoryQueryKey, 'local-hud-preview']
            : inventoryQueryKey,
        queryFn: async () => {
            const response = await clientAuthenticated().api.inventory.$get();
            if (response.status === 401) {
                return null;
            }
            return response.json();
        },
        retry: false,
        staleTime: 1000 * 60 * 5, // 5 minutes
        enabled: Boolean(user),
    });
}
