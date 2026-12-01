'use client';

import { cx } from '@gredice/ui/utils';
import { animated, useSpring } from '@react-spring/web';
import { type HTMLAttributes, useMemo } from 'react';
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
    animateHeight?: boolean;
    glow?: boolean;
};

export function HudCard({
    open,
    position,
    className,
    style,
    animateHeight,
    glow,
    ...rest
}: HudCardProps) {
    const atBottom = useMemo(() => {
        return (
            position === 'bottom' || (className?.includes('bottom-') ?? false)
        );
    }, [position, className]);
    const opacity = useMemo(() => (open ? 1 : 0), [open]);
    const transform = useMemo(() => {
        if (open) return 'translateY(0)';
        if (atBottom) return 'translateY(100%)';
        return 'translateY(-100%)';
    }, [open, atBottom]);
    const config = useMemo(() => ({ duration: 150 }), []);

    const transitions = useSpring({
        opacity,
        transform,
        config,
    });

    return (
        <animated.div
            className={cx(
                'absolute md:p-1 transition-all',
                gameCardClassName,
                animateHeight && open && 'h-auto',
                animateHeight && !open && 'h-0',
                glow && styles.glow,
                className,
            )}
            style={{
                ...transitions,
                ...style,
            }}
            {...rest}
        />
    );
}
