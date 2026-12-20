import { cx } from '@gredice/ui/utils';
import type { HTMLAttributes, ReactNode } from 'react';
import { gameRiseInClassName } from '../game-motion/gameMotionClassNames';
import { type GameTone, gameToneClassName } from './GamePieces';
import styles from './GameSettings.module.css';

/**
 * A short status line in a role colour: grass when something worked, ripe
 * when it failed, water or sunflower for information. Set `role="alert"`
 * for failures and `role="status"` for results the player is waiting on.
 * It rises into place when it appears; wrap it in `GamePresence` where it
 * should also leave smoothly.
 */
export function GameNotice({
    action,
    children,
    className,
    icon,
    tone = 'water',
    ...rest
}: HTMLAttributes<HTMLDivElement> & {
    /** A control on the right of the line, like a retry button. */
    action?: ReactNode;
    /** A small icon before the text; pass it with `aria-hidden`. */
    icon?: ReactNode;
    tone?: GameTone;
}) {
    return (
        <div
            className={cx(
                gameToneClassName,
                styles.notice,
                gameRiseInClassName,
                className,
            )}
            data-game-notice=""
            data-tone={tone}
            {...rest}
        >
            {icon}
            <div className={styles.noticeText}>{children}</div>
            {action}
        </div>
    );
}
