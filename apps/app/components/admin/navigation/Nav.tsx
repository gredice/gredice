'use client';

import { cx } from '@gredice/ui/utils';
import { usePathname } from 'next/navigation';
import { useId, useLayoutEffect, useState } from 'react';
import { settingsNavPath } from '../../../app/admin/settings/settingsSections';
import { useSettingsSection } from '../../../app/admin/settings/useSettingsSection';
import {
    type AdminNavModuleKey,
    findAdminNavLocation,
    searchAdminNav,
} from './adminNavModel';
import { useAdminNavModules } from './adminNavModules';
import { adminPages } from './adminPages';
import { NavPanel, type NavPanelLayout } from './NavPanel';
import { NavRail } from './NavRail';

const collapsedGroupsStorageKey = 'gredice:admin:nav-collapsed-groups';

function readStoredCollapsedGroups() {
    try {
        const value: unknown = JSON.parse(
            window.localStorage.getItem(collapsedGroupsStorageKey) ?? '[]',
        );
        return new Set(
            Array.isArray(value)
                ? value.filter((key): key is string => typeof key === 'string')
                : [],
        );
    } catch {
        return new Set<string>();
    }
}

function writeStoredCollapsedGroups(keys: ReadonlySet<string>) {
    try {
        window.localStorage.setItem(
            collapsedGroupsStorageKey,
            JSON.stringify([...keys]),
        );
    } catch {
        // Ignore unavailable localStorage, for example private browsing quotas.
    }
}

/**
 * Admin navigation: an icon rail of modules next to a panel that lists the
 * chosen module's pages, with a search across every module.
 */
export function Nav({
    idPrefix = 'admin-nav',
    layout = 'drawer',
    panelOpen = true,
    onPanelOpenChange,
    onItemClick,
}: {
    idPrefix?: string;
    layout?: NavPanelLayout;
    panelOpen?: boolean;
    onPanelOpenChange?: (open: boolean) => void;
    onItemClick?: () => void;
} = {}) {
    const pathname = usePathname();
    const modules = useAdminNavModules();
    const section = useSettingsSection(pathname === adminPages.Settings.href);
    const currentPath = settingsNavPath(pathname, section);
    const location = findAdminNavLocation(modules, currentPath);
    const panelId = useId();
    const [shownModuleKey, setShownModuleKey] = useState<AdminNavModuleKey>(
        location?.moduleKey ?? 'home',
    );
    // The group holding the current page stays open even if it was collapsed.
    const [revealedGroupKey, setRevealedGroupKey] = useState(
        location?.groupKey ?? null,
    );
    const [syncedPath, setSyncedPath] = useState(currentPath);
    const [query, setQuery] = useState('');
    const [collapsedGroups, setCollapsedGroups] = useState<ReadonlySet<string>>(
        () => new Set(),
    );

    useLayoutEffect(() => {
        setCollapsedGroups(readStoredCollapsedGroups());
    }, []);

    // Follow navigation: show the module that holds the new page.
    if (syncedPath !== currentPath) {
        setSyncedPath(currentPath);
        setQuery('');
        if (location) {
            setShownModuleKey(location.moduleKey);
            setRevealedGroupKey(location.groupKey);
        }
    }

    const shownModule =
        modules.find((module) => module.key === shownModuleKey) ?? modules[0];
    const searchSections = query.trim() ? searchAdminNav(modules, query) : null;

    function isGroupOpen(key: string) {
        return key === revealedGroupKey || !collapsedGroups.has(key);
    }

    function toggleGroup(key: string) {
        const open = isGroupOpen(key);
        if (open && key === revealedGroupKey) {
            setRevealedGroupKey(null);
        }
        const next = new Set(collapsedGroups);
        if (open) {
            next.add(key);
        } else {
            next.delete(key);
        }
        setCollapsedGroups(next);
        writeStoredCollapsedGroups(next);
    }

    function selectModule(key: AdminNavModuleKey) {
        setShownModuleKey(key);
        setQuery('');
        if (!panelOpen) {
            onPanelOpenChange?.(true);
        }
    }

    return (
        <div
            className={cx(
                'flex h-full min-h-0',
                layout === 'drawer' && 'w-full',
            )}
        >
            <NavRail
                modules={modules}
                pressedModuleKey={panelOpen ? shownModule.key : null}
                currentModuleKey={location?.moduleKey ?? null}
                panelId={panelId}
                onSelectModule={selectModule}
                onItemClick={onItemClick}
            />
            <NavPanel
                id={panelId}
                idPrefix={idPrefix}
                layout={layout}
                open={panelOpen}
                module={shownModule}
                currentPath={currentPath}
                query={query}
                searchSections={searchSections}
                isGroupOpen={isGroupOpen}
                onToggleGroup={toggleGroup}
                onQueryChange={setQuery}
                onItemClick={onItemClick}
                onSearchItemClick={() => {
                    setQuery('');
                    onItemClick?.();
                }}
            />
        </div>
    );
}
