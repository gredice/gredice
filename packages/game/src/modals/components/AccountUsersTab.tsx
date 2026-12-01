import { GameProfileIcon } from '@gredice/ui/GameIcons';
import { Stack } from '@gredice/ui/Stack';
import { GameSectionHeader } from '../../shared-ui/game-pieces/GameSectionHeader';
import { AccountUsersCard } from './AccountUsersCard';
import { ReceivedInvitationsCard } from './ReceivedInvitationsCard';

export function AccountUsersTab() {
    return (
        <Stack spacing={6}>
            <GameSectionHeader icon={<GameProfileIcon aria-hidden />}>
                Korisnici
            </GameSectionHeader>
            <Stack spacing={2}>
                <AccountUsersCard />
                <ReceivedInvitationsCard />
            </Stack>
        </Stack>
    );
}
