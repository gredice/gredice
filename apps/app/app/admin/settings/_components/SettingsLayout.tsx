'use client';

import { createContext, type ReactNode } from 'react';
import {
    type SettingsSectionInfo,
    settingsSections,
} from '../settingsSections';
import { useSettingsSection } from '../useSettingsSection';
import { SettingsSectionNav } from './SettingsSectionNav';

export const ActiveSettingsSection = createContext<SettingsSectionInfo>(
    settingsSections.general,
);

/** The admin sidebar and this panel share a single, bookmarkable selection. */
export function SettingsLayout({ children }: { children: ReactNode }) {
    const active = useSettingsSection();
    return (
        <ActiveSettingsSection value={active}>
            <div className="@container/settings min-w-0 max-w-4xl pb-6">
                <SettingsSectionNav section={active} />
                {children}
            </div>
        </ActiveSettingsSection>
    );
}
