import type { QueryFilters } from '@tanstack/react-query';

// Current weather is public and keyed by farm. Switching sessions should
// neither interrupt a pending read nor discard an otherwise fresh result.
export const sessionQueries = {
    predicate: ({ queryKey }) =>
        queryKey[0] !== 'weather' || queryKey[1] !== 'now',
} satisfies QueryFilters;
