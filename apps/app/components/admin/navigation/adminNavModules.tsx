'use client';

import type { SelectEntityType } from '@gredice/storage';
import {
    AI,
    Bank,
    Book,
    Calendar,
    Cloud,
    Comment,
    Dashboard,
    Desktop,
    Device,
    Discount,
    Edit,
    Euro,
    Fence,
    File,
    FileText,
    Graph,
    Hammer,
    Home,
    Inbox,
    Lightning,
    Link,
    ListTodo,
    Mail,
    Map as MapIcon,
    Megaphone,
    People,
    Settings,
    ShoppingCart,
    SmileHappy,
    Sprout,
    Success,
    Tally3,
    Truck,
    User,
    Warning,
} from '@gredice/ui/icons';
import { RaisedBedIcon } from '@gredice/ui/RaisedBedIcon';
import type { Route } from 'next';
import type { ReactElement } from 'react';
import { useContext, useMemo } from 'react';
import {
    type SettingsSectionInfo,
    settingsSectionGroups,
    settingsSectionHref,
} from '../../../app/admin/settings/settingsSections';
import { getDashboardQuickActionBadge } from '../../../src/dashboardQuickActions';
import { KnownPages } from '../../../src/KnownPages';
import { EntityTypeIcon } from '../directories/EntityTypeIcon';
import type {
    AdminNavGroup,
    AdminNavLink,
    AdminNavModule,
} from './adminNavModel';
import { adminPages } from './adminPages';
import { NavContext, type NavContextType } from './NavContext';

function quickActionIcon(quickAction: { href: string; icon?: string | null }) {
    if (quickAction.icon) {
        return <EntityTypeIcon icon={quickAction.icon} className="size-5" />;
    }

    switch (quickAction.href) {
        case KnownPages.Accounts:
            return <Bank className="size-5" />;
        case KnownPages.Achievements:
        case KnownPages.Sunflowers:
            return <Success className="size-5" />;
        case KnownPages.AiAnalytics:
            return <AI className="size-5" />;
        case KnownPages.BillingReconciliation:
            return <Warning className="size-5" />;
        case KnownPages.Approvals:
        case KnownPages.CommunicationInbox:
            return <Inbox className="size-5" />;
        case KnownPages.Automations:
            return <Lightning className="size-5" />;
        case KnownPages.CommunicationEmails:
            return <Mail className="size-5" />;
        case KnownPages.DeliveryRequests:
        case KnownPages.DeliverySlots:
            return <Truck className="size-5" />;
        case KnownPages.DeliveryOperations:
        case KnownPages.DeliveryNotifications:
        case KnownPages.DeliveryRequestStatistics:
            return <Graph className="size-5" />;
        case KnownPages.FarmerPayouts:
        case KnownPages.FarmerPrices:
        case KnownPages.Transactions:
            return <Euro className="size-5" />;
        case KnownPages.FarmerDocumentation:
            return <Book className="size-5" />;
        case KnownPages.Outlet:
            return <Discount className="size-5" />;
        case KnownPages.Farms:
            return <MapIcon className="size-5" />;
        case KnownPages.Gardens:
            return <Fence className="size-5" />;
        case KnownPages.Inventory:
        case KnownPages.SowingStatistics:
        case KnownPages.Surveys:
            return <Tally3 className="size-5" />;
        case KnownPages.Notifications:
        case KnownPages.SocialPublishing:
            return <Megaphone className="size-5" />;
        case KnownPages.Occasions:
        case KnownPages.Schedule:
            return <Calendar className="size-5" />;
        case KnownPages.Greenhouse:
            return <Sprout className="size-5" />;
        case KnownPages.RaisedBeds:
            return <RaisedBedIcon className="size-5" physicalId={null} />;
        case KnownPages.Operations:
            return <Hammer className="size-5" />;
        case KnownPages.Settings:
            return <Settings className="size-5" />;
        case KnownPages.Users:
            return <User className="size-5" />;
        case KnownPages.Weather:
            return <Cloud className="size-5" />;
        case KnownPages.Feedback:
            return <SmileHappy className="size-5" />;
        default:
            return <File className="size-5" />;
    }
}

function link(
    page: { href: Route; label: string },
    icon: ReactElement,
    options: { badge?: number; label?: string; strictMatch?: boolean } = {},
): AdminNavLink {
    return {
        kind: 'link',
        href: page.href,
        label: options.label ?? page.label,
        icon,
        badge: options.badge,
        strictMatch: options.strictMatch,
    };
}

function group(
    key: string,
    label: string,
    links: AdminNavLink[],
    options: Pick<AdminNavGroup, 'shortcut' | 'sortableEntityTypes'> = {},
): AdminNavGroup {
    return { kind: 'group', key, label, links, ...options };
}

function entityTypeLink(entityType: SelectEntityType): AdminNavLink {
    return {
        kind: 'link',
        href: KnownPages.DirectoryEntityType(entityType.name),
        label: entityType.label,
        icon: <EntityTypeIcon icon={entityType.icon} className="size-5" />,
    };
}

function entityTypeGroup(
    key: string,
    label: string,
    entityTypes: SelectEntityType[],
) {
    return group(key, label, entityTypes.map(entityTypeLink), {
        sortableEntityTypes: entityTypes,
    });
}

const settingsIcons = {
    'general-settings': Settings,
    'directory-settings': File,
    'dashboard-settings': Dashboard,
    'integration-settings': Link,
    'notification-settings': Megaphone,
    'personal-notification-settings': Device,
} satisfies Record<SettingsSectionInfo['id'], unknown>;

export function buildAdminNavModules(
    navContext: NavContextType | undefined,
): AdminNavModule[] {
    const categorizedTypes = navContext?.categorizedTypes ?? [];
    const uncategorizedTypes = navContext?.uncategorizedTypes ?? [];
    const shadowTypes = navContext?.shadowTypes ?? [];
    const quickActions = navContext?.quickActions ?? [];
    const quickActionBadgeCounts = {
        pendingCmsPagesReviewCount: navContext?.pendingCmsPagesReviewCount ?? 0,
        pendingAchievementsCount: navContext?.pendingAchievementsCount ?? 0,
        pendingApprovalTasksCount: navContext?.pendingApprovalTasksCount ?? 0,
        unconfirmedScheduleTasksCount:
            navContext?.unconfirmedScheduleTasksCount ?? 0,
    };

    const homeEntries: AdminNavModule['entries'] = [
        link(adminPages.Dashboard, <Home className="size-5" />, {
            strictMatch: true,
        }),
    ];
    if (quickActions.length > 0) {
        homeEntries.push(
            group(
                'home.pinned',
                'Prikvačeno',
                quickActions.map((quickAction) => ({
                    kind: 'link',
                    href: quickAction.href,
                    label: quickAction.label,
                    icon: quickActionIcon(quickAction),
                    badge: getDashboardQuickActionBadge(
                        quickAction,
                        quickActionBadgeCounts,
                    ),
                })),
                { shortcut: true },
            ),
        );
    }

    const recordEntries: AdminNavModule['entries'] = [
        link(adminPages.CmsPages, <File className="size-5" />, {
            badge: quickActionBadgeCounts.pendingCmsPagesReviewCount,
        }),
        link(adminPages.DirectoriesActivity, <File className="size-5" />),
        link(adminPages.CommunityEdits, <Edit className="size-5" />, {
            badge: navContext?.pendingCommunityEditRequestsCount ?? 0,
        }),
        ...categorizedTypes.map((category) =>
            entityTypeGroup(
                `records.category.${category.id}`,
                category.label,
                category.entityTypes,
            ),
        ),
    ];
    if (uncategorizedTypes.length > 0) {
        recordEntries.push(
            entityTypeGroup(
                'records.uncategorized',
                'Nekategorizirano',
                uncategorizedTypes,
            ),
        );
    }
    if (shadowTypes.length > 0) {
        recordEntries.push(
            group('records.other', 'Ostalo', shadowTypes.map(entityTypeLink)),
        );
    }

    return [
        {
            key: 'home',
            label: adminPages.Dashboard.label,
            icon: <Home className="size-5" />,
            entries: homeEntries,
        },
        {
            key: 'records',
            label: 'Zapisi',
            icon: <FileText className="size-5" />,
            entries: recordEntries,
        },
        {
            key: 'administration',
            label: 'Administracija',
            icon: <People className="size-5" />,
            entries: [
                group('administration.users', 'Korisnici', [
                    link(adminPages.Accounts, <Bank className="size-5" />),
                    link(adminPages.Users, <User className="size-5" />),
                    link(
                        adminPages.Achievements,
                        <Success className="size-5" />,
                        {
                            badge: quickActionBadgeCounts.pendingAchievementsCount,
                        },
                    ),
                ]),
                group('administration.finance', 'Financije', [
                    link(
                        adminPages.ShoppingCarts,
                        <ShoppingCart className="size-5" />,
                    ),
                    link(adminPages.Invoices, <File className="size-5" />),
                    link(adminPages.Transactions, <Euro className="size-5" />),
                    link(adminPages.Sunflowers, <Success className="size-5" />),
                    link(
                        adminPages.BillingReconciliation,
                        <Warning className="size-5" />,
                    ),
                    link(
                        adminPages.BillingPreviews,
                        <File className="size-5" />,
                    ),
                    link(adminPages.Receipts, <File className="size-5" />),
                    link(adminPages.Outlet, <Discount className="size-5" />),
                ]),
                group('administration.farms', 'Farme', [
                    link(adminPages.Farms, <MapIcon className="size-5" />, {
                        label: 'Pregled farmi',
                    }),
                    link(adminPages.Operations, <Hammer className="size-5" />),
                    link(adminPages.FarmerPrices, <Euro className="size-5" />),
                    link(adminPages.FarmerPayouts, <Euro className="size-5" />),
                    link(
                        adminPages.FarmerDocumentation,
                        <Book className="size-5" />,
                    ),
                    link(adminPages.HarvestTraces, <Link className="size-5" />),
                ]),
                group('administration.gardens', 'Vrtovi', [
                    link(adminPages.Weather, <Cloud className="size-5" />),
                    link(adminPages.Gardens, <Fence className="size-5" />),
                    link(
                        adminPages.RaisedBeds,
                        <RaisedBedIcon className="size-5" physicalId={null} />,
                    ),
                    link(adminPages.Greenhouse, <Sprout className="size-5" />),
                ]),
            ],
        },
        {
            key: 'knowledge',
            label: adminPages.Knowledge.label,
            icon: <Book className="size-5" />,
            entries: [
                {
                    ...link(adminPages.Knowledge, <Book className="size-5" />),
                    keywords: 'dokumentacija wiki stranice notion',
                },
            ],
        },
        {
            key: 'management',
            label: 'Upravljanje',
            icon: <ListTodo className="size-5" />,
            entries: [
                link(adminPages.Projects, <ListTodo className="size-5" />),
                link(adminPages.Schedule, <Calendar className="size-5" />, {
                    badge: quickActionBadgeCounts.unconfirmedScheduleTasksCount,
                }),
                link(adminPages.Approvals, <Inbox className="size-5" />, {
                    badge: quickActionBadgeCounts.pendingApprovalTasksCount,
                }),
                group('management.inventory', 'Inventar', [
                    link(adminPages.Inventory, <Tally3 className="size-5" />),
                    link(adminPages.Occasions, <Calendar className="size-5" />),
                ]),
                group('management.logistics', 'Logistika', [
                    link(
                        adminPages.DeliverySlots,
                        <Truck className="size-5" />,
                    ),
                    link(
                        adminPages.DeliveryRequests,
                        <Truck className="size-5" />,
                    ),
                    link(
                        adminPages.DeliveryOperations,
                        <Graph className="size-5" />,
                    ),
                    link(
                        adminPages.DeliveryNotifications,
                        <Graph className="size-5" />,
                    ),
                ]),
                group('management.reports', 'Izvještaji', [
                    link(
                        adminPages.SowingStatistics,
                        <Tally3 className="size-5" />,
                    ),
                    link(
                        adminPages.DeliveryRequestStatistics,
                        <Graph className="size-5" />,
                    ),
                    link(
                        adminPages.UsersStatistics,
                        <User className="size-5" />,
                    ),
                    link(
                        adminPages.OperationsStatistics,
                        <Hammer className="size-5" />,
                    ),
                    link(
                        adminPages.RecordsStatistics,
                        <File className="size-5" />,
                    ),
                    link(
                        adminPages.SunflowersStatistics,
                        <Success className="size-5" />,
                    ),
                ]),
            ],
        },
        {
            key: 'communication',
            label: 'Komunikacija',
            icon: <Comment className="size-5" />,
            entries: [
                link(adminPages.SocialPlanner, <Calendar className="size-5" />),
                link(
                    adminPages.SocialPublishing,
                    <Megaphone className="size-5" />,
                ),
                link(adminPages.Surveys, <Tally3 className="size-5" />),
                group('communication.messages', 'Poruke', [
                    link(
                        adminPages.CommunicationInbox,
                        <Inbox className="size-5" />,
                    ),
                    link(
                        adminPages.CommunicationEmails,
                        <Mail className="size-5" />,
                    ),
                    link(
                        adminPages.Notifications,
                        <Megaphone className="size-5" />,
                    ),
                    link(
                        adminPages.Feedback,
                        <SmileHappy className="size-5" />,
                    ),
                ]),
            ],
        },
        {
            key: 'systems',
            label: 'Sustavi',
            icon: <Desktop className="size-5" />,
            entries: [
                link(adminPages.Automations, <Lightning className="size-5" />),
                group('systems.maintenance', 'Održavanje', [
                    link(adminPages.Sensors, <File className="size-5" />),
                    link(adminPages.Cache, <File className="size-5" />),
                    link(adminPages.AiAnalytics, <AI className="size-5" />),
                ]),
            ],
        },
        {
            key: 'settings',
            label: adminPages.Settings.label,
            icon: <Settings className="size-5" />,
            entries: settingsSectionGroups.map(({ id, label, sections }) =>
                group(
                    id,
                    label,
                    sections.map((section) => {
                        const Icon = settingsIcons[section.id];
                        return {
                            kind: 'link',
                            href: settingsSectionHref(section),
                            label: section.title,
                            keywords: section.keywords,
                            icon: <Icon className="size-5" />,
                        };
                    }),
                ),
            ),
        },
    ];
}

export function useAdminNavModules() {
    const navContext = useContext(NavContext);
    return useMemo(() => buildAdminNavModules(navContext), [navContext]);
}
