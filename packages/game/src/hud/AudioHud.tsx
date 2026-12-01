import { GameSpeakerIcon } from '@gredice/ui/GameIcons';
import { useCallback } from 'react';
import { useGameAudio } from '../hooks/useGameAudio';
import styles from './AudioHud.module.css';
import { HudControlButton } from './components/HudControlButton';

export function AudioHud() {
    const { isMuted, isSuspended, setMuted, resumeIfNeeded } = useGameAudio();

    const handleAudioToggle = useCallback(async () => {
        if (isSuspended) {
            await resumeIfNeeded();
            if (isMuted) {
                await setMuted(false);
            }
        } else {
            await setMuted(!isMuted);
        }
    }, [isSuspended, isMuted, resumeIfNeeded, setMuted]);

    // Show muted icon if either suspended or muted
    const shouldShowMuted = isMuted || isSuspended;

    return (
        <HudControlButton
            className={shouldShowMuted ? styles.muted : undefined}
            data-muted={shouldShowMuted ? 'true' : undefined}
            icon={
                <>
                    <GameSpeakerIcon />
                    {shouldShowMuted ? (
                        <span aria-hidden className={styles.slash} />
                    ) : null}
                </>
            }
            label={
                isSuspended
                    ? 'Kliknite da omogućite zvuk'
                    : isMuted
                      ? 'Uključi zvuk'
                      : 'Ugasi zvuk'
            }
            onClick={handleAudioToggle}
        />
    );
}
