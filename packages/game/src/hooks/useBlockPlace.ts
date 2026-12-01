import { clientAuthenticated } from '@gredice/client';
import {
    createEntityAppearanceVariantForPlacement,
    isAppearanceVariantEntityName,
    isValidEntityAppearanceVariant,
    requiresExplicitAppearanceVariantSelection,
    selectEntityAppearanceVariant,
} from '@gredice/js/entityAppearanceVariants';
import {
    type QueryClient,
    type QueryKey,
    useMutation,
    useQueryClient,
} from '@tanstack/react-query';
import {
    createLocalSandboxBlockId,
    persistLocalSandboxGarden,
} from '../localSandboxGarden';
import { useGameState } from '../useGameState';
import { ensureBlockPlaceOperationId } from './blockPlaceOperation';
import { withGardenOptimisticMutationLock } from './gardenOptimisticMutationLock';
import {
    createOptimisticBlockPlacement,
    getPreferredBlockPlacementPosition,
    removeOptimisticBlockId,
    replaceOptimisticBlockId,
} from './optimisticBlockPlacement';
import { useBlockData } from './useBlockData';
import {
    currentAccountKeys,
    type useCurrentAccount,
} from './useCurrentAccount';
import {
    currentGardenKeys,
    type GardenBlockMutationTarget,
    useCurrentGarden,
} from './useCurrentGarden';
import { tutorialChecklistKeys } from './useTutorialChecklist';

const mutationKey = ['gardens', 'current', 'blockPlace'];
const optimisticBlockIdPrefix = 'optimistic-block';

type CurrentAccountData = NonNullable<
    ReturnType<typeof useCurrentAccount>['data']
>;

type CurrentGardenData = NonNullable<
    ReturnType<typeof useCurrentGarden>['data']
>;

export type BlockPlaceVariables = {
    blockName: string;
    expectedExistingBlocks?: string[];
    localBlockId?: string;
    operationId?: string;
    position?: BlockPlacePosition;
    purchaseSent?: boolean;
    target?: GardenBlockMutationTarget;
    variant?: number;
};

export class BlockPlacementRejectedError extends Error {}

type BlockPlacePosition = {
    x: number;
    y: number;
};

async function getBlockPlacementError(response: Response) {
    const responseText = await response.text();
    if (!responseText) {
        return 'Failed to place block';
    }

    try {
        const parsedResponse = JSON.parse(responseText) as {
            error?: string;
        };
        return parsedResponse.error ?? responseText;
    } catch {
        return responseText;
    }
}

function createOptimisticBlockId(blockName: string) {
    return `${optimisticBlockIdPrefix}:${blockName}:${globalThis.crypto.randomUUID()}`;
}

export async function cancelBlockPlacementQueries(
    queryClient: QueryClient,
    gardenQueryKey: QueryKey,
    localSandboxStorageKey: string | null,
) {
    await queryClient.cancelQueries({ queryKey: gardenQueryKey });
    if (!localSandboxStorageKey) {
        await queryClient.cancelQueries({ queryKey: currentAccountKeys });
    }
}

/** Adds `amountDelta` to the cached balance (never below 0). */
export function updateCurrentAccountSunflowers(
    currentAccount: CurrentAccountData | null | undefined,
    amountDelta: number,
) {
    if (!currentAccount) {
        return currentAccount;
    }

    const nextAmount = Math.max(
        0,
        currentAccount.sunflowers.amount + amountDelta,
    );
    if (nextAmount === currentAccount.sunflowers.amount) {
        return currentAccount;
    }

    return {
        ...currentAccount,
        sunflowers: {
            ...currentAccount.sunflowers,
            amount: nextAmount,
        },
    };
}

export function useBlockPlace() {
    const queryClient = useQueryClient();
    const { data: garden } = useCurrentGarden();
    const { data: blockData } = useBlockData();
    const gameCamera = useGameState((state) => state.gameCamera);
    const localSandboxStorageKey = useGameState(
        (state) => state.localSandboxStorageKey,
    );
    const winterMode = useGameState((state) => state.winterMode);
    const queuePlacedBlockEffect = useGameState(
        (state) => state.queuePlacedBlockEffect,
    );
    const queueBlockPlacementDropAnimation = useGameState(
        (state) => state.queueBlockPlacementDropAnimation,
    );
    const confirmBlockPlacementDropAnimation = useGameState(
        (state) => state.confirmBlockPlacementDropAnimation,
    );
    const cancelBlockPlacementDropAnimation = useGameState(
        (state) => state.cancelBlockPlacementDropAnimation,
    );
    const gardenQueryKey = currentGardenKeys(
        winterMode,
        garden?.id,
        undefined,
        localSandboxStorageKey,
    );

    return useMutation({
        mutationKey,
        mutationFn: async (variables: BlockPlaceVariables) => {
            const gardenId = variables.target?.garden.id ?? garden?.id;
            const storageKey = variables.target
                ? variables.target.localSandboxStorageKey
                : localSandboxStorageKey;
            if (gardenId === undefined) {
                throw new Error('No garden selected');
            }

            variables.variant ??= createEntityAppearanceVariantForPlacement(
                variables.blockName,
                Math.random,
            );
            const operationId = ensureBlockPlaceOperationId(variables);

            if (storageKey) {
                return {
                    id:
                        variables.localBlockId ??
                        createLocalSandboxBlockId(variables.blockName),
                    variant: variables.variant ?? null,
                };
            }

            if (variables.target) {
                variables.purchaseSent = true;
            }
            const response = await clientAuthenticated().api.gardens[
                ':gardenId'
            ].blocks.$post({
                param: {
                    gardenId: gardenId.toString(),
                },
                json: {
                    blockName: variables.blockName,
                    operationId,
                    ...(variables.expectedExistingBlocks
                        ? {
                              expectedExistingBlocks:
                                  variables.expectedExistingBlocks,
                          }
                        : {}),
                    ...(variables.position
                        ? { position: variables.position }
                        : {}),
                    ...(variables.variant === undefined
                        ? {}
                        : { variant: variables.variant }),
                },
            });
            if (!response.ok) {
                const message = await getBlockPlacementError(response);
                if (response.status < 500 && response.status !== 408) {
                    throw new BlockPlacementRejectedError(message);
                }
                throw new Error(message);
            }

            return await response.json();
        },
        onMutate: async (variables) => {
            // An unconfirmed purchase must replay the exact request, even if
            // the garden now contains the block from the first attempt.
            if (variables.purchaseSent) {
                return;
            }
            const target = variables.target;
            const selectedGarden = target?.garden ?? garden;
            const queryKey = target?.gardenQueryKey ?? gardenQueryKey;
            const storageKey = target
                ? target.localSandboxStorageKey
                : localSandboxStorageKey;
            ensureBlockPlaceOperationId(variables);
            variables.variant ??= createEntityAppearanceVariantForPlacement(
                variables.blockName,
                Math.random,
            );
            if (!selectedGarden) {
                return;
            }

            return await withGardenOptimisticMutationLock(
                JSON.stringify(queryKey),
                async () => {
                    await cancelBlockPlacementQueries(
                        queryClient,
                        queryKey,
                        storageKey,
                    );
                    const currentGarden =
                        queryClient.getQueryData<CurrentGardenData>(queryKey) ??
                        selectedGarden;
                    const optimisticBlockId = storageKey
                        ? createLocalSandboxBlockId(variables.blockName)
                        : createOptimisticBlockId(variables.blockName);
                    variables.localBlockId = storageKey
                        ? optimisticBlockId
                        : undefined;
                    if (
                        isAppearanceVariantEntityName(variables.blockName) &&
                        variables.variant === undefined &&
                        !requiresExplicitAppearanceVariantSelection(
                            variables.blockName,
                        )
                    ) {
                        variables.variant =
                            selectEntityAppearanceVariant(
                                variables.blockName,
                                optimisticBlockId,
                            ) ?? undefined;
                    }
                    if (
                        isAppearanceVariantEntityName(variables.blockName) &&
                        !isValidEntityAppearanceVariant(
                            variables.blockName,
                            variables.variant,
                        )
                    ) {
                        throw new BlockPlacementRejectedError(
                            'Odaberi varijantu izgleda prije postavljanja.',
                        );
                    }
                    const optimisticPlacement = createOptimisticBlockPlacement(
                        currentGarden,
                        blockData,
                        variables.blockName,
                        optimisticBlockId,
                        {
                            preferredPosition:
                                variables.position ??
                                getPreferredBlockPlacementPosition(
                                    gameCamera?.getSnapshot(),
                                ),
                            requestedPosition: variables.position,
                            variant: variables.variant,
                        },
                    );
                    if (!optimisticPlacement) {
                        return;
                    }

                    variables.position = {
                        x: optimisticPlacement.position.x,
                        y: optimisticPlacement.position.z,
                    };
                    variables.expectedExistingBlocks =
                        optimisticPlacement.existingBlocks;
                    const nextGarden = {
                        ...currentGarden,
                        stacks: optimisticPlacement.stacks,
                    };
                    queueBlockPlacementDropAnimation(optimisticBlockId);
                    queryClient.setQueryData<CurrentGardenData>(
                        queryKey,
                        nextGarden,
                    );
                    if (storageKey) {
                        persistLocalSandboxGarden(storageKey, nextGarden);
                        return { optimisticBlockId, sunflowerAmount: 0 };
                    }

                    const placedBlockData = blockData?.find(
                        (block) =>
                            block.information.name === variables.blockName,
                    );
                    // Sandbox gardens build for free — no sunflowers are spent.
                    const amount = selectedGarden.isSandbox
                        ? 0
                        : (placedBlockData?.prices.sunflowers ?? 0);
                    if (amount > 0) {
                        queuePlacedBlockEffect(optimisticBlockId, {
                            kind: 'sunflowers',
                            amount,
                        });
                        queryClient.setQueryData<CurrentAccountData | null>(
                            currentAccountKeys,
                            (currentAccount) =>
                                updateCurrentAccountSunflowers(
                                    currentAccount,
                                    -amount,
                                ),
                        );
                    }

                    return {
                        optimisticBlockId,
                        sunflowerAmount: amount,
                    };
                },
            );
        },
        onSuccess: (data, { target }, context) => {
            if (!context?.optimisticBlockId) {
                return;
            }

            confirmBlockPlacementDropAnimation(
                context.optimisticBlockId,
                data.id,
            );
            queryClient.setQueryData<CurrentGardenData | null>(
                target?.gardenQueryKey ?? gardenQueryKey,
                (currentGarden) =>
                    currentGarden
                        ? replaceOptimisticBlockId(
                              currentGarden,
                              context.optimisticBlockId,
                              data.id,
                              data.variant,
                          )
                        : currentGarden,
            );
        },
        onError: (error, { target }, context) => {
            console.error('Error creating block', error);
            if (context?.optimisticBlockId) {
                queryClient.setQueryData<CurrentGardenData | null>(
                    target?.gardenQueryKey ?? gardenQueryKey,
                    (currentGarden) =>
                        currentGarden
                            ? removeOptimisticBlockId(
                                  currentGarden,
                                  context.optimisticBlockId,
                              )
                            : currentGarden,
                );
                cancelBlockPlacementDropAnimation(context.optimisticBlockId);
            }
            if (context?.sunflowerAmount) {
                queryClient.setQueryData<CurrentAccountData | null>(
                    currentAccountKeys,
                    (currentAccount) =>
                        updateCurrentAccountSunflowers(
                            currentAccount,
                            context.sunflowerAmount,
                        ),
                );
            }
        },
        onSettled: async (_data, _error, { target }) => {
            if (
                target ? target.localSandboxStorageKey : localSandboxStorageKey
            ) {
                return;
            }

            const lastPlacement = queryClient.isMutating({ mutationKey }) === 1;
            if (lastPlacement) {
                await queryClient.invalidateQueries({
                    queryKey: currentAccountKeys,
                });
            }
            if (target || lastPlacement) {
                await queryClient.invalidateQueries({
                    queryKey: target?.gardenQueryKey ?? gardenQueryKey,
                });
            }
            if (lastPlacement) {
                await queryClient.invalidateQueries({
                    queryKey: tutorialChecklistKeys,
                });
            }
        },
    });
}
