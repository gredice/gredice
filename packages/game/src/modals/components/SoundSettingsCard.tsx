import { Leaf, Play, Reset } from '@gredice/ui/icons';
import { useAudioPauseNotice } from '../../hooks/useAudioPauseNotice';
import { useGameAudio } from '../../hooks/useGameAudio';
import { GameNotice } from '../../shared-ui/game-pieces/GameNotice';
import { GameCandyButton } from '../../shared-ui/game-pieces/GamePieces';
import { GameSettingsCard } from '../../shared-ui/game-pieces/GameSettingsCard';
import { SoundSlider } from './SoundSlider';

const DEFAULT_VOLUMES = {
    master: 0.5,
    ambient: 0.5,
    music: 0.5,
    effects: 0.5,
};

export function SoundSettingsCard() {
    const {
        isSuspended,
        resumeIfNeeded,
        isMuted: isMasterMuted,
        setMuted: setMasterMuted,
        volume: masterVolume,
        setVolume: setMasterVolume,
        ambient: {
            isMuted: ambientMuted,
            volume: ambientVolume,
            setMuted: setAmbientMuted,
            setVolume: setAmbientVolume,
        },
        music: {
            isMuted: musicMuted,
            volume: musicVolume,
            setMuted: setMusicMuted,
            setVolume: setMusicVolume,
        },
        effects: {
            isMuted: effectsMuted,
            volume: effectsVolume,
            setMuted: setEffectsMuted,
            setVolume: setEffectsVolume,
        },
    } = useGameAudio();
    const showPausedNotice = useAudioPauseNotice(isSuspended);

    function handleMasterVolumeChange(newVolume: number) {
        setMasterVolume(newVolume);
        setMasterMuted(newVolume === 0);
    }

    function handleChannelVolumeChange(
        newVolume: number,
        setVolume: (volume: number) => Promise<void>,
        setMuted: (muted: boolean) => Promise<void>,
    ) {
        setVolume(newVolume);
        if (newVolume > 0) {
            setMuted(false);
        }
    }

    function handleReset() {
        setMasterVolume(DEFAULT_VOLUMES.master);
        setAmbientVolume(DEFAULT_VOLUMES.ambient);
        setMusicVolume(DEFAULT_VOLUMES.music);
        setEffectsVolume(DEFAULT_VOLUMES.effects);
        setMasterMuted(false);
        setAmbientMuted(false);
        setMusicMuted(false);
        setEffectsMuted(false);
    }

    const masterOff = isMasterMuted || masterVolume === 0;

    return (
        <GameSettingsCard>
            {showPausedNotice && (
                <GameNotice
                    action={
                        <GameCandyButton
                            onClick={resumeIfNeeded}
                            startDecorator={
                                <Play aria-hidden className="size-4" />
                            }
                            tone="grass"
                        >
                            Nastavi
                        </GameCandyButton>
                    }
                    icon={<Leaf aria-hidden />}
                    role="alert"
                    tone="grass"
                >
                    Zvuk je privremeno pauziran.
                </GameNotice>
            )}
            <div className="flex flex-col gap-2">
                <SoundSlider
                    value={Math.round(masterVolume * 100)}
                    muted={isMasterMuted}
                    pressed={isMasterMuted}
                    onChange={(value) => handleMasterVolumeChange(value / 100)}
                    onMuteToggle={() => setMasterMuted(!isMasterMuted)}
                    label="Glavno"
                />
                <SoundSlider
                    value={Math.round(ambientVolume * 100)}
                    muted={masterOff || ambientMuted}
                    pressed={ambientMuted}
                    onChange={(value) =>
                        handleChannelVolumeChange(
                            value / 100,
                            setAmbientVolume,
                            setAmbientMuted,
                        )
                    }
                    onMuteToggle={() => setAmbientMuted(!ambientMuted)}
                    label="Ambientalno"
                />
                <SoundSlider
                    value={Math.round(musicVolume * 100)}
                    muted={masterOff || musicMuted}
                    pressed={musicMuted}
                    onChange={(value) =>
                        handleChannelVolumeChange(
                            value / 100,
                            setMusicVolume,
                            setMusicMuted,
                        )
                    }
                    onMuteToggle={() => setMusicMuted(!musicMuted)}
                    label="Glazba"
                />
                <SoundSlider
                    value={Math.round(effectsVolume * 100)}
                    muted={masterOff || effectsMuted}
                    pressed={effectsMuted}
                    onChange={(value) =>
                        handleChannelVolumeChange(
                            value / 100,
                            setEffectsVolume,
                            setEffectsMuted,
                        )
                    }
                    onMuteToggle={() => setEffectsMuted(!effectsMuted)}
                    label="Efekti"
                />
            </div>
            <GameCandyButton
                className="self-end"
                onClick={handleReset}
                startDecorator={<Reset aria-hidden className="size-4" />}
                tone="cream"
            >
                Vrati zadano
            </GameCandyButton>
        </GameSettingsCard>
    );
}
