'use client';

import { useQuery } from '@tanstack/react-query';

export type CurrentUser = {
    id: string;
    publicId?: string;
    userName: string;
    displayName?: string;
    avatarUrl?: string | null;
    achievementCount?: number;
    role: string;
    isTemporary?: boolean;
};

async function fetchCurrentUser(
    apiBasePath: string,
): Promise<CurrentUser | null> {
    try {
        const response = await fetch(`${apiBasePath}/api/auth/current-claims`, {
            cache: 'no-store',
            credentials: 'include',
        });
        if (response.ok) {
            return (await response.json()) as CurrentUser;
        }
        return null;
    } catch {
        return null;
    }
}

export function publicCurrentUserQueryKey(apiBasePath = '/api/gredice') {
    return ['currentUser', apiBasePath];
}

export function useCurrentUser(apiBasePath = '/api/gredice') {
    return useQuery({
        queryKey: publicCurrentUserQueryKey(apiBasePath),
        queryFn: () => fetchCurrentUser(apiBasePath),
        retry: false,
        staleTime: 5 * 60 * 1000,
    });
}
