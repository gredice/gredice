'use client';

import { getTimeZoneDateKey } from '@gredice/storage/timezoneUtils';
import { Button } from '@gredice/ui/Button';
import { Chip } from '@gredice/ui/Chip';
import { Input } from '@gredice/ui/Input';
import {
    AI,
    Bank,
    Calendar,
    Cloud,
    Euro,
    Fence,
    File,
    Graph,
    Hammer,
    Inbox,
    Lightning,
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
} from '@gredice/ui/icons';
import { RaisedBedIcon } from '@gredice/ui/RaisedBedIcon';
import { Row } from '@gredice/ui/Row';
import { SelectItems } from '@gredice/ui/SelectItems';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import type { Route } from 'next';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState, useTransition } from 'react';
import { formatAiCostEur } from '../../../src/ai/aiAnalyticsCost';
import {
    type DashboardQuickActionBadgeCounts,
    type DashboardQuickActionOption,
    getDashboardQuickActionBadge,
} from '../../../src/dashboardQuickActions';
import { KnownPages } from '../../../src/KnownPages';
import { EntityTypeIcon } from '../directories/EntityTypeIcon';
import { AdminLinkPending } from '../navigation/AdminLinkPending';
import { AdminPageHeader } from '../navigation/AdminPageHeader';
import { ActiveUsersCard } from './ActiveUsersCard';
import type { getAnalyticsData } from './actions';
import { DashboardSection } from './DashboardSection';
import { DashboardStatTile } from './DashboardStatTile';
import { formatDashboardNumber } from './dashboardFormat';
import type { OperationsDurationData } from './OperationsDurationCard';
import { OperationsWeekCard } from './OperationsWeekCard';
import { RecordsOverviewCard } from './RecordsOverviewCard';
import { RegistrationsWeekCard } from './RegistrationsWeekCard';
import type { SunflowersDailyData } from './SunflowersDailyCard';
import { SunflowersWeekCard } from './SunflowersWeekCard';

type AnalyticsData = Awaited<ReturnType<typeof getAnalyticsData>>;

function quickActionIcon(quickAction: { href: string; icon?: string | null }) {
    if (quickAction.icon) {
        return <EntityTypeIcon icon={quickAction.icon} className="size-4" />;
    }

    switch (quickAction.href) {
        case KnownPages.Accounts:
            return <Bank className="size-4" />;
        case KnownPages.Achievements:
        case KnownPages.Sunflowers:
            return <Success className="size-4" />;
        case KnownPages.AiAnalytics:
            return <AI className="size-4" />;
        case KnownPages.Approvals:
        case KnownPages.CommunicationInbox:
            return <Inbox className="size-4" />;
        case KnownPages.Automations:
            return <Lightning className="size-4" />;
        case KnownPages.CommunicationEmails:
            return <Mail className="size-4" />;
        case KnownPages.DeliveryRequests:
        case KnownPages.DeliverySlots:
            return <Truck className="size-4" />;
        case KnownPages.FarmerPayouts:
        case KnownPages.FarmerPrices:
        case KnownPages.Transactions:
            return <Euro className="size-4" />;
        case KnownPages.Farms:
            return <MapIcon className="size-4" />;
        case KnownPages.Gardens:
            return <Fence className="size-4" />;
        case KnownPages.Inventory:
        case KnownPages.SowingStatistics:
            return <Tally3 className="size-4" />;
        case KnownPages.DeliveryRequestStatistics:
            return <Graph className="size-4" />;
        case KnownPages.Notifications:
        case KnownPages.SocialPublishing:
            return <Megaphone className="size-4" />;
        case KnownPages.Occasions:
        case KnownPages.Schedule:
            return <Calendar className="size-4" />;
        case KnownPages.RaisedBeds:
            return <RaisedBedIcon className="size-4" physicalId={null} />;
        case KnownPages.Greenhouse:
            return <Sprout className="size-4" />;
        case KnownPages.Operations:
            return <Hammer className="size-4" />;
        case KnownPages.Settings:
            return <Settings className="size-4" />;
        case KnownPages.ShoppingCarts:
            return <ShoppingCart className="size-4" />;
        case KnownPages.Users:
            return <User className="size-4" />;
        case KnownPages.Weather:
            return <Cloud className="size-4" />;
        case KnownPages.Feedback:
            return <SmileHappy className="size-4" />;
        default:
            return <File className="size-4" />;
    }
}

export function AdminDashboardClient({
    initialAnalyticsData,
    initialEntitiesData,
    initialQuickActions,
    initialQuickActionBadgeCounts,
    initialPeriod = '7',
    initialOperationsDurationData,
    initialRegistrations,
    initialAiData,
    initialSunflowersData,
    initialFrom,
    initialTo,
}: {
    initialAnalyticsData: AnalyticsData['analytics'];
    initialQuickActions: DashboardQuickActionOption[];
    initialQuickActionBadgeCounts: DashboardQuickActionBadgeCounts;
    initialEntitiesData: AnalyticsData['entities'];
    initialPeriod?: string;
    initialOperationsDurationData: OperationsDurationData;
    initialRegistrations: AnalyticsData['registrationsDaily'];
    initialAiData: AnalyticsData['ai'];
    initialSunflowersData: SunflowersDailyData[];
    initialFrom?: string;
    initialTo?: string;
}) {
    const [selectedPeriod, setSelectedPeriod] = useState(initialPeriod);
    const [customFrom, setCustomFrom] = useState(initialFrom ?? '');
    const [customTo, setCustomTo] = useState(initialTo ?? '');
    const [isPending, startTransition] = useTransition();
    const router = useRouter();
    const pathname = usePathname();
    const searchParams = useSearchParams();

    useEffect(() => {
        setSelectedPeriod(initialPeriod);
        setCustomFrom(initialFrom ?? '');
        setCustomTo(initialTo ?? '');
    }, [initialFrom, initialPeriod, initialTo]);

    const baseSearchParams = useMemo(() => {
        const params = new URLSearchParams(searchParams?.toString() ?? '');
        params.delete('period');
        params.delete('from');
        params.delete('to');
        return params;
    }, [searchParams]);

    const periodOptions = [
        { value: '1', label: 'Danas' },
        { value: '7', label: '7 dana' },
        { value: '30', label: '30 dana' },
        { value: 'custom', label: 'Odabir datuma' },
    ];

    const handlePeriodChange = (value: string) => {
        setSelectedPeriod(value);

        if (value === 'custom') {
            const today = getTimeZoneDateKey(new Date(), 'Europe/Zagreb');
            const nextFrom = customFrom || today;
            const nextTo = customTo || today;
            setCustomFrom(nextFrom);
            setCustomTo(nextTo);
            startTransition(() => {
                const params = new URLSearchParams(baseSearchParams);
                params.set('period', 'custom');
                params.set('from', nextFrom);
                params.set('to', nextTo);
                const nextUrl = `${pathname}?${params.toString()}`;
                router.replace(nextUrl as Route);
            });
            return;
        }

        startTransition(() => {
            const params = new URLSearchParams(baseSearchParams);
            params.set('period', value);
            const nextUrl = `${pathname}?${params.toString()}`;
            router.replace(nextUrl as Route);
        });
    };

    const isCustomRangeInvalid =
        selectedPeriod === 'custom' &&
        !!customFrom &&
        !!customTo &&
        customFrom > customTo;

    const handleCustomRangeApply = () => {
        if (!customFrom || !customTo || isCustomRangeInvalid) {
            return;
        }

        startTransition(() => {
            const params = new URLSearchParams(baseSearchParams);
            params.set('period', 'custom');
            params.set('from', customFrom);
            params.set('to', customTo);
            const nextUrl = `${pathname}?${params.toString()}`;
            router.replace(nextUrl as Route);
        });
    };

    const {
        users: usersCount,
        accounts: accountsCount,
        gardens: gardensCount,
        blocks: blocksCount,
        events: eventsCount,
        farms: farmsCount,
        raisedBeds: raisedBedsCount,
        transactions: transactionsCount,
        deliveryRequests: deliveryRequestsCount,
        activeUsers,
        created,
    } = initialAnalyticsData;
    // The series contains one bucket per calendar date, including zero days.
    const start = initialRegistrations.at(0)?.date;
    const end = initialRegistrations.at(-1)?.date;
    const period = start && end ? `${start}..${end}` : undefined;
    const periodSelect = (
        <SelectItems
            value={selectedPeriod}
            onValueChange={(value) => handlePeriodChange(value || '7')}
            items={periodOptions}
            className="w-32"
            placeholder="Odaberi period"
            aria-label="Odaberi period"
            disabled={isPending}
        />
    );
    const aiAverageTokensDetail =
        initialAiData.count > 0
            ? `Prosječno ${formatDashboardNumber(Math.round(initialAiData.totalTokens / initialAiData.count))} po analizi`
            : undefined;
    const aiAverageCostDetail =
        initialAiData.count > 0
            ? `Prosječno ${formatAiCostEur(initialAiData.totalCostEur / initialAiData.count)} po analizi`
            : undefined;

    return (
        <Stack spacing={6}>
            <AdminPageHeader
                actions={
                    <fieldset
                        aria-label="Period nadzorne ploče"
                        className="m-0 flex min-w-0 flex-wrap items-end justify-end gap-2 border-0 p-0"
                    >
                        {selectedPeriod === 'custom' ? (
                            <>
                                <Input
                                    type="date"
                                    value={customFrom}
                                    onChange={(event) =>
                                        setCustomFrom(event.target.value)
                                    }
                                    label="Od"
                                    className="w-36"
                                    disabled={isPending}
                                />
                                <Input
                                    type="date"
                                    value={customTo}
                                    onChange={(event) =>
                                        setCustomTo(event.target.value)
                                    }
                                    label="Do"
                                    className="w-36"
                                    disabled={isPending}
                                />
                                <Button
                                    size="sm"
                                    onClick={handleCustomRangeApply}
                                    disabled={
                                        !customFrom ||
                                        !customTo ||
                                        isCustomRangeInvalid ||
                                        isPending
                                    }
                                >
                                    Primijeni
                                </Button>
                            </>
                        ) : null}
                        {periodSelect}
                        {selectedPeriod === 'custom' && isCustomRangeInvalid ? (
                            <Typography
                                level="body3"
                                className="w-full text-right text-destructive"
                            >
                                Datum početka mora biti prije datuma kraja.
                            </Typography>
                        ) : null}
                    </fieldset>
                }
            />
            <Row spacing={2} className="flex-wrap">
                {initialQuickActions.map((quickAction) => {
                    const badge = getDashboardQuickActionBadge(
                        quickAction,
                        initialQuickActionBadgeCounts,
                    );

                    return (
                        <Link
                            key={quickAction.id}
                            href={
                                quickAction.href === KnownPages.CmsPages &&
                                badge
                                    ? `${KnownPages.CmsPages}?state=in-review`
                                    : quickAction.href
                            }
                            prefetch={false}
                            className="relative inline-flex rounded-full hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                        >
                            <Chip startDecorator={quickActionIcon(quickAction)}>
                                {quickAction.label}
                                {badge != null && badge > 0 ? (
                                    <span className="ml-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold leading-none text-primary-foreground">
                                        {badge}
                                    </span>
                                ) : null}
                            </Chip>
                            <AdminLinkPending />
                        </Link>
                    );
                })}
            </Row>
            <DashboardSection title="Računi i korisnici" busy={isPending}>
                <Stack spacing={2}>
                    <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
                        <DashboardStatTile
                            label="Računi"
                            value={accountsCount}
                            created={created.accounts}
                            period={period}
                            href={KnownPages.Accounts}
                        />
                        <DashboardStatTile
                            label="Korisnici"
                            value={usersCount}
                            created={created.users}
                            period={period}
                            href={KnownPages.Users}
                        />
                        <div className="col-span-2">
                            <ActiveUsersCard
                                daily={activeUsers.daily}
                                weekly={activeUsers.weekly}
                                monthly={activeUsers.monthly}
                                users={usersCount}
                            />
                        </div>
                    </div>
                </Stack>
            </DashboardSection>
            <DashboardSection title="Vrtovi" busy={isPending}>
                <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
                    <DashboardStatTile
                        label="Farme"
                        value={farmsCount}
                        created={created.farms}
                        period={period}
                        href={KnownPages.Farms}
                    />
                    <DashboardStatTile
                        label="Vrtovi"
                        value={gardensCount}
                        created={created.gardens}
                        period={period}
                        href={KnownPages.Gardens}
                    />
                    <DashboardStatTile
                        label="Blokovi"
                        value={blocksCount}
                        created={created.blocks}
                        period={period}
                        detail={
                            gardensCount > 0
                                ? `Prosječno ${formatDashboardNumber(blocksCount / gardensCount)} po vrtu`
                                : undefined
                        }
                    />
                    <DashboardStatTile
                        label="Gredice"
                        value={raisedBedsCount}
                        created={created.raisedBeds}
                        period={period}
                        href={KnownPages.RaisedBeds}
                        allStatuses
                    />
                </div>
            </DashboardSection>
            <div className="grid gap-6 xl:grid-cols-2">
                <DashboardSection title="Ostalo" busy={isPending}>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                        <DashboardStatTile
                            label="Događaji"
                            value={eventsCount}
                            created={created.events}
                            period={period}
                        />
                        <DashboardStatTile
                            label="Transakcije"
                            value={transactionsCount}
                            created={created.transactions}
                            period={period}
                            href={KnownPages.Transactions}
                        />
                        <DashboardStatTile
                            label="Zahtjevi za dostavu"
                            value={deliveryRequestsCount}
                            created={created.deliveryRequests}
                            period={period}
                            href={KnownPages.DeliveryRequests}
                            allStatuses
                        />
                    </div>
                </DashboardSection>
                <DashboardSection title="AI" busy={isPending}>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                        <DashboardStatTile
                            label="AI analize"
                            value={initialAiData.count}
                        />
                        <DashboardStatTile
                            label="Ukupno tokena"
                            value={initialAiData.totalTokens}
                            detail={aiAverageTokensDetail}
                        />
                        <DashboardStatTile
                            label="Trošak"
                            value={formatAiCostEur(initialAiData.totalCostEur)}
                            detail={aiAverageCostDetail}
                        />
                    </div>
                </DashboardSection>
            </div>
            <DashboardSection title="Statistika" busy={isPending}>
                <div className="grid gap-2 md:grid-cols-2 2xl:grid-cols-4">
                    <RegistrationsWeekCard
                        registrations={initialRegistrations}
                    />
                    <OperationsWeekCard data={initialOperationsDurationData} />
                    <SunflowersWeekCard data={initialSunflowersData} />
                    <RecordsOverviewCard entities={initialEntitiesData} />
                </div>
            </DashboardSection>
        </Stack>
    );
}
