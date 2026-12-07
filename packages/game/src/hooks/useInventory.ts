import { clientAuthenticated } from '@gredice/client';
import { collectCursorPages } from '@gredice/js/paginationClient';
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
            const endpoint = clientAuthenticated().api.inventory;
            const response = await endpoint.$get({ query: {} });
            if (response.status === 401) return null;
            if (!response.ok) throw new Error('Failed to fetch inventory');
            const first = await response.json();
            const items = await collectCursorPages(async (cursor) => {
                if (!cursor) return first;
                const next = await endpoint.$get({ query: { cursor } });
                if (!next.ok) throw new Error('Failed to fetch inventory page');
                return next.json();
            });
            return { items, gardenBoxes: first.gardenBoxes };
        },
        retry: false,
        staleTime: 1000 * 60 * 5, // 5 minutes
        enabled: Boolean(user),
    });
}
