'use client';

import { safeUserDisplayName } from '@gredice/js/userDisplayName';
import { useCurrentUser } from '@gredice/ui/auth';
import { Down } from '@gredice/ui/icons';
import Link from 'next/link';
import { isFarmCurrentUser } from '../providers/AuthAppProvider';

export function FarmProfileLink({ sidebar = false }: { sidebar?: boolean }) {
    const { data } = useCurrentUser();
    const user = isFarmCurrentUser(data?.user) ? data.user : null;
    const name = safeUserDisplayName(
        user?.displayName ?? user?.userName,
        'Farmer',
    );
    const initials = name
        .split(/\s+/u)
        .slice(0, 2)
        .map((part) => part.charAt(0))
        .join('')
        .toLocaleUpperCase('hr');
    return (
        <Link
            href="/more"
            data-farm-analytics="navigation"
            data-farm-navigation-destination="more"
            data-farm-navigation-source={
                sidebar ? 'desktop_sidebar' : 'top_bar'
            }
            className={
                sidebar
                    ? 'mt-auto flex min-h-11 items-center gap-2 rounded-xl px-2 text-sm font-semibold hover:bg-muted'
                    : 'grid size-11 shrink-0 place-items-center rounded-full hover:bg-muted min-[960px]:hidden'
            }
        >
            <span className="sr-only">Više – </span>
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-secondary text-xs font-bold text-secondary-foreground">
                {initials}
            </span>
            <span className={sidebar ? 'min-w-0 flex-1 truncate' : 'sr-only'}>
                {name}
            </span>
            {sidebar && <Down aria-hidden className="size-3.5" />}
        </Link>
    );
}
