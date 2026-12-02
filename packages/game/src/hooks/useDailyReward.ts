import { clientAuthenticated } from '@gredice/client';
import { useQuery } from '@tanstack/react-query';

export const dailyRewardKeys = ['accounts', 'current', 'sunflowers', 'daily'];

export function useDailyReward(enabled = true) {
    return useQuery({
        queryKey: dailyRewardKeys,
        queryFn: async () => {
            const res =
                await clientAuthenticated().api.accounts.current.sunflowers.daily.$get();
            if (!res.ok) throw new Error('Failed to load daily reward');
            return res.json();
        },
        enabled,
        staleTime: 1000 * 60 * 5, // 5 minutes
    });
}
