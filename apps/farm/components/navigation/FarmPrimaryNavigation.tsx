import {
    Bell,
    CalendarDays,
    LayoutGrid,
    ListTodo,
    Sprout,
} from '@gredice/ui/icons';
import { cx } from '@gredice/ui/utils';
import Image from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { FarmToolLinks } from './FarmToolLinks';
import {
    farmPrimaryNavigationItems,
    isFarmPrimaryNavigationItemActive,
} from './farmNavigation';

const icons = {
    greenhouse: Sprout,
    notifications: Bell,
    raised_beds: LayoutGrid,
    schedule: CalendarDays,
    today: ListTodo,
};

const desktopOrder = [
    'today',
    'schedule',
    'raised_beds',
    'greenhouse',
    'notifications',
];
const desktopItems = farmPrimaryNavigationItems.toSorted(
    (a, b) =>
        desktopOrder.indexOf(a.destination) -
        desktopOrder.indexOf(b.destination),
);

export function FarmPrimaryNavigation({
    hasUnreadNotifications,
    pathname,
    profile,
}: {
    hasUnreadNotifications: boolean;
    pathname: string;
    profile?: ReactNode;
}) {
    function renderLinks(sidebar: boolean) {
        const items = sidebar ? desktopItems : farmPrimaryNavigationItems;
        return (
            <nav
                aria-label="Glavna navigacija farme"
                data-farm-navigation={sidebar ? 'desktop' : 'mobile'}
                className={
                    sidebar
                        ? undefined
                        : 'fixed inset-x-0 bottom-0 z-40 border-t bg-card/95 backdrop-blur min-[960px]:hidden [padding-bottom:var(--farm-safe-area-bottom)] [padding-left:var(--farm-safe-area-left)] [padding-right:var(--farm-safe-area-right)]'
                }
            >
                <ul
                    className={
                        sidebar
                            ? 'space-y-1'
                            : 'grid min-h-[var(--farm-mobile-navigation-height)] grid-cols-[1fr_1fr_1.1fr_1fr_1fr]'
                    }
                >
                    {items.map(({ destination, href, label }) => {
                        const Icon = icons[destination];
                        const active = isFarmPrimaryNavigationItemActive(
                            pathname,
                            destination,
                        );
                        const primary = destination === 'schedule';
                        const unread =
                            destination === 'notifications' &&
                            hasUnreadNotifications;
                        return (
                            <li
                                key={destination}
                                className={cx(
                                    'flex min-w-0',
                                    !sidebar && primary && 'py-1',
                                )}
                            >
                                <Link
                                    href={href}
                                    aria-current={active ? 'page' : undefined}
                                    aria-label={
                                        unread
                                            ? `${label}, ima nepročitanih`
                                            : undefined
                                    }
                                    data-farm-analytics="navigation"
                                    data-farm-navigation-destination={
                                        destination
                                    }
                                    data-farm-navigation-source={
                                        sidebar
                                            ? 'desktop_sidebar'
                                            : 'mobile_bottom'
                                    }
                                    className={cx(
                                        'relative flex min-h-11 min-w-0 flex-1 items-center font-medium outline-hidden transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                                        sidebar
                                            ? 'gap-3 rounded-xl px-3 text-[0.875rem] font-semibold'
                                            : 'flex-col justify-center gap-1 text-[0.6875rem] leading-none tracking-tight max-[359px]:text-[0.59rem]',
                                        primary
                                            ? 'rounded-2xl bg-[#28563c] font-bold text-white shadow-sm hover:bg-[#20482f] aria-[current=page]:bg-[#173e2b]'
                                            : active
                                              ? 'font-bold text-primary'
                                              : 'text-muted-foreground hover:bg-muted/70',
                                        sidebar &&
                                            active &&
                                            !primary &&
                                            'bg-primary/10',
                                    )}
                                >
                                    {active && (
                                        <span
                                            aria-hidden
                                            className={cx(
                                                'absolute rounded-full',
                                                sidebar
                                                    ? 'left-0 h-5 w-0.5'
                                                    : 'top-0 h-0.5 w-8',
                                                primary
                                                    ? 'bg-lime-200'
                                                    : 'bg-primary',
                                            )}
                                        />
                                    )}
                                    <Icon
                                        aria-hidden
                                        className={cx(
                                            'shrink-0',
                                            sidebar
                                                ? 'size-[1.125rem]'
                                                : primary
                                                  ? 'size-[1.375rem]'
                                                  : 'size-5',
                                        )}
                                    />
                                    <span>{label}</span>
                                    {unread && (
                                        <span
                                            aria-hidden
                                            data-unread
                                            className={cx(
                                                'size-1.5 rounded-full bg-orange-700',
                                                sidebar
                                                    ? 'ml-auto'
                                                    : 'absolute left-[calc(50%+0.5rem)] top-3',
                                            )}
                                        />
                                    )}
                                </Link>
                            </li>
                        );
                    })}
                </ul>
            </nav>
        );
    }
    return (
        <>
            {renderLinks(false)}
            <aside className="fixed inset-y-0 left-0 z-40 hidden w-[var(--farm-sidebar-width)] flex-col gap-5 overflow-y-auto border-r bg-card px-3.5 py-5 min-[960px]:flex">
                <div className="flex items-center px-1 text-[1.125rem] font-bold tracking-tight">
                    <Image
                        unoptimized
                        src="/web-app-manifest-192x192.png"
                        width={35}
                        height={35}
                        alt=""
                        className="mr-2 rounded-lg"
                    />
                    Gredice{' '}
                    <span className="ml-1 font-normal text-muted-foreground">
                        Farma
                    </span>
                </div>
                {renderLinks(true)}
                <FarmToolLinks pathname={pathname} />
                {profile}
            </aside>
        </>
    );
}
