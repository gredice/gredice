import { Down } from '@gredice/ui/icons';
import type { ReactNode } from 'react';

export function BedDisclosure({
    title,
    count,
    children,
}: {
    title: string;
    count?: number;
    children: ReactNode;
}) {
    return (
        <details className="farm-panel group overflow-hidden">
            <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 px-3 text-sm font-semibold hover:bg-muted/60 focus-visible:outline-offset-[-2px] sm:px-4 dark:hover:bg-field">
                <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                    {title}
                </span>
                {count != null && (
                    <span className="rounded-md bg-muted px-2 py-1 text-xs dark:bg-field">
                        {count}
                    </span>
                )}
                <Down
                    className="size-4 shrink-0 text-muted-foreground group-open:rotate-180"
                    aria-hidden
                />
            </summary>
            {children}
        </details>
    );
}
