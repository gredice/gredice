import { clientAuthenticated } from '@gredice/client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useSaveSandbox } from '../controlledSandbox';
import { canRotateSpanningDecorations } from '../entities/spanningDecorationPlacement';
import { handleOptimisticUpdate } from '../helpers/queryHelpers';
import { useGameState } from '../useGameState';
import { rotateBlocksInStacks } from './optimisticStackUpdates';
import { useBlockData } from './useBlockData';
import {
    currentGardenKeys,
    type GardenBlockMutationTarget,
    useCurrentGarden,
} from './useCurrentGarden';

const mutationKey = ['gardens', 'current', 'blockRotate'];

export function useBlockRotate() {
    const saveSandbox = useSaveSandbox();
    const queryClient = useQueryClient();
    const { data: garden } = useCurrentGarden();
    const { data: blockData } = useBlockData();
    const localSandboxStorageKey = useGameState(
        (state) => state.localSandboxStorageKey,
    );
    const winterMode = useGameState((state) => state.winterMode);
    const gardenQueryKey = currentGardenKeys(
        winterMode,
        garden?.id,
        undefined,
        localSandboxStorageKey,
    );

    return useMutation({
        mutationKey,
        mutationFn: async ({
            blockId,
            rotation,
            blockIds,
            target,
        }: {
            blockId: string;
            rotation: number;
            blockIds?: string[];
            target?: GardenBlockMutationTarget;
        }) => {
            const gardenId = target?.garden.id ?? garden?.id;
            if (gardenId === undefined) {
                throw new Error('No garden selected');
            }
            if (
                target ? target.localSandboxStorageKey : localSandboxStorageKey
            ) {
                return;
            }
            const targetBlockIds = Array.from(
                new Set(blockIds?.length ? blockIds : [blockId]),
            );
            await Promise.all(
                targetBlockIds.map(async (targetBlockId) => {
                    const response = await clientAuthenticated().api.gardens[
                        ':gardenId'
                    ].blocks[':blockId'].$put({
                        param: {
                            gardenId: gardenId.toString(),
                            blockId: targetBlockId,
                        },
                        json: {
                            rotation: rotation,
                        },
                    });
                    if (!response.ok) {
                        throw new Error(
                            'Okretanje predmeta trenutačno se ne može spremiti.',
                        );
                    }
                }),
            );
        },
        onMutate: async ({ blockId, rotation, blockIds, target }) => {
            const queryKey = target?.gardenQueryKey ?? gardenQueryKey;
            const storageKey = target
                ? target.localSandboxStorageKey
                : localSandboxStorageKey;
            const currentGarden =
                queryClient.getQueryData<typeof garden>(queryKey);
            if (!currentGarden) {
                return;
            }

            const targetBlockIds = new Set(
                blockIds?.length ? blockIds : [blockId],
            );
            if (
                !canRotateSpanningDecorations({
                    blockData,
                    blockIds: targetBlockIds,
                    rotation,
                    stacks: currentGarden.stacks,
                })
            ) {
                throw new Error(
                    blockData
                        ? 'Za okretanje predmeta potrebna su dva slobodna polja na istoj visini.'
                        : 'Podaci o predmetima još se učitavaju. Pokušaj ponovno.',
                );
            }
            const updatedStacks = rotateBlocksInStacks({
                blockIds: targetBlockIds,
                rotation,
                stacks: currentGarden.stacks,
            });

            const previousItem = await handleOptimisticUpdate(
                queryClient,
                queryKey,
                {
                    stacks: [...updatedStacks],
                },
            );
            if (storageKey) {
                saveSandbox(storageKey, {
                    ...currentGarden,
                    stacks: updatedStacks,
                });
            }

            return {
                previousItem,
            };
        },
        onError: (error, { target }, context) => {
            console.error('Error rotating block', error);
            if (context?.previousItem) {
                queryClient.setQueryData(
                    target?.gardenQueryKey ?? gardenQueryKey,
                    context.previousItem,
                );
            }
        },
        onSettled: async (_data, _error, { target }) => {
            if (
                target ? target.localSandboxStorageKey : localSandboxStorageKey
            ) {
                return;
            }

            if (target || queryClient.isMutating({ mutationKey }) === 1) {
                await queryClient.invalidateQueries({
                    queryKey: target?.gardenQueryKey ?? gardenQueryKey,
                });
            }
        },
    });
}
