import { cx } from '@gredice/ui/utils';
import { useId, useState } from 'react';
import {
    type GameCloudShadowMode,
    type GameQualityCustomProfile,
    type GameQualitySetting,
    isGameQualitySetting,
    modelDetailScaleRange,
} from '../../scene/gameQuality';
import { GameSelect } from '../../shared-ui/game-pieces/GameSelect';
import { GameSettingsCard } from '../../shared-ui/game-pieces/GameSettingsCard';
import { GameSettingsRow } from '../../shared-ui/game-pieces/GameSettingsRow';
import { GameSliderField } from '../../shared-ui/game-pieces/GameSliderField';
import { GameToggle } from '../../shared-ui/game-pieces/GameToggle';
import {
    gameSettingsHintClassName,
    gameSettingsLabelClassName,
    gameSettingsRevealClassName,
    gameSettingsRuleClassName,
} from '../../shared-ui/game-pieces/gameSettingsClassNames';
import { useGameState } from '../../useGameState';

type ShadowMapSizeOption = '1024' | '2048' | '4096';

const qualityOptions = [
    { label: 'Automatski', value: 'auto' },
    { label: 'Niska', value: 'low' },
    { label: 'Srednja', value: 'medium' },
    { label: 'Visoka', value: 'high' },
    { label: 'Prilagođeno', value: 'custom' },
] satisfies Array<{ label: string; value: GameQualitySetting }>;

const qualityDescriptions = {
    auto: 'Prilagođava detalje, sjene i efekte mogućnostima uređaja.',
    low: 'Smanjuje detalje, sjene i efekte za stabilniji prikaz.',
    medium: 'Uravnotežuje detalje i performanse.',
    high: 'Prikazuje najviše detalja, sjene i efekte.',
    custom: 'Koristi ručno odabrane detalje, sjene i efekte.',
} satisfies Record<GameQualitySetting, string>;

const cloudShadowModeOptions = [
    { label: 'Oštre', value: 'hard' },
    { label: 'Mekane', value: 'soft' },
] satisfies Array<{ label: string; value: GameCloudShadowMode }>;

const shadowMapSizeOptions = [
    { label: '1024 px', value: '1024' },
    { label: '2048 px', value: '2048' },
    { label: '4096 px', value: '4096' },
] satisfies Array<{ label: string; value: ShadowMapSizeOption }>;

function formatDpr(value: number) {
    return `${value.toFixed(value % 1 === 0 ? 0 : 2)}x`;
}

function formatPercent(value: number) {
    return `${Math.round(value * 100)}%`;
}

function shadowMapSizeOption(value: number): ShadowMapSizeOption {
    switch (value) {
        case 1024:
            return '1024';
        case 4096:
            return '4096';
        default:
            return '2048';
    }
}

function parseShadowMapSizeOption(value: ShadowMapSizeOption) {
    switch (value) {
        case '1024':
            return 1024;
        case '4096':
            return 4096;
        default:
            return 2048;
    }
}

export function QualitySettingsCard() {
    const shadowsLabelId = useId();
    // The custom settings ease open when the player picks them, not when
    // the card opens with them already chosen.
    const [customPicked, setCustomPicked] = useState(false);
    const revealClassName = customPicked
        ? gameSettingsRevealClassName
        : undefined;
    const gameQualitySetting = useGameState(
        (state) => state.gameQualitySetting,
    );
    const setGameQualitySetting = useGameState(
        (state) => state.setGameQualitySetting,
    );
    const customQualityProfile = useGameState(
        (state) => state.gameQualityCustomProfile,
    );
    const setGameQualityCustomProfile = useGameState(
        (state) => state.setGameQualityCustomProfile,
    );

    const handleQualityChange = (value: string) => {
        if (isGameQualitySetting(value)) {
            setCustomPicked(true);
            setGameQualitySetting(value);
        }
    };

    const updateCustomProfile = (
        updates: Partial<GameQualityCustomProfile>,
    ) => {
        setGameQualityCustomProfile({
            ...customQualityProfile,
            ...updates,
        });
    };

    return (
        <GameSettingsCard>
            <GameSelect
                label="Kvaliteta prikaza"
                value={gameQualitySetting}
                onValueChange={handleQualityChange}
                items={qualityOptions}
            />
            <span className={gameSettingsHintClassName}>
                {qualityDescriptions[gameQualitySetting]}
            </span>
            {gameQualitySetting === 'custom' && (
                <>
                    <div
                        className={cx(
                            gameSettingsRuleClassName,
                            revealClassName,
                        )}
                    />
                    <div
                        className={cx(
                            gameSettingsLabelClassName,
                            revealClassName,
                        )}
                    >
                        Napredne postavke
                    </div>
                    <div className={cx('flex flex-col gap-2', revealClassName)}>
                        <GameSliderField
                            label="Oštrina prikaza"
                            valueLabel={formatDpr(customQualityProfile.dpr)}
                            value={[customQualityProfile.dpr]}
                            min={1}
                            max={3}
                            step={0.25}
                            onValueChange={(value) =>
                                updateCustomProfile({
                                    dpr: value[0] ?? customQualityProfile.dpr,
                                })
                            }
                        />
                        <GameSliderField
                            label="Detalji modela"
                            valueLabel={formatPercent(
                                customQualityProfile.modelDetailScale,
                            )}
                            value={[customQualityProfile.modelDetailScale]}
                            min={modelDetailScaleRange.min}
                            max={modelDetailScaleRange.max}
                            step={0.05}
                            onValueChange={(value) =>
                                updateCustomProfile({
                                    modelDetailScale:
                                        value[0] ??
                                        customQualityProfile.modelDetailScale,
                                })
                            }
                        />
                        <GameSliderField
                            label="Dekoracije tla"
                            valueLabel={formatPercent(
                                customQualityProfile.groundDecorationDensity,
                            )}
                            value={[
                                customQualityProfile.groundDecorationDensity,
                            ]}
                            min={0}
                            max={1}
                            step={0.05}
                            onValueChange={(value) =>
                                updateCustomProfile({
                                    groundDecorationDensity:
                                        value[0] ??
                                        customQualityProfile.groundDecorationDensity,
                                })
                            }
                        />
                        <GameSliderField
                            label="Kišne čestice"
                            valueLabel={formatPercent(
                                customQualityProfile.rainParticleMultiplier,
                            )}
                            value={[
                                customQualityProfile.rainParticleMultiplier,
                            ]}
                            min={0}
                            max={1}
                            step={0.05}
                            onValueChange={(value) =>
                                updateCustomProfile({
                                    rainParticleMultiplier:
                                        value[0] ??
                                        customQualityProfile.rainParticleMultiplier,
                                })
                            }
                        />
                        <GameSliderField
                            label="Snježne čestice"
                            valueLabel={formatPercent(
                                customQualityProfile.snowParticleMultiplier,
                            )}
                            value={[
                                customQualityProfile.snowParticleMultiplier,
                            ]}
                            min={0}
                            max={1}
                            step={0.05}
                            onValueChange={(value) =>
                                updateCustomProfile({
                                    snowParticleMultiplier:
                                        value[0] ??
                                        customQualityProfile.snowParticleMultiplier,
                                })
                            }
                        />
                        <GameSliderField
                            label="Snježni prekrivač"
                            valueLabel={formatPercent(
                                customQualityProfile.snowOverlayMinCoverage,
                            )}
                            value={[
                                customQualityProfile.snowOverlayMinCoverage,
                            ]}
                            min={0}
                            max={1}
                            step={0.01}
                            onValueChange={(value) =>
                                updateCustomProfile({
                                    snowOverlayMinCoverage:
                                        value[0] ??
                                        customQualityProfile.snowOverlayMinCoverage,
                                })
                            }
                        />
                    </div>
                    <div className={gameSettingsRuleClassName} />
                    <GameSettingsRow label="Sjene" labelId={shadowsLabelId}>
                        <GameToggle
                            aria-labelledby={shadowsLabelId}
                            checked={customQualityProfile.shadows}
                            onCheckedChange={(shadows) =>
                                updateCustomProfile({ shadows })
                            }
                        />
                    </GameSettingsRow>
                    <div className="grid gap-3 sm:grid-cols-2">
                        <GameSelect
                            label="Rezolucija sjena"
                            value={shadowMapSizeOption(
                                customQualityProfile.shadowMapSize,
                            )}
                            disabled={!customQualityProfile.shadows}
                            onValueChange={(value) =>
                                updateCustomProfile({
                                    shadowMapSize:
                                        parseShadowMapSizeOption(value),
                                })
                            }
                            items={shadowMapSizeOptions}
                        />
                        <GameSelect
                            label="Sjene oblaka"
                            value={customQualityProfile.cloudShadowMode}
                            disabled={!customQualityProfile.shadows}
                            onValueChange={(value) =>
                                updateCustomProfile({
                                    cloudShadowMode: value,
                                })
                            }
                            items={cloudShadowModeOptions}
                        />
                    </div>
                </>
            )}
        </GameSettingsCard>
    );
}
