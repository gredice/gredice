import { GameSettingsIcon } from '@gredice/ui/GameIcons';
import { Stack } from '@gredice/ui/Stack';
import { gameFadeInClassName } from '../../shared-ui/game-motion';
import { GameSectionHeader } from '../../shared-ui/game-pieces/GameSectionHeader';
import { useGeneralTabWaited } from './GeneralTabSkeleton';
import { TimeZoneSettingsCard } from './TimeZoneSettingsCard';
import { UserBirthdayCard } from './UserBirthdayCard';
import { UserProfileCard } from './UserProfileCard';

export function GeneralTab() {
    // Taking the place of its skeleton, the content fades in once.
    const arrived = useGeneralTabWaited();
    return (
        <Stack
            className={arrived ? gameFadeInClassName : undefined}
            spacing={6}
        >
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
