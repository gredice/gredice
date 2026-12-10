import { Typography } from '@gredice/ui/Typography';
import { cx } from '@gredice/ui/utils';
import type { ReactNode } from 'react';

/** One delivery zone, marked with the colour it has on the zone map. */
export function DeliveryZoneCard({
    id,
    swatchClassName,
    title,
    children,
}: {
    /** Anchor for links to this zone. */
    id?: string;
    /** Shape and colours of the zone's swatch in the map legend. */
    swatchClassName: string;
    title: string;
    children: ReactNode;
}) {
    return (
        <article
            id={id}
            className="flex min-w-0 flex-col gap-3 rounded-2xl border border-tertiary border-b-4 bg-card p-5 sm:p-6"
        >
            <div className="flex items-center gap-3">
                <span
                    aria-hidden
                    className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-muted dark:bg-accent"
                >
                    <span className={cx('size-5 border-2', swatchClassName)} />
                </span>
                <Typography level="h5" component="h3">
                    {title}
                </Typography>
            </div>
            <Typography level="body1" secondary className="text-pretty">
                {children}
            </Typography>
        </article>
    );
}
