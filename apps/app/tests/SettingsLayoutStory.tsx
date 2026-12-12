import { PathnameContext } from 'next/dist/shared/lib/hooks-client-context.shared-runtime';
import { SettingsCard } from '../app/admin/settings/_components/SettingsCard';
import { SettingsCardBody } from '../app/admin/settings/_components/SettingsCardBody';
import { SettingsLayout } from '../app/admin/settings/_components/SettingsLayout';
import { SettingsSection } from '../app/admin/settings/_components/SettingsSection';
import { AdminGeneralSettingForm } from '../app/admin/settings/AdminGeneralSettingForm';
import { DashboardQuickActionsSettingForm } from '../app/admin/settings/DashboardQuickActionsSettingForm';
import { GoogleCalendarSettingForm } from '../app/admin/settings/GoogleCalendarSettingForm';
import { SocialIntegrationsOverview } from '../app/admin/settings/integrations/social/_components/SocialIntegrationsOverview';
import {
    settingsSectionGroups,
    settingsSections,
} from '../app/admin/settings/settingsSections';
import { AdminDesktopFrame } from '../components/admin/navigation/AdminDesktopFrame';
import { AdminPageCardHeader } from '../components/admin/navigation/AdminPageCardHeader';
import { AdminPageHeaderProvider } from '../components/admin/navigation/AdminPageHeaderProvider';
import { DesktopNavProvider } from '../components/admin/navigation/DesktopNavProvider';
import { buildDashboardQuickActionOptions } from '../src/dashboardQuickActions';
import { KnownPages } from '../src/KnownPages';

const options = buildDashboardQuickActionOptions([
    { name: 'plants', label: 'Biljka' },
    { name: 'seeds', label: 'Sjeme' },
]);
const otherSections = settingsSectionGroups
    .flatMap((group) => [...group.sections])
    .filter(
        (section) =>
            section !== settingsSections.dashboard &&
            section !== settingsSections.integrations &&
            section !== settingsSections.general,
    );

export function SettingsLayoutStory({
    pathname = KnownPages.Settings,
}: {
    pathname?: string;
}) {
    return (
        <PathnameContext.Provider value={pathname}>
            <DesktopNavProvider>
                <div className="min-h-screen bg-secondary/40">
                    <AdminDesktopFrame>
                        <div className="min-h-full border bg-[var(--admin-page-content-background)] p-3 md:rounded-2xl md:p-4">
                            <AdminPageHeaderProvider>
                                <AdminPageCardHeader />
                            </AdminPageHeaderProvider>
                            {pathname === KnownPages.Settings && (
                                <main>
                                    <SettingsLayout>
                                        <SettingsSection
                                            section={settingsSections.general}
                                            description="Ove postavke vrijede za sve administratore."
                                        >
                                            <SettingsCard
                                                title="Vremenska zona"
                                                description="Raspored i integracije koriste ovu vremensku zonu."
                                            >
                                                <AdminGeneralSettingForm initialTimeZone="Europe/Zagreb" />
                                            </SettingsCard>
                                        </SettingsSection>
                                        <SettingsSection
                                            section={settingsSections.dashboard}
                                            description="Odabrane poveznice prikazuju se na početnoj stranici i u izborniku „Prikvačeno” za sve administratore."
                                        >
                                            <SettingsCard title="Brze poveznice">
                                                <DashboardQuickActionsSettingForm
                                                    options={options}
                                                    selectedActionIds={[
                                                        'builtin:schedule',
                                                        'builtin:raised-beds',
                                                        'builtin:approvals',
                                                    ]}
                                                />
                                            </SettingsCard>
                                        </SettingsSection>
                                        <SettingsSection
                                            section={
                                                settingsSections.integrations
                                            }
                                            description="Poveži kalendar za dostave i račune za objave na društvenim mrežama."
                                        >
                                            <GoogleCalendarSettingForm
                                                hasPrivateKey={false}
                                            />
                                            <SocialIntegrationsOverview
                                                accounts={[]}
                                            />
                                        </SettingsSection>
                                        {otherSections.map((section) => (
                                            <SettingsSection
                                                key={section.id}
                                                section={section}
                                                description={section.title}
                                            >
                                                <SettingsCard
                                                    title={section.title}
                                                >
                                                    <SettingsCardBody>
                                                        <input
                                                            aria-label={
                                                                section.title
                                                            }
                                                        />
                                                    </SettingsCardBody>
                                                </SettingsCard>
                                            </SettingsSection>
                                        ))}
                                    </SettingsLayout>
                                </main>
                            )}
                        </div>
                    </AdminDesktopFrame>
                </div>
            </DesktopNavProvider>
        </PathnameContext.Provider>
    );
}
