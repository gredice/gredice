import { clientAuthenticated } from '@gredice/client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useGameState } from '../useGameState';
import { currentGardenKeys } from './useCurrentGarden';
import { useGardensKeys } from './useGardens';
import { tutorialChecklistKeys } from './useTutorialChecklist';

type RenameGardenVariables = {
    name: string;
};

export function useRenameGarden(gardenId?: number) {
    const queryClient = useQueryClient();
    const winterMode = useGameState((state) => state.winterMode);
    const gardenQueryKey = currentGardenKeys(winterMode);

    return useMutation({
        mutationFn: async ({ name }: RenameGardenVariables) => {
            if (!gardenId) {
                throw new Error('Garden ID is required to rename a garden');
            }

            const trimmedName = name.trim();
            if (!trimmedName) {
                throw new Error('Garden name is required');
            }

            const response = await clientAuthenticated().api.gardens[
                ':gardenId'
            ].$patch({
                param: { gardenId: gardenId.toString() },
                json: { name: trimmedName },
            });
            if (!response.ok) {
                throw new Error('Failed to rename garden');
            }
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: gardenQueryKey });
            queryClient.invalidateQueries({ queryKey: useGardensKeys });
            queryClient.invalidateQueries({ queryKey: tutorialChecklistKeys });
        },
        onError: (error) => {
            console.error('Failed to rename garden:', error);
        },
    });
}
