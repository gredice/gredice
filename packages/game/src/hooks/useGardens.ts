import { clientAuthenticated } from '@gredice/client';
import { collectCursorPages } from '@gredice/js/paginationClient';
import { useQuery } from '@tanstack/react-query';

export const useGardensKeys = ['gardens'];

export function useGardens(disabled?: boolean) {
    return useQuery({
        queryKey: useGardensKeys,
        queryFn: async () => {
            const response = await clientAuthenticated().api.gardens.$get({
                query: {},
            });
            if (response.status === 401) return null;
            if (!response.ok) throw new Error('Failed to fetch gardens');
            const first = await response.json();
            return collectCursorPages(async (cursor) => {
                if (!cursor) return first;
                const page = await clientAuthenticated().api.gardens.$get({
                    query: { cursor },
                });
                if (!page.ok) throw new Error('Failed to fetch gardens');
                return page.json();
            });
        },
        retry: false,
        enabled: !disabled,
        staleTime: 1000 * 60 * 60, // 1h
    });
}
