import { clientAuthenticated } from '@gredice/client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useGameState } from '../useGameState';
import { currentGardenKeys } from './useCurrentGarden';
import { giftBoxStatusKey } from './useGiftBoxStatus';
import { inventoryQueryKey } from './useInventory';

export function useOpenGiftBox() {
    const queryClient = useQueryClient();
    const winterMode = useGameState((state) => state.winterMode);
    const gardenQueryKey = currentGardenKeys(winterMode);

    return useMutation({
        mutationFn: async ({
            gardenId,
            blockId,
        }: {
            gardenId: number;
            blockId: string;
        }) => {
            const response = await clientAuthenticated().api.gardens[
                ':gardenId'
            ].blocks[':blockId']['open-gift-box'].$post({
                param: {
                    gardenId: gardenId.toString(),
                    blockId,
                },
            });

            if (response.status !== 200) {
                const payload: unknown = await response
                    .json()
                    .catch(() => null);
                const errorMessage =
                    payload &&
                    typeof payload === 'object' &&
                    'error' in payload &&
                    typeof payload.error === 'string'
                        ? payload.error
                        : 'Poklon kutija još nije dostupna ili se ne može otvoriti.';
                throw new Error(errorMessage);
            }

            return response.json();
        },
        onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: gardenQueryKey });
            void queryClient.invalidateQueries({ queryKey: inventoryQueryKey });
        },
        onError: (_error, { gardenId, blockId }) => {
            void queryClient.invalidateQueries({
                queryKey: giftBoxStatusKey(gardenId, blockId),
            });
        },
    });
}
