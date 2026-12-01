import { cx } from '@gredice/ui/utils';
import type { HTMLAttributes } from 'react';
import { type GameTone, gameToneClassName } from './GamePieces';
import styles from './GameSettings.module.css';

/**
 * The tray a group of settings stands on: a tinted panel with a chunky
 * rim, thicker along the bottom. With a `tone` the tray takes that role
 * colour, like the red one of the danger zone.
 */
export function GameSettingsCard({
    className,
    tone,
    ...rest
}: HTMLAttributes<HTMLDivElement> & {
    tone?: GameTone;
}) {
    return (
        <div
            className={cx(
                styles.tray,
                tone && gameToneClassName,
                tone && styles.trayToned,
                className,
            )}
            data-game-settings-card=""
            data-tone={tone}
            {...rest}
        />
    );
}
