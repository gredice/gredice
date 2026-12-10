import { clientAuthenticated } from '@gredice/client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useGardensKeys } from './useGardens';

type SwitchGardenAccountVariables = {
    accountId: string;
};

export function useSwitchGardenAccount() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async ({ accountId }: SwitchGardenAccountVariables) => {
            const response =
                await clientAuthenticated().api.accounts.switch.$post({
                    json: { accountId },
                });
            if (!response.ok) {
                throw new Error(
                    `Failed to switch account: ${response.status} ${response.statusText}`,
                );
            }

            return response.json();
        },
        onSuccess: () => {
            // The owned garden list is keyed by the active session account.
            void queryClient.resetQueries({
                queryKey: useGardensKeys,
                exact: true,
            });
        },
        retry: 1,
    });
}
