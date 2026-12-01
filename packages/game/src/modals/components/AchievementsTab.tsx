import { GameTrophyIcon } from '@gredice/ui/GameIcons';
import { Stack } from '@gredice/ui/Stack';
import { AchievementsOverview } from '../../shared-ui/achievements/AchievementsOverview';
import { GameSectionHeader } from '../../shared-ui/game-pieces/GameSectionHeader';

/**
 * The achievements section of the profile modal. Its guide opens from the
 * modal's help medallion (`overviewSectionHelp`).
 */
export function AchievementsTab() {
    return (
        <Stack spacing={6}>
            <GameSectionHeader icon={<GameTrophyIcon aria-hidden />}>
                Postignuća
            </GameSectionHeader>
            <AchievementsOverview />
        </Stack>
    );
}
