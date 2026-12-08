import { clientPublic } from '@gredice/client';
import { collectCursorPages } from '@gredice/js/paginationClient';
import { useQuery } from '@tanstack/react-query';

export function useWeatherForecast(enabled = true) {
    return useQuery({
        queryKey: ['weather', 'forecast'],
        queryFn: ({ signal }) =>
            collectCursorPages(async (cursor) => {
                const response = await clientPublic().api.data.weather.$get(
                    { query: { cursor } },
                    { init: { signal } },
                );
                if (!response.ok)
                    throw new Error('Failed to fetch the weather forecast.');
                return response.json();
            }),
        staleTime: 5 * 60 * 1000, // 5 minutes
        enabled,
    });
}
