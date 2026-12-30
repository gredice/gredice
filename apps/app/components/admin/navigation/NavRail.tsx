'use client';

import { Tooltip, TooltipContent, TooltipTrigger } from '@gredice/ui/Tooltip';
import { cx } from '@gredice/ui/utils';
import { usePathname } from 'next/navigation';
import {
    type AdminNavModule,
    type AdminNavModuleKey,
    getAdminNavModuleBadge,
} from './adminNavModel';
import { adminPages } from './adminPages';
import { NavItem } from './NavItem';
import { ProfileNavItem } from './ProfileNavItem';

function NavRailModuleButton({
    module,
    pressed,
    highlighted,
    panelId,
    onSelect,
}: {
    module: AdminNavModule;
    pressed: boolean;
    /** Marks the current page's module while the panel is hidden. */
    highlighted: boolean;
    panelId: string;
    onSelect: (key: AdminNavModuleKey) => void;
}) {
    const badge = getAdminNavModuleBadge(module);
    const accessibleLabel =
        badge === null
            ? `${module.label}, broj stavki na čekanju trenutačno nije dostupan`
            : badge > 0
              ? `${module.label}, ${badge} na čekanju`
              : module.label;

    return (
        <Tooltip delayDuration={300}>
            <TooltipTrigger asChild>
                <button
                    type="button"
                    aria-label={accessibleLabel}
                    aria-pressed={pressed}
                    aria-controls={panelId}
                    onClick={() => onSelect(module.key)}
                    className={cx(
                        'relative flex size-9 items-center justify-center rounded-md outline-hidden transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
                        pressed || highlighted
                            ? 'bg-muted text-foreground shadow-xs ring-1 ring-border/40'
                            : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
                    )}
                >
                    {module.icon}
                    {badge !== 0 ? (
                        <span
                            aria-hidden
                            className={cx(
                                'absolute -top-1 right-0 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 font-semibold text-[10px] text-primary-foreground leading-none ring-2 ring-background',
                                badge === null &&
                                    'border bg-background text-muted-foreground',
                            )}
                        >
                            {badge === null ? '?' : badge > 99 ? '99+' : badge}
                        </span>
                    ) : null}
                </button>
            </TooltipTrigger>
            <TooltipContent side="right">{module.label}</TooltipContent>
        </Tooltip>
    );
}

/** Icon strip with the profile, one button per module and settings. */
export function NavRail({
    modules,
    pressedModuleKey,
    currentModuleKey,
    panelId,
    onSelectModule,
    onItemClick,
}: {
    modules: readonly AdminNavModule[];
    pressedModuleKey: AdminNavModuleKey | null;
    currentModuleKey: AdminNavModuleKey | null;
    panelId: string;
    onSelectModule: (key: AdminNavModuleKey) => void;
    onItemClick?: () => void;
}) {
    const pathname = usePathname();
    const settings = modules.find((module) => module.key === 'settings');
    return (
        <div
            className="flex w-14 flex-none flex-col items-center gap-1 overflow-x-hidden overflow-y-auto border-border/60 border-r py-1 *:shrink-0 md:py-4"
            data-gredice-admin-nav-rail
        >
            <ProfileNavItem onItemClick={onItemClick} compact />
            <div aria-hidden className="my-1 h-px w-6 shrink-0 bg-border" />
            <ul aria-label="Moduli" className="flex flex-col gap-1">
                {modules
                    .filter((module) => module.key !== 'settings')
                    .map((module) => (
                        <li key={module.key}>
                            <NavRailModuleButton
                                module={module}
                                pressed={module.key === pressedModuleKey}
                                highlighted={
                                    pressedModuleKey === null &&
                                    module.key === currentModuleKey
                                }
                                panelId={panelId}
                                onSelect={onSelectModule}
                            />
                        </li>
                    ))}
            </ul>
            <div className="min-h-2 flex-1" />
            <NavItem
                href={adminPages.Settings.href}
                label={adminPages.Settings.label}
                icon={settings?.icon}
                selected={(pressedModuleKey ?? currentModuleKey) === 'settings'}
                onClick={(event) => {
                    onSelectModule('settings');
                    if (pathname === adminPages.Settings.href) {
                        event.preventDefault();
                        return;
                    }
                    onItemClick?.();
                }}
                compact
            />
        </div>
    );
}
