import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { queryKey } from '../../../packages/game/src/hooks/useCurrentUser';
import { gardenAccountGroupsKeys } from '../../../packages/game/src/hooks/useGardenAccountGroups';
import { queryKey as loginKeys } from '../../../packages/game/src/hooks/useUserLogins';
import { SecurityTab } from '../../../packages/game/src/modals/components/SecurityTab';
import { GameModal } from '../../../packages/game/src/shared-ui/game-modal';

export function SecurityTabStory({
    accountId = 'account-a',
    guest = false,
    fetchLogins = false,
}: {
    accountId?: string;
    guest?: boolean;
    fetchLogins?: boolean;
}) {
    const [client] = useState(() => {
        const cache = new QueryClient();
        cache.setQueryData(queryKey.currentUser, {
            id: 'user-id',
            isTemporary: guest,
            userName: 'user@example.com',
        });
        if (!fetchLogins) {
            cache.setQueryData(loginKeys.userLogins('user-id'), {
                methods: [{ provider: 'password' }],
            });
        }
        cache.setQueryData(gardenAccountGroupsKeys, [
            { accountId, isCurrent: true },
        ]);
        return cache;
    });
    useEffect(() => {
        client.setQueryData(gardenAccountGroupsKeys, [
            { accountId, isCurrent: true },
        ]);
    }, [accountId, client]);

    return (
        <QueryClientProvider client={client}>
            <GameModal open showHeader title="Postavke">
                <SecurityTab />
            </GameModal>
        </QueryClientProvider>
    );
}
