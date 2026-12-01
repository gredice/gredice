import { Redo, Undo } from '@gredice/ui/icons';
import { cx } from '@gredice/ui/utils';
import { gameToneClassName } from '../../shared-ui/game-pieces/GamePieces';
import styles from './ControlsTooltip.module.css';
import type { RotateDirection } from './types';

export type RotateButtonProps = {
    direction: RotateDirection;
    activeDirection: RotateDirection;
    keyLabel?: string;
};

/**
 * A rotate keycap with its key letter under it; the active one turns grass
 * and sinks into its rim.
 */
export function RotateButton({
    direction,
    activeDirection,
    keyLabel,
}: RotateButtonProps) {
    const isClockwise = direction === 'cw';
    const isActive = direction === activeDirection;
    const Icon = isClockwise ? Redo : Undo;
    const pressed = isActive ? 'true' : undefined;

    return (
        <div className="flex flex-col items-center gap-1">
            <div
                className={cx(gameToneClassName, styles.key, 'size-7')}
                data-pressed={pressed}
                data-tone={isActive ? 'grass' : 'cream'}
            >
                <Icon
                    className="size-3.5"
                    strokeWidth={2.75}
                    aria-hidden="true"
                />
            </div>
            {keyLabel && (
                <span className={styles.keyLegend} data-pressed={pressed}>
                    {keyLabel}
                </span>
            )}
        </div>
    );
}
