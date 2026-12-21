'use client';

import { cx } from '@gredice/ui/utils';
import { type ReactNode, useLayoutEffect, useRef, useState } from 'react';
import { gamePopEachClassName } from '../../shared-ui/game-motion';

/**
 * A place in the close-up HUD for a piece that may come later, once its
 * data has loaded: the greenhouse suggestion and the sensors in the action
 * bar, the bed's photo in the title. A piece that is there when the HUD
 * appears arrives with it; one that joins afterwards pops in. What holds
 * the slot moves over at once (the bar re-centres, the title makes room).
 */
export function RaisedBedArrivalSlot({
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
            data-raised-bed-arrival-slot
            ref={ref}
        >
            {children}
        </div>
    );
}
