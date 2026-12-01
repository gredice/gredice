import { PublicEnvironmentStars } from '@gredice/ui/public-environment-stars';
import { useId } from 'react';
import styles from './WinterAdventCalendar.module.css';
import type { getWinterAdventLighting } from './winterAdventLighting';

const phases = {
    day: 'Dan u vrtu',
    dawn: 'Svitanje u vrtu',
    dusk: 'Sumrak u vrtu',
    night: 'Noć u vrtu',
};

export function WinterAdventScene({
    lighting,
    message,
}: {
    lighting: ReturnType<typeof getWinterAdventLighting>;
    message: string;
}) {
    const moonMaskId = useId();
    const daytime = lighting.daylight >= 0.5;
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
                <div className={styles.skyOrb}>
                    <svg
                        aria-hidden="true"
                        className={styles.sun}
                        focusable="false"
                        viewBox="0 0 48 48"
                    >
                        <circle cx="24" cy="24" r="20" fill="#fff0a9" />
                    </svg>
                    <svg
                        aria-hidden="true"
                        className={styles.moon}
                        focusable="false"
                        viewBox="0 0 48 48"
                    >
                        <defs>
                            <mask
                                id={moonMaskId}
                                maskUnits="userSpaceOnUse"
                                x="0"
                                y="0"
                                width="48"
                                height="48"
                            >
                                <rect width="48" height="48" fill="white" />
                                <circle cx="32" cy="15" r="19" fill="black" />
                            </mask>
                        </defs>
                        <circle
                            cx="24"
                            cy="24"
                            r="20"
                            fill="#f3efd0"
                            mask={`url(#${moonMaskId})`}
                        />
                    </svg>
                </div>
                <span className={styles.sceneHill} />
                <span className={styles.lanternGlow} />
                <span className={styles.scenePine} />
                <span className={styles.pineLights} />
                <span className={styles.sceneGift} />
                <span className={styles.sceneLantern} />
            </div>
            <div className={styles.sceneCopy}>
                <span className={styles.sceneTime}>
                    <span aria-hidden="true">{daytime ? '☀︎ ' : '☾ '}</span>
                    {phases[lighting.phase]}
                </span>
                <h2 className={styles.sceneHeadline}>
                    {daytime ? (
                        <>
                            Malo snijega.
                            <br />
                            Puno radosti.
                        </>
                    ) : (
                        <>
                            Mala svjetla.
                            <br />
                            Velika radost.
                        </>
                    )}
                </h2>
                <p className={styles.sceneMessage}>{message}</p>
            </div>
        </div>
    );
}
