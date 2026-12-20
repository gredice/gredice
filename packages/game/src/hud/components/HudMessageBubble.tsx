'use client';

import { cx } from '@gredice/ui/utils';
import type { ReactNode } from 'react';
import { gamePopCardClassName } from '../../shared-ui/game-motion';
import styles from './HudMessageBubble.module.css';

export type HudMessageBubblePosition = 'left' | 'right' | 'top' | 'bottom';
export type HudMessageBubbleVariant = 'default' | 'green';

type HudMessageBubbleProps = {
    children: ReactNode;
    position?: HudMessageBubblePosition;
    variant?: HudMessageBubbleVariant;
    onClick?: () => void;
    className?: string;
};

/** Where the bubble sits next to its button; the tail needs the extra gap. */
const positionClasses: Record<HudMessageBubblePosition, string> = {
    right: 'left-full ml-3',
    left: 'right-full mr-3',
    top: 'bottom-full mb-3 left-1/2 -translate-x-1/2',
    bottom: 'top-full mt-3 left-1/2 -translate-x-1/2',
};

/**
 * A short cream speech bubble next to a HUD button, with a tail pointing
 * back at it. The whole bubble is a button. It pops out of its tail, like
 * every bubble in the game.
 */
export function HudMessageBubble({
    children,
    position = 'right',
    variant = 'default',
    onClick,
    className,
}: HudMessageBubbleProps) {
    return (
        <button
            type="button"
            onClick={onClick}
            className={cx(
                'absolute flex items-center whitespace-nowrap px-3 py-1.5 text-sm',
                gamePopCardClassName,
                styles.bubble,
                positionClasses[position],
                className,
            )}
            data-position={position}
            data-variant={variant}
        >
            <span aria-hidden="true" className={styles.tail} />
            {children}
        </button>
    );
}
