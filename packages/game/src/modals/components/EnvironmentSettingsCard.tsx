import { useId } from 'react';
import { GameSettingsCard } from '../../shared-ui/game-pieces/GameSettingsCard';
import { GameSettingsRow } from '../../shared-ui/game-pieces/GameSettingsRow';
import { GameToggle } from '../../shared-ui/game-pieces/GameToggle';
import { useGameState } from '../../useGameState';

export function EnvironmentSettingsCard() {
    const id = useId();
    const dayNightCycleDisabled = useGameState(
        (state) => state.dayNightCycleDisabled,
    );
    const setDayNightCycleDisabled = useGameState(
        (state) => state.setDayNightCycleDisabled,
    );
    const weatherVisualizationDisabled = useGameState(
        (state) => state.weatherVisualizationDisabled,
    );
    const setWeatherVisualizationDisabled = useGameState(
        (state) => state.setWeatherVisualizationDisabled,
    );

    return (
        <GameSettingsCard>
            <GameSettingsRow
                description="Isključi izmjenu dana i noći za stalni dnevni prikaz vrta."
                descriptionId={`${id}-day-hint`}
                label="Uvijek dan"
                labelId={`${id}-day`}
            >
                <GameToggle
                    aria-describedby={`${id}-day-hint`}
                    aria-labelledby={`${id}-day`}
                    checked={dayNightCycleDisabled}
                    onCheckedChange={setDayNightCycleDisabled}
                />
            </GameSettingsRow>
            <GameSettingsRow
                description="Isključi prikaz vremena za stalno sunčani prikaz vrta."
                descriptionId={`${id}-sunny-hint`}
                label="Uvijek sunčano"
                labelId={`${id}-sunny`}
            >
                <GameToggle
                    aria-describedby={`${id}-sunny-hint`}
                    aria-labelledby={`${id}-sunny`}
                    checked={weatherVisualizationDisabled}
                    onCheckedChange={setWeatherVisualizationDisabled}
                />
            </GameSettingsRow>
        </GameSettingsCard>
    );
}
