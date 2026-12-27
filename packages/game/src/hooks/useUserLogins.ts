import { clientAuthenticated } from '@gredice/client';
import { currentUserRequest } from '@gredice/js/currentUser';
import { collectCursorPages } from '@gredice/js/paginationClient';
import { useQuery } from '@tanstack/react-query';

export const queryKey = {
    userLogins: (userId: string | null | undefined) => [
        'user',
        userId,
        'logins',
    ],
};

async function getUserLogins(userId: string) {
    const fetchPage = (cursor?: string) =>
        clientAuthenticated().api.users[':userId'].logins.$get({
            ...currentUserRequest(userId),
            query: { cursor },
        });
    const response = await fetchPage();
    if (response.status === 404) {
        console.error('User not found');
        return null;
    }

    if (!response.ok) throw new Error('Failed to fetch login methods');
    const first = await response.json();
    const logins = await collectCursorPages(async (cursor) => {
        if (!cursor) return first;
        const page = await fetchPage(cursor);
        if (!page.ok) throw new Error('Failed to fetch login methods');
        return page.json();
    });
    return {
        methods: logins.map((login) => ({
            ...login,
            lastLogin: login.lastLogin ? new Date(login.lastLogin) : null,
        })),
    };
}

export function useUserLogins(userId: string | null | undefined) {
    return useQuery({
        queryKey: queryKey.userLogins(userId),
        queryFn: async () => {
            if (!userId) throw new Error('User ID is required');
            return await getUserLogins(userId);
        },
        staleTime: 1000 * 60 * 60, // 1 hour
        enabled: Boolean(userId), // Only run the query if userId is not null or undefined
    });
}
