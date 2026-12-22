'use client';

import { cx } from '@gredice/ui/utils';
import { type ReactNode, useLayoutEffect, useRef, useState } from 'react';
import { gamePopEachClassName } from './gameMotionClassNames';

/**
 * A slot for a piece that may join a row once its data loads. Pieces
 * already present arrive with the row. Later arrivals pop in.
 */
export function GameArrivalSlot({
    children,
    className,
}: {
    children: ReactNode;
    className?: string;
}) {
    const ref = useRef<HTMLDivElement>(null);
    const [popArrivals, setPopArrivals] = useState(false);

    // Before the first paint: an empty slot pops what joins it later. The
    // class is never added under a piece that is already showing, which
    // would replay its entrance.
    useLayoutEffect(() => {
        if (ref.current?.childElementCount === 0) setPopArrivals(true);
    }, []);

    return (
        <div
            className={cx(
                'flex shrink-0 empty:hidden',
                popArrivals && gamePopEachClassName,
                className,
            )}
            data-game-arrival-slot
            ref={ref}
        >
            {children}
        </div>
    );
}
