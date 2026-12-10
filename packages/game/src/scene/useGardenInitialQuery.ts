import type { FetchStatus } from '@tanstack/react-query';
import { useGardenInitialDetail } from './useGardenInitialDetail';

type GardenDetailQuery = {
    fetchStatus: FetchStatus;
    isEnabled: boolean;
    isLoadingError: boolean;
    isPending: boolean;
    hasNextPage?: boolean;
    isFetchNextPageError?: boolean;
};

export function getGardenInitialQueryState(
    query: GardenDetailQuery,
    required = true,
) {
    if (!required || !query.isEnabled) return 'ready';
    if (query.isLoadingError || query.isFetchNextPageError)
        return 'unavailable';
    // Complete cached data can draw during a background refetch. A queued
    // next page is still needed to discover every visible harvest basket.
    if (!query.isPending && !query.hasNextPage) return 'ready';
    return query.fetchStatus === 'paused' ? 'unavailable' : 'pending';
}

export function useGardenInitialQuery(
    query: GardenDetailQuery,
    required = true,
) {
    const state = getGardenInitialQueryState(query, required);
    useGardenInitialDetail(state === 'pending', state === 'unavailable');
}
