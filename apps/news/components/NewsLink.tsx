import type { Route } from 'next';
import Link from 'next/link';
import type { ComponentPropsWithoutRef } from 'react';

type NewsLinkProps<T extends string> = Omit<
    ComponentPropsWithoutRef<'a'>,
    'href'
> &
    Pick<ComponentPropsWithoutRef<typeof Link>, 'onNavigate'> & {
        href: Route<T>;
    };

export function NewsLink<T extends string>({
    href,
    ...props
}: NewsLinkProps<T>) {
    // Prefetch the shared overview without fetching every visible card or filter.
    return (
        <Link {...props} href={href} prefetch={href === '/' ? null : false} />
    );
}
