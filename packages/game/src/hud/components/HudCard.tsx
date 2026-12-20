import { cx } from '@gredice/ui/utils';
import type { HTMLAttributes } from 'react';
import { gameCardClassName } from '../../shared-ui/game-pieces/GamePieces';
import styles from './HudCard.module.css';

type HudCardProps = HTMLAttributes<HTMLDivElement> & {
    open?: boolean;
    /** Where the card slides in from; every card is a cream game card. */
    position:
        | 'floating'
        | 'top'
        | 'bottom'
        | 'right'
        | 'left'
        | 'top-right'
        | 'top-left'
        | 'bottom-right'
        | 'bottom-left';
    glow?: boolean;
};

/**
 * A cream game card of the HUD. A closed card slides out to the edge it
 * lives on and fades; how a card first arrives is up to the HUD region it
 * stands in (`GameHud`).
 */
export function HudCard({
    open,
    position,
    className,
    glow,
    ...rest
}: HudCardProps) {
    const atBottom =
        position === 'bottom' || (className?.includes('bottom-') ?? false);

    return (
        <div
            className={cx(
                'absolute md:p-1',
                styles.card,
                gameCardClassName,
                glow && styles.glow,
                className,
            )}
            data-hud-card-from={atBottom ? 'bottom' : 'top'}
            data-hud-card-open={open ? 'true' : 'false'}
            inert={open ? undefined : true}
            {...rest}
        />
    );
}
