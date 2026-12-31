import { clientAuthenticated } from '@gredice/client';
import type { NewYearRecap } from '@gredice/js/newYear';
import { useQuery } from '@tanstack/react-query';
import { useCurrentAccount } from '../../hooks/useCurrentAccount';
import { useCurrentUser } from '../../hooks/useCurrentUser';
import { useIsLocalHudPreview } from '../../localPreview';
import { useGameState } from '../../useGameState';
import { sampleNewYearRecap } from '../recap/newYearRecapSample';

export const newYearRecapKeys = ['occasions', 'new-year', 'recap'];

/** The debug page and the local garden have nobody signed in to look back. */
export function useIsSampleNewYearRecap() {
    const isLocalHudPreview = useIsLocalHudPreview();
    const isLocalGarden = useGameState(
        (state) =>
            state.isMock ||
            state.localSandboxStorageKey !== null ||
            !state.authenticatedGardenQueriesEnabled,
    );
    return isLocalHudPreview || isLocalGarden;
}

/**
 * The year of the signed-in person. It belongs to one user in one account, so
 * after a switch the previous recap can never show.
 */
export function useNewYearRecap(open: boolean) {
    const isSample = useIsSampleNewYearRecap();
    const user = useCurrentUser(open && !isSample);
    const account = useCurrentAccount(open && !isSample);
    const userId = user.data?.id;
    const accountId = account.data?.id;
    const recap = useQuery({
        queryKey: isSample
            ? [...newYearRecapKeys, 'sample']
            : [...newYearRecapKeys, userId, accountId],
        queryFn: async ({ signal }): Promise<NewYearRecap> => {
            if (isSample) return sampleNewYearRecap;
            const response = await clientAuthenticated().api.occasions[
                'new-year'
            ].recap.$get(undefined, { init: { signal } });
            if (!response.ok) {
                throw new Error(
                    `Failed to fetch the New Year recap: ${response.status}`,
                );
            }
            return await response.json();
        },
        enabled:
            open &&
            (isSample || (userId !== undefined && accountId !== undefined)),
        // The story must not change under the reader, such as on the way back
        // from a share sheet.
        refetchOnReconnect: false,
        refetchOnWindowFocus: false,
        retry: 1,
        staleTime: 5 * 60 * 1000,
    });

    // Without the person or the account there is nothing to ask for.
    const missing = [user, account].filter(
        (query) => !isSample && !query.data && !query.isPending,
    );
    const failed =
        !recap.data &&
        ((recap.isError && !recap.isFetching) ||
            missing.some((query) => !query.isFetching));

    return {
        recap: recap.data ?? null,
        failed,
        retry: () => {
            if (missing.length > 0) {
                for (const query of missing) void query.refetch();
            } else {
                void recap.refetch();
            }
        },
    };
}
