import { clientAuthenticated } from '@gredice/client';
import { collectCursorPages } from '@gredice/js/paginationClient';
import { useQuery } from '@tanstack/react-query';

export const currentAccountUsersKeys = ['accounts', 'current', 'users'];

export function useCurrentAccountUsers() {
    return useQuery({
        queryKey: currentAccountUsersKeys,
        queryFn: async () => {
            const endpoint = clientAuthenticated().api.accounts.current.users;
            const first = await endpoint.$get({ query: {} });
            if (first.status === 401) return null;
            return collectCursorPages(async (cursor) => {
                const response = cursor
                    ? await endpoint.$get({ query: { cursor } })
                    : first;
                if (!response.ok)
                    throw new Error(
                        `Failed to fetch current account users: ${response.status}`,
                    );
                return response.json();
            });
        },
        retry: false,
        staleTime: 1000 * 60 * 5, // 5 minutes
    });
}
