'use client';

import { cx } from '@gredice/ui/utils';
import type { HTMLAttributes, ReactNode } from 'react';
import styles from './GameMotion.module.css';
import { useGamePresence } from './useGamePresence';

const presenceMotions = {
    fade: { enter: styles.fadeIn, exit: styles.fadeOut },
    pop: { enter: styles.pop, exit: styles.popOut },
    popCard: { enter: styles.popCard, exit: styles.popCardOut },
    rise: { enter: styles.rise, exit: styles.riseOut },
    riseIn: { enter: styles.riseIn, exit: styles.riseOut },
};

export type GamePresenceMotion = keyof typeof presenceMotions;

/**
 * Something that comes and goes: it plays its entrance when `visible`
 * turns true and the matching exit before it unmounts. While it leaves it
 * is inert and hidden from assistive technology.
 *
 * `appear` (default true) also plays the entrance when it mounts visible;
 * turn it off for something that is simply there when the screen opens.
 */
export function GamePresence({
    appear = true,
    children,
    className,
    motion = 'pop',
    visible,
    ...rest
}: {
    appear?: boolean;
    children: ReactNode;
    motion?: GamePresenceMotion;
    visible: boolean;
} & Omit<HTMLAttributes<HTMLDivElement>, 'children'>) {
    const { entered, exiting, present } = useGamePresence(visible);
    if (!present) return null;

    const classNames = presenceMotions[motion];
    return (
        <div
            aria-hidden={exiting ? true : undefined}
            className={cx(
                exiting
                    ? classNames.exit
                    : (appear || entered) && classNames.enter,
                className,
            )}
            data-motion-state={exiting ? 'exiting' : 'present'}
            inert={exiting ? true : undefined}
            {...rest}
        >
            {children}
        </div>
    );
}
