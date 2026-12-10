import { cx } from '@gredice/ui/utils';
import {
    GameMedallionButton,
    type GameMedallionButtonProps,
} from '../../shared-ui/game-pieces/GamePieces';

/**
 * A cream medallion button of the bottom-left HUD row (rotate, sound,
 * photo, help): 44 px, 48 px on wide screens. It stands on the scene, so
 * it takes pointer events itself; works as a Popper or modal trigger.
 * `data-hud-control` lets the folding row on phones find and stagger it.
 */
export function HudControlButton({
    className,
    medallionClassName,
    ...props
}: GameMedallionButtonProps) {
    return (
        <GameMedallionButton
            className={cx('pointer-events-auto', className)}
            data-hud-control=""
            medallionClassName={cx('xl:size-12', medallionClassName)}
            size="md"
            {...props}
        />
    );
}
