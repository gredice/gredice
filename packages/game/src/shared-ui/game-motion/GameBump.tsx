'use client';

import { cx } from '@gredice/ui/utils';
import type { HTMLAttributes, ReactNode } from 'react';
import {
    type GameMotionDetail,
    type GameMotionReplayTrigger,
    useGameMotionReplay,
} from './useGameMotionReplay';

/**
 * A decorative wrapper that plays a detail when `trigger` changes: a count
 * that swells, artwork that hops when something lands in it.
 */
export function GameBump({
    children,
    className,
    detail = 'bump',
    trigger,
    when,
    ...rest
}: {
    children: ReactNode;
    detail?: GameMotionDetail;
    trigger: GameMotionReplayTrigger;
    when?: 'change' | 'increase';
} & Omit<HTMLAttributes<HTMLSpanElement>, 'children'>) {
    const replay = useGameMotionReplay<HTMLSpanElement>(trigger, detail, {
        when,
    });
    return (
        <span
            className={cx('inline-flex', replay.className, className)}
            ref={replay.ref}
            {...rest}
        >
            {children}
        </span>
    );
}
