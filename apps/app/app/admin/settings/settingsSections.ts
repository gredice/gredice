import { KnownPages } from '../../../src/KnownPages';
import { socialProviderDefinitions } from '../../../src/social/providers/definitions';

// Existing links, including the Slack redirect, use these fragment ids.
export const settingsSections = {
    general: {
        id: 'general-settings',
        title: 'Općenito',
        keywords: 'vremenska zona',
    },
    directory: {
        id: 'directory-settings',
        title: 'Zapisi',
        keywords: 'kategorije tipovi zapisa',
    },
    dashboard: {
        id: 'dashboard-settings',
        title: 'Kontrolna ploča',
        keywords: 'brze poveznice prikvačeno',
    },
    integrations: {
        id: 'integration-settings',
        title: 'Integracije',
        keywords: `Google kalendar društvene platforme mreže objave ${socialProviderDefinitions.map(({ label }) => label).join(' ')}`,
    },
    notifications: {
        id: 'notification-settings',
        title: 'Obavijesti',
        keywords: 'Slack kanali dostava novi korisnici kupnja',
    },
    personalNotifications: {
        id: 'personal-notification-settings',
        title: 'Osobne obavijesti',
        keywords: 'push uređaji',
    },
    feedback: {
        id: 'feedback-settings',
        title: 'Povratne informacije',
        keywords: 'alatna traka UIer',
    },
} as const;

export type SettingsSectionInfo =
    (typeof settingsSections)[keyof typeof settingsSections];

export const settingsSectionGroups = [
    {
        id: 'settings-group-backoffice',
        label: 'Backoffice',
        sections: [
            settingsSections.general,
            settingsSections.directory,
            settingsSections.dashboard,
            settingsSections.integrations,
            settingsSections.notifications,
        ],
    },
    {
        id: 'settings-group-personal',
        label: 'Osobno',
        sections: [
            settingsSections.personalNotifications,
            settingsSections.feedback,
        ],
    },
] as const;

export function settingsSectionHref(section: SettingsSectionInfo) {
    return `${KnownPages.Settings}#${section.id}` as const;
}

export function settingsNavPath(
    pathname: string,
    section: SettingsSectionInfo,
) {
    if (pathname === KnownPages.Settings) return settingsSectionHref(section);
    if (pathname.startsWith(`${KnownPages.Settings}/integrations/`)) {
        return settingsSectionHref(settingsSections.integrations);
    }
    return pathname;
}
