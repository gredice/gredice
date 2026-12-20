'use client';

import { cx } from '@gredice/ui/utils';
import { isValidElement, type ReactNode } from 'react';
import { useGameMotionReplay } from '../game-motion/useGameMotionReplay';
import styles from './GamePieces.module.css';

/**
 * What a badge shows, as something to compare between renders: the number
 * it starts with ("99+" counts as 99), or its text. A count wrapped in one
 * element, as badges with a test hook are, is read through the element.
 */
function readBadgeValue(node: ReactNode): string | number | undefined {
    if (typeof node === 'number') {
        return node;
    }
    if (typeof node === 'string') {
        const count = Number.parseInt(node, 10);
        return Number.isNaN(count) ? node : count;
    }
    if (isValidElement<{ children?: ReactNode }>(node)) {
        return readBadgeValue(node.props.children);
    }
    return undefined;
}

/**
 * A red count badge pinned to the top right of its (relative) parent.
 * Without children it is a plain dot. Decorative: put the count in the
 * name of the control it sits on.
 *
 * It pops onto its button when it first shows and swells once when its
 * count goes up (or its text changes), so a new item or message is seen
 * without a loop that never stops.
 */
export function GameBadge({
    children,
    className,
}: {
    children?: ReactNode;
    className?: string;
}) {
    const dot = children === undefined || children === null;
    const value = readBadgeValue(children);
    const bump = useGameMotionReplay<HTMLSpanElement>(value, 'bump', {
        when: typeof value === 'number' ? 'increase' : 'change',
    });
    return (
        <span
            aria-hidden
            className={cx(
                styles.badge,
                bump.className ?? styles.badgePop,
                className,
            )}
            data-dot={dot ? 'true' : undefined}
            data-game-badge=""
            ref={bump.ref}
        >
            {children}
        </span>
    );
}
