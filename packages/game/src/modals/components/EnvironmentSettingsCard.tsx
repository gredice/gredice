import { GameCheckbox } from '../../shared-ui/game-pieces/GameCheckbox';
import { GameSettingsCard } from '../../shared-ui/game-pieces/GameSettingsCard';
import { useGameState } from '../../useGameState';

export function EnvironmentSettingsCard() {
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
            <GameCheckbox
                label="Uvijek dan"
                description="Isključi izmjenu dana i noći za stalni dnevni prikaz vrta."
                checked={dayNightCycleDisabled}
                onCheckedChange={(checked) =>
                    setDayNightCycleDisabled(checked === true)
                }
            />
            <GameCheckbox
                label="Uvijek sunčano"
                description="Isključi prikaz vremena za stalno sunčani prikaz vrta."
                checked={weatherVisualizationDisabled}
                onCheckedChange={(checked) =>
                    setWeatherVisualizationDisabled(checked === true)
                }
            />
        </GameSettingsCard>
    );
}
