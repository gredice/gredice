import { GameSettingsIcon } from '@gredice/ui/GameIcons';
import { Stack } from '@gredice/ui/Stack';
import { GameSectionHeader } from '../../shared-ui/game-pieces/GameSectionHeader';
import { TimeZoneSettingsCard } from './TimeZoneSettingsCard';
import { UserBirthdayCard } from './UserBirthdayCard';
import { UserProfileCard } from './UserProfileCard';

export function GeneralTab() {
    return (
        <Stack spacing={6}>
            <GameSectionHeader icon={<GameSettingsIcon aria-hidden />}>
                Profil
            </GameSectionHeader>
            <Stack spacing={3}>
                <UserProfileCard />
                <UserBirthdayCard />
                <TimeZoneSettingsCard />
            </Stack>
        </Stack>
    );
}
