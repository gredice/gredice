import { PublicPagePaths } from '@gredice/ui/PublicChrome';
import type { Route } from 'next';
import Link from 'next/link';
import type { ComponentPropsWithoutRef } from 'react';

type NewsLinkProps = Omit<ComponentPropsWithoutRef<'a'>, 'href'> & {
    href: Route;
};

export function NewsLink({ href, ...props }: NewsLinkProps) {
    // The WWW rewrite serves HTML at the base path but returns 404 for its
    // Flight requests, including category filters. Anchors need the base path.
    if (href === '/' || href.startsWith('/?')) {
        return (
            <a {...props} href={`${PublicPagePaths.News}${href.slice(1)}`} />
        );
    }

    // Nested routes support client navigation, but not segment prefetches.
    return <Link {...props} href={href} prefetch={false} />;
}
