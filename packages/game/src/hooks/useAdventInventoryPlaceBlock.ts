import { clientAuthenticated } from '@gredice/client';
import {
    type QueryClient,
    useMutation,
    useQueryClient,
} from '@tanstack/react-query';
import { useRef } from 'react';
import { useGameState } from '../useGameState';
import { ensureBlockPlaceOperationId } from './blockPlaceOperation';
import { currentAccountKeys, useCurrentAccount } from './useCurrentAccount';
import { currentGardenKeys } from './useCurrentGarden';
import { inventoryQueryKey } from './useInventory';
import { tutorialChecklistKeys } from './useTutorialChecklist';

const pendingPlacements = new WeakMap<QueryClient, Map<string, string>>();
const placementFailed = 'Predmet nije moguće postaviti. Pokušaj ponovno.';

export function useAdventInventoryPlaceBlock(gardenId: number | undefined) {
    const queryClient = useQueryClient();
    const { data: account } = useCurrentAccount(gardenId !== undefined);
    const winterMode = useGameState((state) => state.winterMode);
    const authority = useRef({ accountId: account?.id, gardenId });
    authority.current = { accountId: account?.id, gardenId };

    const mutation = useMutation({
        mutationKey: ['inventory', 'adventPlaceBlock'],
        mutationFn: async (target: {
            accountId: string;
            gardenId: number;
            entityId: string;
        }) => {
            const cachedAccount = queryClient.getQueryData<{ id: string }>(
                currentAccountKeys,
            );
            if (
                target.accountId !== cachedAccount?.id ||
                target.accountId !== authority.current.accountId ||
                target.gardenId !== authority.current.gardenId
            ) {
                throw new Error(
                    'Račun ili odabrani vrt promijenio se. Pokušaj ponovno.',
                );
            }

            let operations = pendingPlacements.get(queryClient);
            if (!operations) {
                operations = new Map();
                pendingPlacements.set(queryClient, operations);
            }
            const key = JSON.stringify([
                target.accountId,
                target.gardenId,
                target.entityId,
            ]);
            const operationId = ensureBlockPlaceOperationId({
                operationId: operations.get(key),
            });
            operations.set(key, operationId);

            let response: Response;
            try {
                response = await clientAuthenticated().api.inventory.advent[
                    ':gardenId'
                ].items.block[':entityId'].place.$post({
                    param: {
                        gardenId: target.gardenId.toString(),
                        entityId: target.entityId,
                    },
                    json: { operationId },
                });
            } catch {
                throw new Error(placementFailed);
            }

            // An uncertain response may have already consumed the item.
            if (
                response.ok ||
                (response.status >= 400 && response.status < 500)
            ) {
                operations.delete(key);
            }
            if (!response.ok) {
                const body: unknown = await response.json().catch(() => null);
                throw new Error(
                    body &&
                        typeof body === 'object' &&
                        'error' in body &&
                        typeof body.error === 'string'
                        ? body.error
                        : placementFailed,
                );
            }
        },
        onSettled: async (_data, _error, target) => {
            await Promise.all([
                queryClient.invalidateQueries({ queryKey: inventoryQueryKey }),
                queryClient.invalidateQueries({
                    queryKey: currentGardenKeys(winterMode, target.gardenId),
                }),
                queryClient.invalidateQueries({
                    queryKey: tutorialChecklistKeys,
                }),
            ]);
        },
    });

    return {
        canPlace: Boolean(account && gardenId !== undefined),
        error: mutation.error,
        isPending: mutation.isPending,
        place: (entityId: string, onSuccess: () => void) => {
            if (!account || gardenId === undefined || mutation.isPending)
                return;
            mutation.mutate(
                { accountId: account.id, gardenId, entityId },
                { onSuccess },
            );
        },
    };
}
