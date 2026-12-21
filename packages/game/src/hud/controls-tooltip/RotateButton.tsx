import { Redo, Undo } from '@gredice/ui/icons';
import { cx } from '@gredice/ui/utils';
import type { CSSProperties } from 'react';
import { gameToneClassName } from '../../shared-ui/game-pieces/GamePieces';
import styles from './ControlsTooltip.module.css';
import type { RotateDirection } from './types';

export type RotateButtonProps = {
    direction: RotateDirection;
    /**
     * The key held down. Left out, the key follows the rotate
     * demonstration around it, if any.
     */
    activeDirection?: RotateDirection;
    keyLabel?: string;
};

type KeyStyle = CSSProperties & { '--key-on': number };

/**
 * A rotate keycap with its key letter under it; the active one turns grass
 * and sinks into its rim (see `ArrowKey`).
 */
export function RotateButton({
    direction,
    activeDirection,
    keyLabel,
}: RotateButtonProps) {
    const Icon = direction === 'cw' ? Redo : Undo;
    const style: KeyStyle | undefined =
        activeDirection === undefined
            ? undefined
            : { '--key-on': direction === activeDirection ? 1 : 0 };
    const icon = (
        <Icon className="size-3.5" strokeWidth={2.75} aria-hidden="true" />
    );

    return (
        <div
            className="flex flex-col items-center gap-1"
            data-rotate={direction}
            style={style}
        >
            <div className={cx(styles.keySwitch, 'size-7')}>
                <div
                    className={cx(gameToneClassName, styles.key, styles.keyUp)}
                    data-tone="cream"
                >
                    {icon}
                </div>
                <div
                    className={cx(
                        gameToneClassName,
                        styles.key,
                        styles.keyDown,
                    )}
                    data-pressed="true"
                    data-tone="grass"
                >
                    {icon}
                </div>
            </div>
            {keyLabel && <span className={styles.keyLegend}>{keyLabel}</span>}
        </div>
    );
}
