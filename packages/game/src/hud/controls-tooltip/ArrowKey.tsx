import { cx } from '@gredice/ui/utils';
import type { CSSProperties } from 'react';
import { gameToneClassName } from '../../shared-ui/game-pieces/GamePieces';
import styles from './ControlsTooltip.module.css';
import type { PanKey } from './types';

export type ArrowKeyProps = {
    keyName: PanKey;
    /**
     * The key held down. Left out, the key follows the pan demonstration
     * around it, if any.
     */
    activeKey?: PanKey;
};

const pointsByKey: Record<PanKey, string> = {
    ArrowUp: '4,1 7,6 1,6',
    ArrowDown: '4,7 7,2 1,2',
    ArrowLeft: '1,4 6,1 6,7',
    ArrowRight: '7,4 2,1 2,7',
};

type KeyStyle = CSSProperties & { '--key-on': number };

/**
 * An arrow keycap; the active one turns grass and sinks into its rim. It
 * is a cream cap with a pressed grass one over it, and `--key-on` (0 or 1)
 * says which one shows, so the stylesheet can press it.
 */
export function ArrowKey({ keyName, activeKey }: ArrowKeyProps) {
    const style: KeyStyle | undefined =
        activeKey === undefined
            ? undefined
            : { '--key-on': keyName === activeKey ? 1 : 0 };
    const arrow = (
        <svg
            viewBox="0 0 8 8"
            className="size-2 fill-current"
            aria-hidden="true"
        >
            <polygon points={pointsByKey[keyName]} />
        </svg>
    );

    return (
        <div
            className={cx(styles.keySwitch, 'size-[18px]')}
            data-key={keyName}
            style={style}
        >
            <div
                className={cx(gameToneClassName, styles.key, styles.keyUp)}
                data-tone="cream"
            >
                {arrow}
            </div>
            <div
                className={cx(gameToneClassName, styles.key, styles.keyDown)}
                data-pressed="true"
                data-tone="grass"
            >
                {arrow}
            </div>
        </div>
    );
}
