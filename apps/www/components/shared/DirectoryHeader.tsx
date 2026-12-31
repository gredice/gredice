import { Typography } from '@gredice/ui/Typography';
import type { ReactNode } from 'react';

/** A compact catalogue heading. The search or action slot moves below the
 * introduction in narrow columns, leaving the full width for the controls. */
export function DirectoryHeader({
    visual,
    highlight,
    tagline,
    header,
    subHeader,
    children,
}: {
    visual: ReactNode;
    highlight?: ReactNode;
    tagline?: string;
    header: ReactNode;
    subHeader?: ReactNode;
    children?: ReactNode;
}) {
    return (
        <div className="@container/directory">
            <div className="flex flex-col gap-5 py-2 @5xl/directory:flex-row @5xl/directory:items-center @5xl/directory:justify-between @5xl/directory:gap-10">
                <div className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-3 @xl/directory:gap-x-6">
                    <div className="size-18 @xl/directory:row-span-2 @xl/directory:size-28 @5xl/directory:size-36">
                        {visual}
                    </div>
                    <div className="flex min-w-0 flex-col items-start gap-1.5 wrap-anywhere">
                        {highlight}
                        {tagline && (
                            <Typography
                                level="body2"
                                className="font-semibold tracking-wider text-brand uppercase"
                            >
                                {tagline}
                            </Typography>
                        )}
                        <Typography
                            level="h1"
                            className="text-2xl leading-tight @md/directory:text-3xl @2xl/directory:text-4xl @5xl/directory:text-5xl"
                        >
                            {header}
                        </Typography>
                    </div>
                    {subHeader && (
                        <Typography
                            component="div"
                            level="body1"
                            secondary
                            className="public-page-description col-span-2 max-w-2xl text-pretty wrap-anywhere @xl/directory:col-span-1 @2xl/directory:text-lg"
                        >
                            {subHeader}
                        </Typography>
                    )}
                </div>
                {children && (
                    <div className="min-w-0 @5xl/directory:w-80 @5xl/directory:shrink-0">
                        {children}
                    </div>
                )}
            </div>
        </div>
    );
}
