import { GameControllerIcon } from '@gredice/ui/GameIcons';
import { Stack } from '@gredice/ui/Stack';
import { GameSectionHeader } from '../../shared-ui/game-pieces/GameSectionHeader';
import { EnvironmentSettingsCard } from './EnvironmentSettingsCard';
import { QualitySettingsCard } from './QualitySettingsCard';

export function GameTab() {
    return (
        <Stack spacing={6}>
            <GameSectionHeader icon={<GameControllerIcon aria-hidden />}>
                Igra
            </GameSectionHeader>
            <Stack spacing={3}>
                <QualitySettingsCard />
                <EnvironmentSettingsCard />
            </Stack>
        </Stack>
    );
}
