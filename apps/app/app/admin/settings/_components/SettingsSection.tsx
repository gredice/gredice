'use client';

import { Activity, type ReactNode, useContext } from 'react';
import type { SettingsSectionInfo } from '../settingsSections';
import { ActiveSettingsSection } from './SettingsLayout';

/** Preserve edits across categories without running inactive panels' effects. */
export function SettingsSection({
    section,
    description,
    children,
}: {
    section: SettingsSectionInfo;
    description: ReactNode;
    children: ReactNode;
}) {
    const active = useContext(ActiveSettingsSection);
    return (
        <Activity mode={section.id === active.id ? 'visible' : 'hidden'}>
            <section
                id={section.id}
                aria-label={section.title}
                className="scroll-mt-32"
            >
                <p className="mt-1 mb-5 max-w-2xl text-sm text-muted-foreground">
                    {description}
                </p>
                <div className="space-y-5">{children}</div>
            </section>
        </Activity>
    );
}
