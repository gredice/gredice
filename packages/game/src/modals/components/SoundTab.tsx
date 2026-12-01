import { GameSpeakerIcon } from '@gredice/ui/GameIcons';
import { Stack } from '@gredice/ui/Stack';
import { GameSectionHeader } from '../../shared-ui/game-pieces/GameSectionHeader';
import { HapticSettingsCard } from './HapticSettingsCard';
import { SoundSettingsCard } from './SoundSettingsCard';

export function SoundTab() {
    return (
        <Stack spacing={6}>
            <GameSectionHeader icon={<GameSpeakerIcon aria-hidden />}>
                Zvuk
            </GameSectionHeader>
            <Stack spacing={3}>
                <SoundSettingsCard />
                <HapticSettingsCard />
            </Stack>
        </Stack>
    );
}
