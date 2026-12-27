import type { Route } from 'next';
import Link from 'next/link';
import type { ComponentPropsWithoutRef } from 'react';

type NewsLinkProps = Omit<ComponentPropsWithoutRef<'a'>, 'href'> &
    Pick<ComponentPropsWithoutRef<typeof Link>, 'onNavigate'> & {
        href: Route;
    };

export function NewsLink({ href, ...props }: NewsLinkProps) {
    // Prefetch the shared overview without fetching every visible card or filter.
    return (
        <Link {...props} href={href} prefetch={href === '/' ? null : false} />
    );
}
