import { clientAuthenticated } from '@gredice/client';
import { useQuery } from '@tanstack/react-query';
import { useIsLocalHudPreview } from '../localPreview';
import { useOptionalGameState } from '../useGameState';

export const currentAccountKeys = ['accounts', 'current'];

export function useCurrentAccount(enabled = true) {
    const isLocalHudPreview = useIsLocalHudPreview();
    const authenticatedGardenQueriesEnabled = useOptionalGameState(
        (state) => state.authenticatedGardenQueriesEnabled,
        true,
    );
    return useQuery({
        queryKey: isLocalHudPreview
            ? [...currentAccountKeys, 'local-hud-preview']
            : currentAccountKeys,
        enabled:
            authenticatedGardenQueriesEnabled && enabled && !isLocalHudPreview,
        queryFn: async () => {
            const [accountResponse, sunflowersResponse] = await Promise.all([
                clientAuthenticated().api.accounts.current.$get(),
                clientAuthenticated().api.accounts.current.sunflowers.$get({
                    query: {},
                }),
            ]);
            if (accountResponse.status === 401) {
                return null;
            }
            if (accountResponse.status === 404) {
                return null;
            }
            if (!accountResponse.ok) {
                throw new Error(
                    `Failed to fetch current account: ${accountResponse.status} ${accountResponse.statusText}`,
                );
            }
            if (sunflowersResponse.status === 401) {
                return null;
            }
            if (!sunflowersResponse.ok) {
                throw new Error(
                    `Failed to fetch current account sunflowers: ${sunflowersResponse.status} ${sunflowersResponse.statusText}`,
                );
            }

            const account = await accountResponse.json();
            const sunflowers = await sunflowersResponse.json();
            return {
                ...account,
                sunflowers: {
                    amount: sunflowers.amount,
                    history: sunflowers.items,
                    nextCursor: sunflowers.nextCursor,
                },
            };
        },
        retry: false,
        staleTime: 1000 * 60 * 5, // 5 min
    });
}
