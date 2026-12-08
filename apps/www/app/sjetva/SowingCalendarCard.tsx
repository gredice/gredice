import { Typography } from '@gredice/ui/Typography';
import type { ReactNode } from 'react';

/** Card that explains one of the two calendars on the sowing page. */
export function SowingCalendarCard({
    id,
    title,
    children,
}: {
    /** Anchor for links to this calendar. */
    id: string;
    title: string;
    children: ReactNode;
}) {
    return (
        <article
            id={id}
            className="flex min-w-0 flex-col gap-4 rounded-2xl border border-tertiary border-b-4 bg-card p-5"
        >
            <Typography
                level="h4"
                component="h3"
                className="text-xl lg:text-2xl"
            >
                {title}
            </Typography>
            {children}
        </article>
    );
}
