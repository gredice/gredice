import type { SelectEntityType } from '@gredice/storage';
import type { Route } from 'next';
import type { ReactNode } from 'react';
import { isSelectedPath } from './adminNavigationPath';

export type AdminNavModuleKey =
    | 'home'
    | 'records'
    | 'administration'
    | 'knowledge'
    | 'management'
    | 'communication'
    | 'systems'
    | 'settings';

export type AdminNavLink = {
    kind: 'link';
    href: Route;
    label: string;
    icon: ReactNode;
    badge?: number;
    strictMatch?: boolean;
    keywords?: string;
};

export type AdminNavGroup = {
    kind: 'group';
    key: string;
    label: string;
    links: AdminNavLink[];
    /**
     * Links that repeat pages from other modules, such as pinned quick
     * actions. They are left out of search, module badges and location.
     */
    shortcut?: boolean;
    /** Entity types the admin can reorder by dragging. */
    sortableEntityTypes?: SelectEntityType[];
};

export type AdminNavEntry = AdminNavLink | AdminNavGroup;

export type AdminNavModule = {
    key: AdminNavModuleKey;
    label: string;
    icon: ReactNode;
    entries: AdminNavEntry[];
};

export type AdminNavLocation = {
    moduleKey: AdminNavModuleKey;
    groupKey: string | null;
};

export type AdminNavSearchSection = {
    key: string;
    heading: string;
    links: AdminNavLink[];
};

export function normalizeAdminNavSearch(value: string) {
    return value
        .toLocaleLowerCase('hr')
        .normalize('NFD')
        .replace(/\p{M}/gu, '')
        .replaceAll('đ', 'd')
        .trim();
}

function sumBadges(links: AdminNavLink[]) {
    return links.reduce((total, link) => total + (link.badge ?? 0), 0);
}

export function getAdminNavGroupBadge(group: AdminNavGroup) {
    return sumBadges(group.links);
}

export function getAdminNavModuleBadge(module: AdminNavModule) {
    return module.entries.reduce((total, entry) => {
        if (entry.kind === 'link') {
            return total + (entry.badge ?? 0);
        }
        return entry.shortcut ? total : total + getAdminNavGroupBadge(entry);
    }, 0);
}

/**
 * Finds the module (and group) holding the current page. The most specific
 * link wins; pinned shortcuts only count when no other link matches.
 */
export function findAdminNavLocation(
    modules: readonly AdminNavModule[],
    pathname: string,
): AdminNavLocation | null {
    let best: (AdminNavLocation & { length: number }) | null = null;
    let shortcutMatch: AdminNavLocation | null = null;

    for (const module of modules) {
        for (const entry of module.entries) {
            const links = entry.kind === 'link' ? [entry] : entry.links;
            const groupKey = entry.kind === 'group' ? entry.key : null;
            for (const link of links) {
                if (!isSelectedPath(pathname, link.href, link.strictMatch)) {
                    continue;
                }
                if (entry.kind === 'group' && entry.shortcut) {
                    shortcutMatch ??= { moduleKey: module.key, groupKey };
                    continue;
                }
                if (!best || link.href.length > best.length) {
                    best = {
                        moduleKey: module.key,
                        groupKey,
                        length: link.href.length,
                    };
                }
            }
        }
    }

    if (best) {
        return { moduleKey: best.moduleKey, groupKey: best.groupKey };
    }
    return shortcutMatch;
}

/**
 * Searches every module. Each word must appear in the page, group or module
 * name, so "farme cijene" finds Administracija · Farme › Cijene radnji.
 */
export function searchAdminNav(
    modules: readonly AdminNavModule[],
    query: string,
): AdminNavSearchSection[] {
    const words = normalizeAdminNavSearch(query).split(/\s+/u).filter(Boolean);
    if (words.length === 0) {
        return [];
    }

    const seenHrefs = new Set<string>();
    const sections = new Map<string, AdminNavSearchSection>();
    const addMatch = (
        sectionKey: string,
        heading: string,
        link: AdminNavLink,
        names: string[],
    ) => {
        if (seenHrefs.has(link.href)) {
            return;
        }
        const haystack = normalizeAdminNavSearch(
            [...names, link.keywords ?? ''].join(' '),
        );
        if (!words.every((word) => haystack.includes(word))) {
            return;
        }
        seenHrefs.add(link.href);
        const section = sections.get(sectionKey);
        if (section) {
            section.links.push(link);
        } else {
            sections.set(sectionKey, {
                key: sectionKey,
                heading,
                links: [link],
            });
        }
    };

    for (const module of modules) {
        for (const entry of module.entries) {
            if (entry.kind === 'link') {
                addMatch(module.key, module.label, entry, [
                    module.label,
                    entry.label,
                ]);
                continue;
            }
            if (entry.shortcut) {
                continue;
            }
            for (const link of entry.links) {
                addMatch(
                    `${module.key}:${entry.key}`,
                    `${module.label} · ${entry.label}`,
                    link,
                    [module.label, entry.label, link.label],
                );
            }
        }
    }

    return [...sections.values()];
}
