import { cx } from '@gredice/ui/utils';
import { gameToneClassName } from '../../shared-ui/game-pieces/GamePieces';
import styles from './ControlsTooltip.module.css';
import type { PanKey } from './types';

export type ArrowKeyProps = { keyName: PanKey; activeKey: PanKey };

const pointsByKey: Record<PanKey, string> = {
    ArrowUp: '4,1 7,6 1,6',
    ArrowDown: '4,7 7,2 1,2',
    ArrowLeft: '1,4 6,1 6,7',
    ArrowRight: '7,4 2,1 2,7',
};

/** An arrow keycap; the active one turns grass and sinks into its rim. */
export function ArrowKey({ keyName, activeKey }: ArrowKeyProps) {
    const isActive = keyName === activeKey;

    return (
        <div
            className={cx(gameToneClassName, styles.key, 'size-[18px]')}
            data-pressed={isActive ? 'true' : undefined}
            data-tone={isActive ? 'grass' : 'cream'}
        >
            <svg
                viewBox="0 0 8 8"
                className="size-2 fill-current"
                aria-hidden="true"
            >
                <polygon points={pointsByKey[keyName]} />
            </svg>
        </div>
    );
}
