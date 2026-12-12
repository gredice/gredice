'use client';

import {
    AI,
    Bank,
    Book,
    Calendar,
    Cloud,
    Discount,
    Euro,
    Fence,
    File,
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
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@gredice/ui/Menu';
import { RaisedBedIcon } from '@gredice/ui/RaisedBedIcon';
import type { Route } from 'next';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { AdminBreadcrumbSelectorLink } from './AdminBreadcrumbSelectorLink';
import { AdminBreadcrumbSelectorTrigger } from './AdminBreadcrumbSelectorTrigger';
import { adminBreadcrumbPages, adminPages } from './adminPages';

export function resolveCurrentTopLevel(pathname: string) {
    const exact = adminBreadcrumbPages.find((page) => page.href === pathname);
    if (exact) {
        return exact;
    }

    return adminBreadcrumbPages.reduce<
        (typeof adminBreadcrumbPages)[number] | undefined
    >((bestMatch, page) => {
        if (!pathname.startsWith(`${page.href}/`)) {
            return bestMatch;
        }

        if (!bestMatch || page.href.length > bestMatch.href.length) {
            return page;
        }

        return bestMatch;
    }, undefined);
}

const breadcrumbSections: {
    title: string;
    pages: {
        href: string;
        label: string;
        icon: ReactNode;
    }[];
}[] = [
    {
        title: 'Osnovno',
        pages: [
            {
                ...adminPages.Dashboard,
                icon: <Home className="size-4" />,
            },
        ],
    },
    {
        title: 'Zapisi',
        pages: [
            {
                ...adminPages.Directories,
                icon: <File className="size-4" />,
            },
            {
                ...adminPages.DirectoriesActivity,
                icon: <File className="size-4" />,
            },
        ],
    },
    {
        title: 'Stranice',
        pages: [
            {
                ...adminPages.CmsPages,
                icon: <File className="size-4" />,
            },
        ],
    },
    {
        title: 'Baza znanja',
        pages: [
            { ...adminPages.Knowledge, icon: <Book className="size-4" /> },
            { ...adminPages.Projects, icon: <ListTodo className="size-4" /> },
            {
                ...adminPages.SocialPlanner,
                icon: <Calendar className="size-4" />,
            },
        ],
    },
    {
        title: 'Administracija',
        pages: [
            { ...adminPages.Accounts, icon: <Bank className="size-4" /> },
            { ...adminPages.Users, icon: <User className="size-4" /> },
            {
                ...adminPages.Achievements,
                icon: <Success className="size-4" />,
            },
        ],
    },
    {
        title: 'Financije',
        pages: [
            {
                ...adminPages.ShoppingCarts,
                icon: <ShoppingCart className="size-4" />,
            },
            { ...adminPages.Invoices, icon: <File className="size-4" /> },
            {
                ...adminPages.Transactions,
                icon: <Euro className="size-4" />,
            },
            { ...adminPages.Sunflowers, icon: <Success className="size-4" /> },
            {
                ...adminPages.BillingReconciliation,
                icon: <Warning className="size-4" />,
            },
            { ...adminPages.Receipts, icon: <File className="size-4" /> },
            { ...adminPages.Outlet, icon: <Discount className="size-4" /> },
        ],
    },
    {
        title: 'Farme',
        pages: [
            { ...adminPages.Farms, icon: <MapIcon className="size-4" /> },
            { ...adminPages.Operations, icon: <Hammer className="size-4" /> },
            {
                ...adminPages.FarmerPrices,
                icon: <Euro className="size-4" />,
            },
            {
                ...adminPages.FarmerPayouts,
                icon: <Euro className="size-4" />,
            },
            {
                ...adminPages.FarmerDocumentation,
                icon: <Book className="size-4" />,
            },
            { ...adminPages.HarvestTraces, icon: <Link className="size-4" /> },
        ],
    },
    {
        title: 'Vrtovi',
        pages: [
            { ...adminPages.Weather, icon: <Cloud className="size-4" /> },
            { ...adminPages.Gardens, icon: <Fence className="size-4" /> },
            {
                ...adminPages.RaisedBeds,
                icon: <RaisedBedIcon className="size-4" physicalId={null} />,
            },
            { ...adminPages.Greenhouse, icon: <Sprout className="size-4" /> },
        ],
    },
    {
        title: 'Upravljanje',
        pages: [
            { ...adminPages.Approvals, icon: <Inbox className="size-4" /> },
            { ...adminPages.Inventory, icon: <Tally3 className="size-4" /> },
            { ...adminPages.Occasions, icon: <Calendar className="size-4" /> },
            { ...adminPages.Schedule, icon: <Calendar className="size-4" /> },
            { ...adminPages.DeliverySlots, icon: <Truck className="size-4" /> },
            {
                ...adminPages.DeliveryRequests,
                icon: <Truck className="size-4" />,
            },
            {
                ...adminPages.DeliveryOperations,
                icon: <Graph className="size-4" />,
            },
            {
                ...adminPages.DeliveryNotifications,
                icon: <Graph className="size-4" />,
            },
        ],
    },
    {
        title: 'Izvještaji',
        pages: [
            {
                ...adminPages.SowingStatistics,
                icon: <Tally3 className="size-4" />,
            },
            {
                ...adminPages.DeliveryRequestStatistics,
                icon: <Graph className="size-4" />,
            },
            {
                ...adminPages.UsersStatistics,
                icon: <User className="size-4" />,
            },
            {
                ...adminPages.OperationsStatistics,
                icon: <Hammer className="size-4" />,
            },
            {
                ...adminPages.RecordsStatistics,
                icon: <File className="size-4" />,
            },
            {
                ...adminPages.SunflowersStatistics,
                icon: <Success className="size-4" />,
            },
        ],
    },
    {
        title: 'Komunikacija',
        pages: [
            {
                ...adminPages.CommunicationInbox,
                icon: <Inbox className="size-4" />,
            },
            {
                ...adminPages.CommunicationEmails,
                icon: <Mail className="size-4" />,
            },
            {
                ...adminPages.CommunicationSlack,
                icon: <Mail className="size-4" />,
            },
            {
                ...adminPages.Notifications,
                icon: <Megaphone className="size-4" />,
            },
            { ...adminPages.Surveys, icon: <Tally3 className="size-4" /> },
            { ...adminPages.Feedback, icon: <SmileHappy className="size-4" /> },
        ],
    },
    {
        title: 'Sustavi',
        pages: [
            {
                ...adminPages.Automations,
                icon: <Lightning className="size-4" />,
            },
            { ...adminPages.Sensors, icon: <File className="size-4" /> },
            { ...adminPages.Cache, icon: <File className="size-4" /> },
            { ...adminPages.AiAnalytics, icon: <AI className="size-4" /> },
        ],
    },
    {
        title: 'Postavke',
        pages: [
            { ...adminPages.Settings, icon: <Settings className="size-4" /> },
        ],
    },
];

export function AdminBreadcrumbLevelSelector({
    currentHref,
}: {
    currentHref?: Route;
}) {
    const pathname = usePathname();
    const currentTopLevel =
        resolveCurrentTopLevel(currentHref?.split('?')[0] ?? pathname) ??
        adminBreadcrumbPages[0];

    return (
        <span className="inline-flex min-w-0 items-center gap-0.5">
            <AdminBreadcrumbSelectorLink
                href={currentHref ?? currentTopLevel.href}
            >
                {currentTopLevel.label}
            </AdminBreadcrumbSelectorLink>
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <AdminBreadcrumbSelectorTrigger
                        aria-label={`Prikaži podizbornik za ${currentTopLevel.label}`}
                    />
                </DropdownMenuTrigger>
                <DropdownMenuContent>
                    {breadcrumbSections.map((section, index) => (
                        <div key={section.title}>
                            <DropdownMenuLabel className="text-muted-foreground text-xs">
                                {section.title}
                            </DropdownMenuLabel>
                            {section.pages.map((page) => (
                                <DropdownMenuItem
                                    key={page.href}
                                    href={
                                        page.href === currentTopLevel.href
                                            ? (currentHref ?? page.href)
                                            : page.href
                                    }
                                >
                                    <div className="flex items-center gap-2">
                                        {page.icon}
                                        <span>{page.label}</span>
                                    </div>
                                </DropdownMenuItem>
                            ))}
                            {index < breadcrumbSections.length - 1 && (
                                <DropdownMenuSeparator />
                            )}
                        </div>
                    ))}
                </DropdownMenuContent>
            </DropdownMenu>
        </span>
    );
}
