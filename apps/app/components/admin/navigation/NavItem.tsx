'use client';

import type { Route } from 'next';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { MouseEvent, ReactNode } from 'react';
import { openSettingsSection } from '../../../app/admin/settings/useSettingsSection';
import { AdminLinkPending } from './AdminLinkPending';
import { isSelectedPath } from './adminNavigationPath';
import { adminPages } from './adminPages';

export const navBadgeClassName =
    'inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-primary px-1.5 text-primary-foreground text-xs font-medium';

export function NavItem({
    href,
    label,
    icon,
    selected: selectedOverride,
    onClick,
    isDragging = false,
    badge,
    compact = false,
}: {
    href: Route;
    label: string;
    icon: ReactNode;
    selected?: boolean;
    onClick?: (event: MouseEvent<HTMLAnchorElement>) => void;
    isDragging?: boolean;
    badge?: number;
    compact?: boolean;
}) {
    const pathname = usePathname();
    const selected = selectedOverride ?? isSelectedPath(pathname, href);
    const localSection =
        pathname === adminPages.Settings.href &&
        href.startsWith(`${pathname}#`);

    const handleClick = (e: MouseEvent<HTMLAnchorElement>) => {
        if (isDragging) {
            e.preventDefault();
            e.stopPropagation();
            return;
        }
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0)
            return;
        if (localSection) {
            e.preventDefault();
            openSettingsSection(e.currentTarget.hash);
        }
        onClick?.(e);
    };

    const itemClassName = [
        'group/nav-item relative flex items-center gap-2 rounded-md text-sm outline-hidden transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
        compact ? 'size-9 justify-center' : 'h-8 w-full pr-2 pl-1',
        selected
            ? 'bg-muted text-foreground shadow-xs ring-1 ring-border/40'
            : 'text-foreground hover:bg-muted/70',
    ].join(' ');
    const iconClassName = 'flex size-6 shrink-0 items-center justify-center';

    const reviewBadge =
        !compact && href === adminPages.CmsPages.href && !!badge;
    const item = (
        <Link
            href={href}
            prefetch={false}
            onClick={handleClick}
            title={label}
            aria-label={compact ? label : undefined}
            aria-current={
                selected ? (localSection ? 'location' : 'page') : undefined
            }
            className={reviewBadge ? `${itemClassName} pr-12` : itemClassName}
        >
            <span className={iconClassName}>{icon}</span>
            {!compact && (
                <span className="min-w-0 flex-1 truncate">{label}</span>
            )}
            {!reviewBadge && !compact && badge != null && badge > 0 ? (
                <span className={navBadgeClassName}>{badge}</span>
            ) : null}
            {compact && badge != null && badge > 0 ? (
                <span className="absolute top-1.5 right-1.5 size-2 rounded-full bg-primary ring-2 ring-background" />
            ) : null}
            <AdminLinkPending />
        </Link>
    );
    if (!reviewBadge) return item;
    return (
        <div className="relative">
            {item}
            <Link
                href={`${adminPages.CmsPages.href}?state=in-review`}
                prefetch={false}
                onClick={handleClick}
                aria-label={`Za pregled (${badge})`}
                className="absolute inset-y-0 right-0 flex items-center rounded-md px-2 focus-visible:ring-2 focus-visible:ring-ring"
            >
                <span className={navBadgeClassName}>{badge}</span>
                <AdminLinkPending />
            </Link>
        </div>
    );
}
