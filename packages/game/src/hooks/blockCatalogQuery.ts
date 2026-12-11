import { getDirectoryEntities } from '@gredice/client';
import { queryOptions } from '@tanstack/react-query';
import { withInternalSceneBlockData } from '../internalSceneBlockData';

export const blockCatalogQueryOptions = queryOptions({
    queryKey: ['blocks'],
    queryFn: async ({ signal }) => {
        const blockData = await getDirectoryEntities('/entities/block', {
            signal,
        });
        return blockData.length ? withInternalSceneBlockData(blockData) : null;
    },
    staleTime: 1000 * 60 * 60, // 1 hour
});
