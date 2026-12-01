import { clientAuthenticated } from '@gredice/client';
import { useQuery } from '@tanstack/react-query';

export const giftBoxStatusKey = (
    gardenId: number | undefined,
    blockId: string | null,
) => ['garden-gift-box-status', gardenId, blockId];

export function useGiftBoxStatus(
    gardenId: number | undefined,
    blockId: string | null,
) {
    return useQuery({
        queryKey: giftBoxStatusKey(gardenId, blockId),
        enabled: gardenId !== undefined && Boolean(blockId),
        retry: false,
        gcTime: 0,
        queryFn: async ({ signal }) => {
            if (gardenId === undefined || !blockId) {
                throw new Error('Poklon kutija nije odabrana.');
            }
            const response = await clientAuthenticated().api.gardens[
                ':gardenId'
            ].blocks[':blockId']['open-gift-box'].$get(
                { param: { gardenId: gardenId.toString(), blockId } },
                { init: { cache: 'no-store', signal } },
            );
            if (response.status === 404) {
                throw new Error('Poklon kutija nije pronađena.');
            }
            if (response.status !== 200) {
                throw new Error('Podatke o poklon kutiji nije moguće učitati.');
            }
            return response.json();
        },
        refetchInterval: ({ state }) => {
            if (state.status !== 'success' || state.data?.status !== 'locked') {
                return false;
            }
            const untilOpening =
                Date.parse(state.data.unlocksAt) -
                Date.parse(state.data.serverTime);
            return Math.max(1000, Math.min(untilOpening, 86_400_000));
        },
    });
}
