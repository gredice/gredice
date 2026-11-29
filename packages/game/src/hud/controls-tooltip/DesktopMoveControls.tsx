import { cx } from '@gredice/ui/utils';
import { gameCardRuleClassName } from '../../shared-ui/game-pieces/GamePieces';
import { ArrowKey } from './ArrowKey';
import { MouseIcon } from './MouseIcon';
import type { PanKey } from './types';

export type DesktopMoveControlsProps = { activeKey: PanKey };

export function DesktopMoveControls({ activeKey }: DesktopMoveControlsProps) {
    return (
        <div className="flex items-center gap-1.5">
            <MouseIcon />
            <div className={cx(gameCardRuleClassName, 'h-6 w-0.5')} />
            <div className="grid grid-cols-3 gap-x-[3px] gap-y-1">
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
