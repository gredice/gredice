import { useQuery } from '@tanstack/react-query';
import { useControlledSandbox } from '../controlledSandbox';
import { withInternalSceneBlockData } from '../internalSceneBlockData';
import { getLocalSandboxBlockData } from '../localSandboxBlockData';
import { useGameState } from '../useGameState';
import { blockCatalogQueryOptions } from './blockCatalogQuery';

export function useBlockData() {
    const controlled = useControlledSandbox();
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
                      withInternalSceneBlockData(
                          getLocalSandboxBlockData().map((block) => {
                              if (!controlled) return block;
                              const name = block.information.name;
                              // A bed can straddle dirt and a thin layer of
                              // coconut mulch when the farmer turns or moves it.
                              if (name === 'MulchCoconut')
                                  return {
                                      ...block,
                                      attributes: {
                                          ...block.attributes,
                                          height: 0,
                                      },
                                  };
                              if (name === 'Raised_Bed')
                                  return {
                                      ...block,
                                      attributes: {
                                          ...block.attributes,
                                          spanWidth: 1,
                                          spanDepth: 2,
                                      },
                                  };
                              const label = controlled.editor.labels?.[name];
                              return label
                                  ? {
                                        ...block,
                                        information: {
                                            ...block.information,
                                            label,
                                        },
                                    }
                                  : block;
                          }),
                      ),
              }
            : blockCatalogQueryOptions,
    );
}
