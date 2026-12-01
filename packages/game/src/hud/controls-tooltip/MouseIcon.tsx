import { cx } from '@gredice/ui/utils';
import { gameToneClassName } from '../../shared-ui/game-pieces/GamePieces';
import styles from './ControlsTooltip.module.css';

export type MouseIconProps = {
    wheelOffset?: number;
    /** The input in use: the wheel or the left button turns grass. */
    active?: 'wheel' | 'left';
};

/** A candy mouse: a cream body on a thick rim, with a grass accent. */
export function MouseIcon({ wheelOffset = 0, active }: MouseIconProps) {
    return (
        <svg
            viewBox="0 0 20 28"
            className={cx(gameToneClassName, 'h-7 w-5 shrink-0')}
            data-tone="cream"
            strokeWidth="2"
            aria-hidden="true"
        >
            <rect
                x="1"
                y="3"
                width="18"
                height="24"
                rx="9"
                className={styles.mouseRim}
            />
            <rect
                x="1"
                y="1"
                width="18"
                height="24"
                rx="9"
                className={styles.mouseBody}
            />
            {active === 'left' ? (
                <path
                    d="M10 1 A9 9 0 0 0 1 10 V12 H10 Z"
                    className={styles.mouseButton}
                />
            ) : null}
            <ellipse
                cx="14"
                cy="17"
                rx="1.5"
                ry="3.5"
                className={styles.mouseGloss}
            />
            <rect
                x="2"
                y="2"
                width="16"
                height="22"
                rx="8"
                className={styles.mouseOutline}
            />
            <line
                x1="10"
                y1="2"
                x2="10"
                y2="12"
                className={styles.mouseOutline}
            />
            <rect
                x="7.5"
                y={5.5 + wheelOffset}
                width="5"
                height="6"
                rx="2.5"
                strokeWidth="1.25"
                className={styles.mouseWheel}
                data-active={active === 'wheel' ? 'true' : undefined}
            />
        </svg>
    );
}
