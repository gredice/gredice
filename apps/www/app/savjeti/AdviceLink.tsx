import { ArrowRight } from '@gredice/ui/icons';
import { Link } from '@gredice/ui/Link';
import type { ReactNode } from 'react';
import { KnownPages } from '../../src/KnownPages';

export function AdviceLink({
    href,
    title,
    description,
    children,
}: {
    href: string;
    title: string;
    description?: string;
    children: ReactNode;
}) {
    const className =
        'group flex min-w-0 items-center gap-4 px-4 py-4 hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:px-6 sm:py-5';
    const content = (
        <>
            {children}
            <span className="min-w-0 flex-1">
                <span className="text-lg font-semibold text-pretty underline-offset-4 group-hover:underline">
                    {title}
                </span>
                {description && (
                    <span className="mt-1 block text-secondary-foreground">
                        {description}
                    </span>
                )}
            </span>
            <ArrowRight aria-hidden className="size-4 shrink-0" />
        </>
    );

    // News runs in its own app. Keep local navigation client-side without
    // prefetching every catalogue and article destination on the overview.
    return href.startsWith(`${KnownPages.News}/`) ? (
        <a href={href} className={className}>
            {content}
        </a>
    ) : (
        <Link href={href} prefetch={false} className={className}>
            {content}
        </Link>
    );
}
