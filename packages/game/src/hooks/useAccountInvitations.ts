import { clientAuthenticated } from '@gredice/client';
import { collectCursorPages } from '@gredice/js/paginationClient';
import { useQuery } from '@tanstack/react-query';

export const accountInvitationsKeys = ['accounts', 'current', 'invitations'];

export function useAccountInvitations() {
    return useQuery({
        queryKey: accountInvitationsKeys,
        queryFn: async () => {
            const endpoint =
                clientAuthenticated().api.accounts.current.invitations;
            const first = await endpoint.$get({ query: {} });
            if (first.status === 401) return null;
            return collectCursorPages(async (cursor) => {
                const response = cursor
                    ? await endpoint.$get({ query: { cursor } })
                    : first;
                if (!response.ok)
                    throw new Error(
                        `Failed to fetch account invitations: ${response.status}`,
                    );
                return response.json();
            });
        },
        retry: false,
        staleTime: 1000 * 60 * 5, // 5 minutes
    });
}
