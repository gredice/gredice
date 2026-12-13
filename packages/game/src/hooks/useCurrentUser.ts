import { clientAuthenticated } from '@gredice/client';
import { useQuery } from '@tanstack/react-query';
import { useIsLocalHudPreview } from '../localPreview';
import { useOptionalGameState } from '../useGameState';

export const queryKey = {
    currentUser: ['currentUser'],
};

async function getCurrentUser() {
    const response = await clientAuthenticated().api.users.current.$get();
    if (response.status === 401) {
        return null;
    }
    if (response.status === 404) {
        console.error('User not found');
        return null;
    }

    if (!response.ok) {
        throw new Error('Failed to fetch current user');
    }

    const {
        createdAt,
        birthdayLastUpdatedAt,
        birthdayLastRewardAt,
        whatsNewLastSeenAt,
        ...currentUser
    } = await response.json();
    return {
        ...currentUser,
        createdAt: new Date(createdAt),
        birthdayLastUpdatedAt: birthdayLastUpdatedAt
            ? new Date(birthdayLastUpdatedAt)
            : null,
        birthdayLastRewardAt: birthdayLastRewardAt
            ? new Date(birthdayLastRewardAt)
            : null,
        whatsNewLastSeenAt: whatsNewLastSeenAt
            ? new Date(whatsNewLastSeenAt)
            : null,
    };
}

export function useCurrentUser(enabled = true) {
    const isLocalHudPreview = useIsLocalHudPreview();
    const authenticatedGardenQueriesEnabled = useOptionalGameState(
        (state) => state.authenticatedGardenQueriesEnabled,
        true,
    );
    return useQuery({
        queryKey: isLocalHudPreview
            ? [...queryKey.currentUser, 'local-hud-preview']
            : queryKey.currentUser,
        queryFn: getCurrentUser,
        enabled:
            authenticatedGardenQueriesEnabled && enabled && !isLocalHudPreview,
        retry: false,
        staleTime: 1000 * 60, // Refresh profile levels after returning to the garden.
    });
}
