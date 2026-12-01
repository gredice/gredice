import { GameTimerIcon } from '@gredice/ui/GameIcons';
import { PublicEnvironmentStars } from '@gredice/ui/public-environment-stars';
import { sunflowerSantaMascotArtwork } from '@gredice/ui/SunflowerVisuals';
import Image from 'next/image';
import styles from './WinterAdventCalendar.module.css';
import type { getWinterAdventLighting } from './winterAdventLighting';

/**
 * The winter scene above the doors: the advent tree and a few gifts on a
 * snowy hill under the sky of the game clock, with Suncokret telling the
 * player where the calendar stands.
 */
export function WinterAdventScene({
    lighting,
    message,
    nextOpening,
}: {
    lighting: ReturnType<typeof getWinterAdventLighting>;
    message: string;
    /** When the next door opens, shown once today's door is open. */
    nextOpening?: string | null;
}) {
    return (
        <div className={styles.scene}>
            <PublicEnvironmentStars
                className={styles.stars}
                opacity={lighting.night * 0.82}
                twinkleClassName={
                    lighting.night > 0 ? styles.twinkle : undefined
                }
            />
            <div className={styles.sceneArt} aria-hidden="true">
                <span className={styles.snowfall} />
                <span className={styles.hillBack} />
                <span className={styles.hill} />
                <span className={styles.treeGroup}>
                    <span className={styles.treeGlow} />
                    <span className={styles.treeLight} />
                    <span className={styles.treeShade} />
                    <span className={styles.tree} />
                    <span className={styles.treeLights} />
                </span>
                <span
                    className={styles.sceneGift}
                    data-advent-gift="red-white"
                    data-scene-gift="1"
                />
                <span
                    className={styles.sceneGift}
                    data-advent-gift="blue-white"
                    data-scene-gift="2"
                />
                <span
                    className={styles.sceneGift}
                    data-advent-gift="gold-red"
                    data-scene-gift="3"
                />
                <Image
                    alt=""
                    className={styles.mascot}
                    draggable={false}
                    height={112}
                    loading="eager"
                    src={sunflowerSantaMascotArtwork}
                    width={112}
                />
            </div>
            <div className={styles.bubble}>
                <span aria-hidden="true" className={styles.bubbleTail} />
                <span aria-hidden="true" className={styles.bubbleName}>
                    Suncokret
                </span>
                <p className={styles.bubbleMessage}>{message}</p>
                {nextOpening && (
                    <p className={styles.bubbleNext}>
                        <GameTimerIcon aria-hidden="true" />
                        <span>Sljedeće otvaranje: {nextOpening}.</span>
                    </p>
                )}
            </div>
        </div>
    );
}
