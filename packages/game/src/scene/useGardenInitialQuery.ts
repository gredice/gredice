import { useGardenInitialDetail } from './useGardenInitialDetail';

/** Cached data can draw immediately, including while a background refetch runs. */
export function useGardenInitialQuery(
    query: { isEnabled: boolean; isLoadingError: boolean; isPending: boolean },
    required = true,
) {
    const active = required && query.isEnabled;
    useGardenInitialDetail(
        active && query.isPending,
        active && query.isLoadingError,
    );
}
