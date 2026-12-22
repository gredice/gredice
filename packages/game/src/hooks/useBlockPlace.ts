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
import { useSaveSandbox } from '../controlledSandbox';
import { createLocalSandboxBlockId } from '../localSandboxGarden';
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
    replay?: boolean;
    rotation?: number;
    target?: GardenBlockMutationTarget;
    variant?: number;
};

export class BlockPlacementRejectedError extends Error {}

type BlockPlacePosition = {
    x: number;
    y: number;
};

const definitivePurchaseRejectionCodes = new Set([
    'APPEARANCE_VARIANT_INVALID',
    'APPEARANCE_VARIANT_REQUIRED',
    'BLOCK_NOT_FOUND',
    'BLOCK_NOT_FOR_SALE',
    'BLOCK_NOT_PURCHASABLE_NOW',
    'BLOCK_PLACEMENT_INVALID',
    'INSUFFICIENT_SUNFLOWERS',
    'ROTATED_BLOCK_PLACEMENT_REJECTED',
]);

export class BlockPlacementUnconfirmedError extends Error {
    constructor(
        message: string,
        readonly status: number,
    ) {
        super(message);
    }
}

async function getBlockPlacementError(response: Response, replay: boolean) {
    const responseText = await response.text();
    let body: unknown;
    try {
        body = JSON.parse(responseText);
    } catch {
        // Gateways and interrupted requests can return a non-JSON response.
    }
    const message =
        body &&
        typeof body === 'object' &&
        'error' in body &&
        typeof body.error === 'string'
            ? body.error
            : responseText || 'Failed to place block';
    const code =
        body && typeof body === 'object' && 'code' in body
            ? body.code
            : undefined;
    // The account-deletion fence also returns GARDEN_STATE_CHANGED. Only
    // the stack conflict runs after the transaction checks for a receipt.
    const rejectedStack =
        code === 'GARDEN_STATE_CHANGED' &&
        message ===
            'Invalid block placement: stack changed while placing block';
    const rejectedInput =
        !replay &&
        response.status === 400 &&
        body &&
        typeof body === 'object' &&
        'success' in body &&
        body.success === false;
    const definitiveRejection =
        (response.status === 404 &&
            code === 'ROTATED_BLOCK_PLACEMENT_REJECTED') ||
        ((response.status === 400 || response.status === 409) &&
            ((typeof code === 'string' &&
                definitivePurchaseRejectionCodes.has(code)) ||
                rejectedStack ||
                rejectedInput));

    return definitiveRejection
        ? new BlockPlacementRejectedError(message)
        : new BlockPlacementUnconfirmedError(message, response.status);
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

const pendingPlacementRefreshes = new WeakMap<
    QueryClient,
    Map<string, QueryKey>
>();

export function queueBlockPlacementRefresh(
    client: QueryClient,
    gardenQueryKey: QueryKey,
) {
    let gardens = pendingPlacementRefreshes.get(client);
    if (!gardens) {
        const batch = new Map<string, QueryKey>();
        gardens = batch;
        pendingPlacementRefreshes.set(client, batch);
        const unsubscribe = client.getMutationCache().subscribe((event) => {
            if (
                event.type !== 'updated' ||
                (event.action.type !== 'success' &&
                    event.action.type !== 'error') ||
                client.isMutating({ mutationKey }) !== 0
            ) {
                return;
            }

            unsubscribe();
            pendingPlacementRefreshes.delete(client);
            for (const queryKey of [
                ...batch.values(),
                currentAccountKeys,
                tutorialChecklistKeys,
            ]) {
                void client.invalidateQueries({ queryKey });
            }
        });
    }
    gardens.set(JSON.stringify(gardenQueryKey), gardenQueryKey);
}

export function useBlockPlace() {
    const saveSandbox = useSaveSandbox();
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

            if (!variables.replay) {
                variables.variant ??= createEntityAppearanceVariantForPlacement(
                    variables.blockName,
                    Math.random,
                );
            }
            const operationId = ensureBlockPlaceOperationId(variables);

            if (storageKey) {
                return {
                    id:
                        variables.localBlockId ??
                        createLocalSandboxBlockId(variables.blockName),
                    variant: variables.variant ?? null,
                };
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
                    ...(variables.rotation === undefined
                        ? {}
                        : { rotation: variables.rotation }),
                    ...(variables.variant === undefined
                        ? {}
                        : { variant: variables.variant }),
                },
            });
            if (!response.ok) {
                throw await getBlockPlacementError(
                    response,
                    Boolean(variables.replay),
                );
            }

            const receipt = await response.json();
            if (typeof receipt?.id !== 'string' || !receipt.id) {
                throw new BlockPlacementUnconfirmedError(
                    'Missing purchase receipt',
                    response.status,
                );
            }
            return receipt;
        },
        onMutate: async (variables) => {
            const target = variables.target;
            const selectedGarden = target?.garden ?? garden;
            const queryKey = target?.gardenQueryKey ?? gardenQueryKey;
            const storageKey = target
                ? target.localSandboxStorageKey
                : localSandboxStorageKey;
            if (!storageKey) {
                queueBlockPlacementRefresh(queryClient, queryKey);
            }
            // An unconfirmed purchase must replay the exact request, even if
            // the garden now contains the block from the first attempt.
            if (variables.replay) {
                return;
            }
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
                            rotation: variables.rotation,
                            variant: variables.variant,
                        },
                    );
                    if (!optimisticPlacement) {
                        if (storageKey && target) {
                            throw new BlockPlacementRejectedError(
                                'Invalid placement',
                            );
                        }
                        return;
                    }
                    if (
                        variables.expectedExistingBlocks &&
                        (variables.expectedExistingBlocks.length !==
                            optimisticPlacement.existingBlocks.length ||
                            variables.expectedExistingBlocks.some(
                                (id, index) =>
                                    id !==
                                    optimisticPlacement.existingBlocks[index],
                            ))
                    ) {
                        if (storageKey) {
                            throw new BlockPlacementRejectedError(
                                'Garden stack changed',
                            );
                        }
                        return;
                    }

                    variables.position = {
                        x: optimisticPlacement.position.x,
                        y: optimisticPlacement.position.z,
                    };
                    variables.expectedExistingBlocks ??=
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
                        saveSandbox(storageKey, nextGarden);
                        return {
                            optimisticBlockId,
                            queryKey,
                            sunflowerAmount: 0,
                        };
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
                        queryKey,
                        sunflowerAmount: amount,
                    };
                },
            );
        },
        onSuccess: (data, _variables, context) => {
            if (!context?.optimisticBlockId) {
                return;
            }

            confirmBlockPlacementDropAnimation(
                context.optimisticBlockId,
                data.id,
            );
            queryClient.setQueryData<CurrentGardenData | null>(
                context.queryKey,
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
        onError: (error, _variables, context) => {
            console.error('Error creating block', error);
            if (context?.optimisticBlockId) {
                queryClient.setQueryData<CurrentGardenData | null>(
                    context.queryKey,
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
    });
}
