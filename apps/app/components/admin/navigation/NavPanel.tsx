'use client';

import { Input } from '@gredice/ui/Input';
import { Down, Search } from '@gredice/ui/icons';
import { UierReviewButton } from '@gredice/ui/UierReview';
import { cx } from '@gredice/ui/utils';
import { type KeyboardEvent, type ReactNode, useId, useRef } from 'react';
import { isSelectedPath } from './adminNavigationPath';
import {
    type AdminNavGroup,
    type AdminNavLink,
    type AdminNavModule,
    type AdminNavSearchSection,
    getAdminNavGroupBadge,
} from './adminNavModel';
import { adminPages } from './adminPages';
import { EntityTypeNavList } from './EntityTypeNavList';
import { KnowledgeNavPanel } from './KnowledgeNavPanel';
import { NavItem, navBadgeClassName } from './NavItem';

export type NavPanelLayout = 'sidebar' | 'drawer';

function NavPanelGroup({
    group,
    open,
    onToggle,
    children,
}: {
    group: AdminNavGroup;
    open: boolean;
    onToggle: () => void;
    children: ReactNode;
}) {
    const contentId = useId();
    const badge = getAdminNavGroupBadge(group);

    return (
        <section className="pt-2">
            <button
                type="button"
                aria-expanded={open}
                aria-controls={contentId}
                onClick={onToggle}
                className="flex h-7 w-full items-center gap-1.5 rounded-md pr-2 pl-1.5 text-left font-semibold text-muted-foreground text-xs outline-hidden transition-colors hover:bg-muted/70 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
                <span className="min-w-0 flex-1 truncate">{group.label}</span>
                {!open && badge > 0 ? (
                    <span className={navBadgeClassName}>{badge}</span>
                ) : null}
                <Down
                    aria-hidden
                    className={cx(
                        'size-3.5 shrink-0 transition-transform motion-reduce:transition-none',
                        !open && '-rotate-90',
                    )}
                />
            </button>
            <div id={contentId} hidden={!open} className="mt-1 space-y-1">
                {children}
            </div>
        </section>
    );
}

/** One module's pages, or search results from every module. */
export function NavPanel({
    id,
    idPrefix,
    layout,
    open,
    module,
    currentPath,
    query,
    searchSections,
    isGroupOpen,
    onToggleGroup,
    onQueryChange,
    onItemClick,
    onSearchItemClick,
}: {
    id: string;
    idPrefix: string;
    layout: NavPanelLayout;
    open: boolean;
    module: AdminNavModule;
    currentPath: string;
    query: string;
    searchSections: AdminNavSearchSection[] | null;
    isGroupOpen: (key: string) => boolean;
    onToggleGroup: (key: string) => void;
    onQueryChange: (query: string) => void;
    onItemClick?: () => void;
    onSearchItemClick: () => void;
}) {
    const titleId = useId();
    const listRef = useRef<HTMLDivElement>(null);
    const resultCount =
        searchSections?.reduce(
            (total, section) => total + section.links.length,
            0,
        ) ?? 0;

    function renderLink(link: AdminNavLink) {
        return (
            <NavItem
                key={link.href}
                href={link.href}
                label={link.label}
                icon={link.icon}
                badge={link.badge}
                selected={isSelectedPath(
                    currentPath,
                    link.href,
                    link.strictMatch,
                )}
                onClick={searchSections ? onSearchItemClick : onItemClick}
            />
        );
    }

    function handleSearchKeyDown(event: KeyboardEvent<HTMLInputElement>) {
        if (event.key === 'Escape' && query) {
            // Clear the search first; a second Escape can close the drawer.
            event.preventDefault();
            event.stopPropagation();
            onQueryChange('');
        } else if (event.key === 'Enter' && searchSections) {
            event.preventDefault();
            listRef.current
                ?.querySelector<HTMLAnchorElement>('a[href]')
                ?.click();
        }
    }

    return (
        <section
            id={id}
            aria-labelledby={titleId}
            inert={!open || undefined}
            className={cx(
                'flex min-h-0 flex-col gap-2 px-3',
                layout === 'sidebar'
                    ? 'w-64 flex-none py-4 transition-[opacity,visibility] duration-300 motion-reduce:transition-none'
                    : 'min-w-0 flex-1',
                !open && 'invisible opacity-0',
            )}
            data-gredice-admin-nav-panel
        >
            <div className="flex h-9 shrink-0 items-center gap-1">
                <h2
                    id={titleId}
                    className="min-w-0 flex-1 truncate pl-1.5 font-semibold text-base"
                >
                    {searchSections ? 'Rezultati pretrage' : module.label}
                </h2>
                <UierReviewButton />
            </div>
            <Input
                type="search"
                aria-label="Traži stranicu u svim modulima"
                placeholder="Traži u svim modulima…"
                autoComplete="off"
                value={query}
                onChange={(event) => onQueryChange(event.target.value)}
                onKeyDown={handleSearchKeyDown}
                startDecorator={
                    <Search
                        aria-hidden
                        className="ml-2.5 size-4 shrink-0 text-muted-foreground"
                    />
                }
                className="h-8 shrink-0"
                fullWidth
            />
            <p role="status" className="sr-only">
                {searchSections ? `Pronađeno stranica: ${resultCount}` : ''}
            </p>
            <div
                ref={listRef}
                className="-mx-1 min-h-0 flex-1 space-y-1 overflow-x-hidden overflow-y-auto p-1"
            >
                {searchSections?.length === 0 ? (
                    <p className="px-2 py-6 text-center text-muted-foreground text-sm">
                        {`Nema stranica za „${query.trim()}”`}
                    </p>
                ) : null}
                {searchSections?.map((section) => (
                    <section key={section.key}>
                        <h3 className="px-1.5 pt-3 pb-1 font-semibold text-muted-foreground text-xs">
                            {section.heading}
                        </h3>
                        <div className="space-y-1">
                            {section.links.map(renderLink)}
                        </div>
                    </section>
                ))}
                {searchSections ? null : module.key === 'knowledge' ? (
                    <KnowledgeNavPanel
                        drawer={layout === 'drawer'}
                        open={open}
                        current={isSelectedPath(
                            currentPath,
                            adminPages.Knowledge.href,
                        )}
                        onItemClick={onItemClick}
                    >
                        {module.entries.map(
                            (entry) =>
                                entry.kind === 'link' && renderLink(entry),
                        )}
                    </KnowledgeNavPanel>
                ) : (
                    module.entries.map((entry) =>
                        entry.kind === 'link' ? (
                            renderLink(entry)
                        ) : (
                            <NavPanelGroup
                                key={entry.key}
                                group={entry}
                                open={isGroupOpen(entry.key)}
                                onToggle={() => onToggleGroup(entry.key)}
                            >
                                {entry.sortableEntityTypes ? (
                                    <EntityTypeNavList
                                        id={`${idPrefix}-${entry.key}`}
                                        items={entry.sortableEntityTypes}
                                        onItemClick={onItemClick}
                                    />
                                ) : (
                                    entry.links.map(renderLink)
                                )}
                            </NavPanelGroup>
                        ),
                    )
                )}
            </div>
        </section>
    );
}
