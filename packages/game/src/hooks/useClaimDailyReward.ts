import { clientAuthenticated } from '@gredice/client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { currentAccountKeys } from './useCurrentAccount';
import { dailyRewardKeys } from './useDailyReward';
import { tutorialChecklistKeys } from './useTutorialChecklist';

export function useClaimDailyReward() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async () => {
            const response =
                await clientAuthenticated().api.accounts.current.sunflowers.daily.$post();
            if (!response.ok) throw new Error('Failed to claim daily reward');
            return response.json();
        },
        onSuccess: async (state) => {
            await queryClient.cancelQueries({ queryKey: dailyRewardKeys });
            queryClient.setQueryData(dailyRewardKeys, state);
            queryClient.invalidateQueries({
                queryKey: currentAccountKeys,
                exact: true,
            });
            queryClient.invalidateQueries({ queryKey: tutorialChecklistKeys });
        },
    });
}
