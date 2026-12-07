'use client';

import {
    closestCenter,
    DndContext,
    type DragEndEvent,
    PointerSensor,
    useSensor,
    useSensors,
} from '@dnd-kit/core';
import {
    arrayMove,
    SortableContext,
    useSortable,
    verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { SelectEntityType } from '@gredice/storage';
import {
    AI,
    Bank,
    Book,
    Calendar,
    Cloud,
    Discount,
    Edit,
    Euro,
    Fence,
    File,
    Graph,
    Hammer,
    Home,
    Inbox,
    Lightning,
    Link,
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
import { RaisedBedIcon } from '@gredice/ui/RaisedBedIcon';
import { UierReviewButton } from '@gredice/ui/UierReview';
import { usePathname } from 'next/navigation';
import type { CSSProperties } from 'react';
import { useContext, useState } from 'react';
import { reorderEntityType } from '../../../app/(actions)/entityActions';
import { getDashboardQuickActionBadge } from '../../../src/dashboardQuickActions';
import { KnownPages } from '../../../src/KnownPages';
import { EntityTypeIcon } from '../directories/EntityTypeIcon';
import { includesSelectedPath, isSelectedPath } from './adminNavigationPath';
import { adminPages, communicationMessagePageHrefs } from './adminPages';
import { NavContext } from './NavContext';
import { NavGroup } from './NavGroup';
import { NavItem } from './NavItem';
import { NavSection } from './NavSection';
import { ProfileNavItem } from './ProfileNavItem';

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

function SortableNavItem({
    entityType,
    onClick,
    compact,
    nested,
}: {
    entityType: SelectEntityType;
    onClick?: () => void;
    compact?: boolean;
    nested?: boolean;
}) {
    const {
        attributes,
        listeners,
        setNodeRef,
        transform,
        transition,
        isDragging,
    } = useSortable({ id: entityType.id.toString() });
    const style: CSSProperties = {
        transform: CSS.Transform.toString(transform),
        transition,
    };
    return (
        <div ref={setNodeRef} style={style} {...attributes} {...listeners}>
            <NavItem
                href={KnownPages.DirectoryEntityType(entityType.name)}
                label={entityType.label}
                icon={
                    <EntityTypeIcon icon={entityType.icon} className="size-5" />
                }
                onClick={onClick}
                isDragging={isDragging}
                compact={compact}
                nested={nested}
            />
        </div>
    );
}

function EntityTypeList({
    id,
    items: initialItems,
    onItemClick,
    compact,
    nested = true,
}: {
    id: string;
    items: SelectEntityType[];
    onItemClick?: () => void;
    compact?: boolean;
    nested?: boolean;
}) {
    const [items, setItems] = useState(initialItems);
    const sensors = useSensors(useSensor(PointerSensor));

    async function handleDragEnd(event: DragEndEvent) {
        const { active, over } = event;
        if (!over || active.id === over.id) return;
        const oldIndex = items.findIndex((i) => i.id.toString() === active.id);
        const newIndex = items.findIndex((i) => i.id.toString() === over.id);
        const newItems = arrayMove(items, oldIndex, newIndex);
        setItems(newItems);
        const prev = newItems[newIndex - 1]?.order ?? null;
        const next = newItems[newIndex + 1]?.order ?? null;
        await reorderEntityType(Number(active.id), prev, next);
    }

    return (
        <DndContext
            id={id}
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDragEnd}
        >
            <SortableContext
                items={items.map((i) => i.id.toString())}
                strategy={verticalListSortingStrategy}
            >
                <div className="space-y-1">
                    {items.map((entityType) => (
                        <SortableNavItem
                            key={entityType.id}
                            entityType={entityType}
                            onClick={onItemClick}
                            compact={compact}
                            nested={nested}
                        />
                    ))}
                </div>
            </SortableContext>
        </DndContext>
    );
}

export function Nav({
    idPrefix = 'admin-nav',
    onItemClick,
    compact = false,
}: {
    idPrefix?: string;
    onItemClick?: () => void;
    compact?: boolean;
} = {}) {
    const pathname = usePathname();
    const navContext = useContext(NavContext);
    const categorizedTypes = navContext?.categorizedTypes || [];
    const uncategorizedTypes = navContext?.uncategorizedTypes || [];
    const shadowTypes = navContext?.shadowTypes || [];
    const pendingCmsPagesReviewCount =
        navContext?.pendingCmsPagesReviewCount ?? 0;
    const pendingAchievementsCount = navContext?.pendingAchievementsCount ?? 0;
    const pendingApprovalTasksCount =
        navContext?.pendingApprovalTasksCount ?? 0;
    const pendingCommunityEditRequestsCount =
        navContext?.pendingCommunityEditRequestsCount ?? 0;
    const unconfirmedScheduleTasksCount =
        navContext?.unconfirmedScheduleTasksCount ?? 0;
    const quickActionBadgeCounts = {
        pendingCmsPagesReviewCount,
        pendingAchievementsCount,
        pendingApprovalTasksCount,
        unconfirmedScheduleTasksCount,
    };
    const quickActions = navContext?.quickActions || [];
    const hasDirectoryRecords =
        categorizedTypes.length > 0 ||
        shadowTypes.length > 0 ||
        uncategorizedTypes.length > 0;
    const navClassName = compact ? 'space-y-1' : 'space-y-3';
    const statisticsActive = includesSelectedPath(pathname, [
        adminPages.SowingStatistics.href,
        adminPages.DeliveryRequestStatistics.href,
        adminPages.UsersStatistics.href,
        adminPages.OperationsStatistics.href,
        adminPages.RecordsStatistics.href,
        adminPages.SunflowersStatistics.href,
    ]);

    return (
        <div className={navClassName}>
            <div className="space-y-1">
                <div
                    className={
                        compact
                            ? 'mb-2 flex flex-col items-center gap-1'
                            : 'mb-2 flex items-center gap-1'
                    }
                >
                    <div className={compact ? 'w-full' : 'min-w-0 flex-1'}>
                        <ProfileNavItem
                            onItemClick={onItemClick}
                            compact={compact}
                        />
                    </div>
                    <UierReviewButton />
                </div>
                <NavItem
                    href={adminPages.Dashboard.href}
                    label={adminPages.Dashboard.label}
                    icon={<Home className="size-5" />}
                    strictMatch
                    onClick={onItemClick}
                    compact={compact}
                />
                {quickActions.map((quickAction) => (
                    <NavItem
                        key={quickAction.id}
                        href={quickAction.href}
                        label={quickAction.label}
                        icon={quickActionIcon(quickAction)}
                        onClick={onItemClick}
                        badge={getDashboardQuickActionBadge(
                            quickAction,
                            quickActionBadgeCounts,
                        )}
                        compact={compact}
                    />
                ))}
            </div>
            <NavSection label="Stranice" compact={compact}>
                <NavItem
                    href={adminPages.CmsPages.href}
                    label={adminPages.CmsPages.label}
                    icon={<File className="size-5" />}
                    onClick={onItemClick}
                    badge={pendingCmsPagesReviewCount}
                    compact={compact}
                />
            </NavSection>
            <NavSection label="Zapisi" compact={compact}>
                <NavItem
                    href={adminPages.DirectoriesActivity.href}
                    label={adminPages.DirectoriesActivity.label}
                    icon={<File className="size-5" />}
                    onClick={onItemClick}
                    compact={compact}
                />
                <NavItem
                    href={adminPages.CommunityEdits.href}
                    label={adminPages.CommunityEdits.label}
                    icon={<Edit className="size-5" />}
                    onClick={onItemClick}
                    badge={pendingCommunityEditRequestsCount}
                    compact={compact}
                />
                {hasDirectoryRecords && (
                    <>
                        {/* Categories with their entity types */}
                        {categorizedTypes.map((category) => (
                            <NavGroup
                                key={category.id}
                                label={category.label}
                                icon={
                                    <EntityTypeIcon
                                        icon={category.icon}
                                        className="size-5"
                                    />
                                }
                                forceOpen={category.entityTypes.some(
                                    (entityType) =>
                                        isSelectedPath(
                                            pathname,
                                            KnownPages.DirectoryEntityType(
                                                entityType.name,
                                            ),
                                        ),
                                )}
                                compact={compact}
                            >
                                <EntityTypeList
                                    id={`${idPrefix}-category-${category.id}`}
                                    items={category.entityTypes}
                                    onItemClick={onItemClick}
                                    compact={compact}
                                />
                            </NavGroup>
                        ))}

                        {uncategorizedTypes.length > 0 && (
                            <NavGroup
                                label="Nekategorizirano"
                                icon={<File className="size-5" />}
                                forceOpen={uncategorizedTypes.some(
                                    (entityType) =>
                                        isSelectedPath(
                                            pathname,
                                            KnownPages.DirectoryEntityType(
                                                entityType.name,
                                            ),
                                        ),
                                )}
                                compact={compact}
                            >
                                <EntityTypeList
                                    id={`${idPrefix}-uncategorized`}
                                    items={uncategorizedTypes}
                                    onItemClick={onItemClick}
                                    compact={compact}
                                />
                            </NavGroup>
                        )}

                        {shadowTypes.length > 0 && (
                            <NavGroup
                                label="Ostalo"
                                icon={<File className="size-5" />}
                                forceOpen={shadowTypes.some((entityType) =>
                                    isSelectedPath(
                                        pathname,
                                        KnownPages.DirectoryEntityType(
                                            entityType.name,
                                        ),
                                    ),
                                )}
                                compact={compact}
                            >
                                {shadowTypes.map((entityType) => (
                                    <NavItem
                                        key={entityType.id}
                                        href={KnownPages.DirectoryEntityType(
                                            entityType.name,
                                        )}
                                        label={entityType.label}
                                        icon={
                                            <EntityTypeIcon
                                                icon={entityType.icon}
                                                className="size-5"
                                            />
                                        }
                                        onClick={onItemClick}
                                        compact={compact}
                                        nested
                                    />
                                ))}
                            </NavGroup>
                        )}
                    </>
                )}
            </NavSection>
            <NavSection label="Administracija" compact={compact}>
                <NavGroup
                    label="Korisnici"
                    icon={<User className="size-5" />}
                    forceOpen={includesSelectedPath(pathname, [
                        adminPages.Accounts.href,
                        adminPages.Users.href,
                        adminPages.Achievements.href,
                    ])}
                    compact={compact}
                >
                    <NavItem
                        href={adminPages.Accounts.href}
                        label={adminPages.Accounts.label}
                        icon={<Bank className="size-5" />}
                        onClick={onItemClick}
                        compact={compact}
                        nested
                    />
                    <NavItem
                        href={adminPages.Users.href}
                        label={adminPages.Users.label}
                        icon={<User className="size-5" />}
                        onClick={onItemClick}
                        compact={compact}
                        nested
                    />
                    <NavItem
                        href={adminPages.Achievements.href}
                        label={adminPages.Achievements.label}
                        icon={<Success className="size-5" />}
                        onClick={onItemClick}
                        badge={pendingAchievementsCount}
                        compact={compact}
                        nested
                    />
                </NavGroup>
                <NavGroup
                    label="Financije"
                    icon={<Euro className="size-5" />}
                    forceOpen={includesSelectedPath(pathname, [
                        adminPages.ShoppingCarts.href,
                        adminPages.Invoices.href,
                        adminPages.Transactions.href,
                        adminPages.Sunflowers.href,
                        adminPages.BillingReconciliation.href,
                        adminPages.BillingPreviews.href,
                        adminPages.Receipts.href,
                        adminPages.Outlet.href,
                    ])}
                    compact={compact}
                >
                    <NavItem
                        href={adminPages.ShoppingCarts.href}
                        label={adminPages.ShoppingCarts.label}
                        icon={<ShoppingCart className="size-5" />}
                        onClick={onItemClick}
                        compact={compact}
                        nested
                    />
                    <NavItem
                        href={adminPages.Invoices.href}
                        label={adminPages.Invoices.label}
                        icon={<File className="size-5" />}
                        onClick={onItemClick}
                        compact={compact}
                        nested
                    />
                    <NavItem
                        href={adminPages.Transactions.href}
                        label={adminPages.Transactions.label}
                        icon={<Euro className="size-5" />}
                        onClick={onItemClick}
                        compact={compact}
                        nested
                    />
                    <NavItem
                        href={adminPages.Sunflowers.href}
                        label={adminPages.Sunflowers.label}
                        icon={<Success className="size-5" />}
                        onClick={onItemClick}
                        compact={compact}
                        nested
                    />
                    <NavItem
                        href={adminPages.BillingReconciliation.href}
                        label={adminPages.BillingReconciliation.label}
                        icon={<Warning className="size-5" />}
                        onClick={onItemClick}
                        compact={compact}
                        nested
                    />
                    <NavItem
                        href={adminPages.BillingPreviews.href}
                        label={adminPages.BillingPreviews.label}
                        icon={<File className="size-5" />}
                        onClick={onItemClick}
                        compact={compact}
                        nested
                    />
                    <NavItem
                        href={adminPages.Receipts.href}
                        label={adminPages.Receipts.label}
                        icon={<File className="size-5" />}
                        onClick={onItemClick}
                        compact={compact}
                        nested
                    />
                    <NavItem
                        href={adminPages.Outlet.href}
                        label={adminPages.Outlet.label}
                        icon={<Discount className="size-5" />}
                        onClick={onItemClick}
                        compact={compact}
                        nested
                    />
                </NavGroup>
                <NavGroup
                    label="Farme"
                    icon={<MapIcon className="size-5" />}
                    forceOpen={includesSelectedPath(pathname, [
                        adminPages.Farms.href,
                        adminPages.Operations.href,
                        adminPages.FarmerPrices.href,
                        adminPages.FarmerPayouts.href,
                        adminPages.FarmerDocumentation.href,
                        adminPages.HarvestTraces.href,
                    ])}
                    compact={compact}
                >
                    <NavItem
                        href={adminPages.Farms.href}
                        label="Pregled farmi"
                        icon={<MapIcon className="size-5" />}
                        onClick={onItemClick}
                        compact={compact}
                        nested
                    />
                    <NavItem
                        href={adminPages.Operations.href}
                        label={adminPages.Operations.label}
                        icon={<Hammer className="size-5" />}
                        onClick={onItemClick}
                        compact={compact}
                        nested
                    />
                    <NavItem
                        href={adminPages.FarmerPrices.href}
                        label={adminPages.FarmerPrices.label}
                        icon={<Euro className="size-5" />}
                        onClick={onItemClick}
                        compact={compact}
                        nested
                    />
                    <NavItem
                        href={adminPages.FarmerPayouts.href}
                        label={adminPages.FarmerPayouts.label}
                        icon={<Euro className="size-5" />}
                        onClick={onItemClick}
                        compact={compact}
                        nested
                    />
                    <NavItem
                        href={adminPages.FarmerDocumentation.href}
                        label={adminPages.FarmerDocumentation.label}
                        icon={<Book className="size-5" />}
                        onClick={onItemClick}
                        compact={compact}
                        nested
                    />
                    <NavItem
                        href={adminPages.HarvestTraces.href}
                        label={adminPages.HarvestTraces.label}
                        icon={<Link className="size-5" />}
                        onClick={onItemClick}
                        compact={compact}
                        nested
                    />
                </NavGroup>
                <NavGroup
                    label="Vrtovi"
                    icon={<Fence className="size-5" />}
                    forceOpen={includesSelectedPath(pathname, [
                        adminPages.Weather.href,
                        adminPages.Gardens.href,
                        adminPages.RaisedBeds.href,
                        adminPages.Greenhouse.href,
                    ])}
                    compact={compact}
                >
                    <NavItem
                        href={adminPages.Weather.href}
                        label={adminPages.Weather.label}
                        icon={<Cloud className="size-5" />}
                        onClick={onItemClick}
                        compact={compact}
                        nested
                    />
                    <NavItem
                        href={adminPages.Gardens.href}
                        label={adminPages.Gardens.label}
                        icon={<Fence className="size-5" />}
                        onClick={onItemClick}
                        compact={compact}
                        nested
                    />
                    <NavItem
                        href={adminPages.RaisedBeds.href}
                        label={adminPages.RaisedBeds.label}
                        icon={
                            <RaisedBedIcon
                                className="size-5"
                                physicalId={null}
                            />
                        }
                        onClick={onItemClick}
                        compact={compact}
                        nested
                    />
                    <NavItem
                        href={adminPages.Greenhouse.href}
                        label={adminPages.Greenhouse.label}
                        icon={<Sprout className="size-5" />}
                        onClick={onItemClick}
                        compact={compact}
                        nested
                    />
                </NavGroup>
            </NavSection>
            <NavSection label="Upravljanje" compact={compact}>
                <NavItem
                    href={adminPages.Schedule.href}
                    label={adminPages.Schedule.label}
                    icon={<Calendar className="size-5" />}
                    onClick={onItemClick}
                    badge={unconfirmedScheduleTasksCount}
                    compact={compact}
                />
                <NavItem
                    href={adminPages.Approvals.href}
                    label={adminPages.Approvals.label}
                    icon={<Inbox className="size-5" />}
                    onClick={onItemClick}
                    badge={pendingApprovalTasksCount}
                    compact={compact}
                />
                <NavGroup
                    label="Inventar"
                    icon={<Tally3 className="size-5" />}
                    forceOpen={includesSelectedPath(pathname, [
                        adminPages.Inventory.href,
                        adminPages.Occasions.href,
                    ])}
                    compact={compact}
                >
                    <NavItem
                        href={adminPages.Inventory.href}
                        label={adminPages.Inventory.label}
                        icon={<Tally3 className="size-5" />}
                        onClick={onItemClick}
                        compact={compact}
                        nested
                    />
                    <NavItem
                        href={adminPages.Occasions.href}
                        label={adminPages.Occasions.label}
                        icon={<Calendar className="size-5" />}
                        onClick={onItemClick}
                        compact={compact}
                        nested
                    />
                </NavGroup>
                <NavGroup
                    label="Logistika"
                    icon={<Truck className="size-5" />}
                    forceOpen={includesSelectedPath(pathname, [
                        adminPages.DeliverySlots.href,
                        adminPages.DeliveryRequests.href,
                        adminPages.DeliveryOperations.href,
                        adminPages.DeliveryNotifications.href,
                    ])}
                    compact={compact}
                >
                    <NavItem
                        href={adminPages.DeliverySlots.href}
                        label={adminPages.DeliverySlots.label}
                        icon={<Truck className="size-5" />}
                        onClick={onItemClick}
                        compact={compact}
                        nested
                    />
                    <NavItem
                        href={adminPages.DeliveryRequests.href}
                        label={adminPages.DeliveryRequests.label}
                        icon={<Truck className="size-5" />}
                        onClick={onItemClick}
                        compact={compact}
                        nested
                    />
                    <NavItem
                        href={adminPages.DeliveryOperations.href}
                        label={adminPages.DeliveryOperations.label}
                        icon={<Graph className="size-5" />}
                        onClick={onItemClick}
                        compact={compact}
                        nested
                    />
                    <NavItem
                        href={adminPages.DeliveryNotifications.href}
                        label={adminPages.DeliveryNotifications.label}
                        icon={<Graph className="size-5" />}
                        onClick={onItemClick}
                        compact={compact}
                        nested
                    />
                </NavGroup>
                <NavGroup
                    label="Izvještaji"
                    icon={<Tally3 className="size-5" />}
                    forceOpen={statisticsActive}
                    compact={compact}
                >
                    <NavGroup
                        label="Statistika"
                        icon={<Tally3 className="size-5" />}
                        forceOpen={statisticsActive}
                        compact={compact}
                        depth={1}
                    >
                        <NavItem
                            href={adminPages.SowingStatistics.href}
                            label={adminPages.SowingStatistics.label}
                            icon={<Tally3 className="size-5" />}
                            onClick={onItemClick}
                            compact={compact}
                            nested
                        />
                        <NavItem
                            href={adminPages.DeliveryRequestStatistics.href}
                            label={adminPages.DeliveryRequestStatistics.label}
                            icon={<Graph className="size-5" />}
                            onClick={onItemClick}
                            compact={compact}
                            nested
                        />
                        <NavItem
                            href={adminPages.UsersStatistics.href}
                            label={adminPages.UsersStatistics.label}
                            icon={<User className="size-5" />}
                            onClick={onItemClick}
                            compact={compact}
                            nested
                        />
                        <NavItem
                            href={adminPages.OperationsStatistics.href}
                            label={adminPages.OperationsStatistics.label}
                            icon={<Hammer className="size-5" />}
                            onClick={onItemClick}
                            compact={compact}
                            nested
                        />
                        <NavItem
                            href={adminPages.RecordsStatistics.href}
                            label={adminPages.RecordsStatistics.label}
                            icon={<File className="size-5" />}
                            onClick={onItemClick}
                            compact={compact}
                            nested
                        />
                        <NavItem
                            href={adminPages.SunflowersStatistics.href}
                            label={adminPages.SunflowersStatistics.label}
                            icon={<Success className="size-5" />}
                            onClick={onItemClick}
                            compact={compact}
                            nested
                        />
                    </NavGroup>
                </NavGroup>
            </NavSection>
            <NavSection label="Komunikacija" compact={compact}>
                <NavGroup
                    label="Poruke"
                    icon={<Inbox className="size-5" />}
                    forceOpen={includesSelectedPath(pathname, [
                        ...communicationMessagePageHrefs,
                    ])}
                    compact={compact}
                >
                    <NavItem
                        href={adminPages.CommunicationInbox.href}
                        label={adminPages.CommunicationInbox.label}
                        icon={<Inbox className="size-5" />}
                        onClick={onItemClick}
                        compact={compact}
                        nested
                    />
                    <NavItem
                        href={adminPages.CommunicationEmails.href}
                        label={adminPages.CommunicationEmails.label}
                        icon={<Mail className="size-5" />}
                        onClick={onItemClick}
                        compact={compact}
                        nested
                    />
                    <NavItem
                        href={adminPages.Notifications.href}
                        label={adminPages.Notifications.label}
                        icon={<Megaphone className="size-5" />}
                        onClick={onItemClick}
                        compact={compact}
                        nested
                    />
                    <NavItem
                        href={adminPages.Feedback.href}
                        label={adminPages.Feedback.label}
                        icon={<SmileHappy className="size-5" />}
                        onClick={onItemClick}
                        compact={compact}
                        nested
                    />
                </NavGroup>
                <NavItem
                    href={adminPages.Surveys.href}
                    label={adminPages.Surveys.label}
                    icon={<Tally3 className="size-5" />}
                    onClick={onItemClick}
                    compact={compact}
                />
            </NavSection>
            <NavSection label="Sustavi" compact={compact}>
                <NavItem
                    href={adminPages.Automations.href}
                    label={adminPages.Automations.label}
                    icon={<Lightning className="size-5" />}
                    onClick={onItemClick}
                    compact={compact}
                />
                <NavGroup
                    label="Održavanje"
                    icon={<File className="size-5" />}
                    forceOpen={includesSelectedPath(pathname, [
                        adminPages.Sensors.href,
                        adminPages.Cache.href,
                        adminPages.AiAnalytics.href,
                    ])}
                    compact={compact}
                >
                    <NavItem
                        href={adminPages.Sensors.href}
                        label={adminPages.Sensors.label}
                        icon={<File className="size-5" />}
                        onClick={onItemClick}
                        compact={compact}
                        nested
                    />
                    <NavItem
                        href={adminPages.Cache.href}
                        label={adminPages.Cache.label}
                        icon={<File className="size-5" />}
                        onClick={onItemClick}
                        compact={compact}
                        nested
                    />
                    <NavItem
                        href={adminPages.AiAnalytics.href}
                        label={adminPages.AiAnalytics.label}
                        icon={<AI className="size-5" />}
                        onClick={onItemClick}
                        compact={compact}
                        nested
                    />
                </NavGroup>
            </NavSection>
            <NavSection label="Postavke" compact={compact}>
                <NavItem
                    href={adminPages.Settings.href}
                    label={adminPages.Settings.label}
                    icon={<Settings className="size-5" />}
                    onClick={onItemClick}
                    compact={compact}
                />
            </NavSection>
        </div>
    );
}
