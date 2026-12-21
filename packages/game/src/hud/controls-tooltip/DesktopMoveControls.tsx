import { cx } from '@gredice/ui/utils';
import { gameCardRuleClassName } from '../../shared-ui/game-pieces/GamePieces';
import { ArrowKey } from './ArrowKey';
import styles from './ControlsTooltip.module.css';
import { MouseIcon } from './MouseIcon';
import type { ControlsDemo, PanKey } from './types';

export type DesktopMoveControlsProps = {
    activeKey?: PanKey;
    /** Presses the arrow keys with the help card's pan demonstration. */
    demo?: Extract<ControlsDemo, 'pan'>;
};

export function DesktopMoveControls({
    activeKey,
    demo,
}: DesktopMoveControlsProps) {
    return (
        <div className="flex items-center gap-1.5">
            <MouseIcon />
            <div className={cx(gameCardRuleClassName, 'h-6 w-0.5')} />
            <div
                className={cx(
                    styles.arrowKeys,
                    'grid grid-cols-3 gap-x-[3px] gap-y-1',
                )}
                data-demo={demo}
            >
                <div />
                <ArrowKey keyName="ArrowUp" activeKey={activeKey} />
                <div />
                <ArrowKey keyName="ArrowLeft" activeKey={activeKey} />
                <ArrowKey keyName="ArrowDown" activeKey={activeKey} />
                <ArrowKey keyName="ArrowRight" activeKey={activeKey} />
            </div>
        </div>
    );
}
