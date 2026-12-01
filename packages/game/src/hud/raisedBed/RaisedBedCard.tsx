import { cx } from '@gredice/ui/utils';
import type { HTMLAttributes } from 'react';

/**
 * A cream game card of the raised bed close-up, with a chunky rim that is
 * thicker along the bottom. Utilities rather than `gameCardClassName`, so a
 * caller can still round it into a pill.
 */
export function RaisedBedCard({
    className,
    ...rest
}: HTMLAttributes<HTMLDivElement>) {
    return (
        <div
            className={cx(
                'rounded-[1.375rem] border-[3px] border-b-[6px] border-tertiary bg-background text-primary shadow-[0_10px_24px_rgb(42_27_15_/_0.16)] dark:text-lime-50',
                className,
            )}
            {...rest}
        />
    );
}
