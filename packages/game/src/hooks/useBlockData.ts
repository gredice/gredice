import { useQuery } from '@tanstack/react-query';
import { withInternalSceneBlockData } from '../internalSceneBlockData';
import { getLocalSandboxBlockData } from '../localSandboxBlockData';
import { useGameState } from '../useGameState';
import { blockCatalogQueryOptions } from './blockCatalogQuery';

export function useBlockData() {
    const isMock = useGameState((state) => state.isMock);
    const localSandboxStorageKey = useGameState(
        (state) => state.localSandboxStorageKey,
    );
    const isLocalSandbox = localSandboxStorageKey !== null;
    const useLocalBlockData = isLocalSandbox || isMock;

    return useQuery(
        useLocalBlockData
            ? {
                  ...blockCatalogQueryOptions,
                  queryKey: ['blocks', 'local'],
                  queryFn: () =>
                      withInternalSceneBlockData(getLocalSandboxBlockData()),
              }
            : blockCatalogQueryOptions,
    );
}
