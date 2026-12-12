'use client';

import { Check, Down } from '@gredice/ui/icons';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@gredice/ui/Menu';
import { cx } from '@gredice/ui/utils';
import { useDesktopNav } from '../../../../components/admin/navigation/DesktopNavProvider';
import {
    type SettingsSectionInfo,
    settingsSectionGroups,
} from '../settingsSections';
import { openSettingsSection } from '../useSettingsSection';

/** Let the heading switch categories when the sidebar is out of view. */
export function SettingsSectionNav({
    section,
}: {
    section: SettingsSectionInfo;
}) {
    const { isExpanded } = useDesktopNav();

    return (
        <h2 className="text-xl font-semibold tracking-tight" aria-live="polite">
            {isExpanded && (
                <span className="hidden md:inline">{section.title}</span>
            )}
            <DropdownMenu>
                <DropdownMenuTrigger
                    className={cx(
                        'inline-flex min-h-10 items-center gap-2 rounded-md border bg-card px-3 text-left text-base shadow-xs hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring',
                        isExpanded && 'md:hidden',
                    )}
                    aria-label={`${section.title} – promijeni odjeljak postavki`}
                >
                    {section.title}
                    <Down
                        aria-hidden
                        className="size-4 text-muted-foreground"
                    />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-64">
                    {settingsSectionGroups.map((group, index) => (
                        <div key={group.id}>
                            {index > 0 && <DropdownMenuSeparator />}
                            <DropdownMenuLabel className="text-xs text-muted-foreground">
                                {group.label}
                            </DropdownMenuLabel>
                            {group.sections.map(({ id, title }) => (
                                <DropdownMenuItem
                                    key={id}
                                    className="min-h-10 justify-between"
                                    aria-current={
                                        section.id === id
                                            ? 'location'
                                            : undefined
                                    }
                                    onSelect={() =>
                                        openSettingsSection(`#${id}`)
                                    }
                                >
                                    {title}
                                    {section.id === id && (
                                        <Check aria-hidden className="size-4" />
                                    )}
                                </DropdownMenuItem>
                            ))}
                        </div>
                    ))}
                </DropdownMenuContent>
            </DropdownMenu>
        </h2>
    );
}
