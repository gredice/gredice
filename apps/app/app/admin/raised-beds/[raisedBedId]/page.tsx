import {
    isRaisedBedAbandoned,
    RAISED_BED_ABANDONED_ACTIONS_DISABLED_MESSAGE,
    RAISED_BED_ABANDONED_DUE_TO_INACTIVITY_MESSAGE,
} from '@gredice/js/raisedBeds';
import { getRaisedBed } from '@gredice/storage';
import { Alert } from '@gredice/ui/Alert';
import { Breadcrumbs } from '@gredice/ui/Breadcrumbs';
import { Card, CardHeader, CardOverflow, CardTitle } from '@gredice/ui/Card';
import { Warning } from '@gredice/ui/icons';
import { Row } from '@gredice/ui/Row';
import { Skeleton } from '@gredice/ui/Skeleton';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import {
    EntityDetailsPanelCard,
    EntityDetailsPropertiesLayout,
    EntityDetailsPropertiesPanel,
    EntityDetailsPropertiesProvider,
    EntityDetailsPropertiesToggle,
    EntityDetailsPropertyList,
    type EntityDetailsPropertyListItem,
} from '../../../../components/admin/details';
import { AdminPageHeader } from '../../../../components/admin/navigation';
import { AdminBreadcrumbLevelSelector } from '../../../../components/admin/navigation/AdminBreadcrumbLevelSelector';
import { AdminPageTitle } from '../../../../components/admin/navigation/AdminPageTitle';
import { RelatedKnowledge } from '../../../../components/admin/RelatedKnowledge';
import { NotificationsTableCard } from '../../../../components/notifications/NotificationsTableCard';
import { RaisedBedEventsTable } from '../../../../components/raised-beds/RaisedBedEventsTable';
import { RaisedBedFieldsTable } from '../../../../components/raised-beds/RaisedBedFieldsTable';
import {
    bedListQuery,
    raisedBedNavigation,
} from '../../../../components/raised-beds/raisedBedNavigation';
import { auth } from '../../../../lib/auth/auth';
import { listHref } from '../../../../lib/utils/listQuery';
import { KnownPages } from '../../../../src/KnownPages';
import { parsePositiveIntegerRouteParam } from '../../../../src/routeParams';
import { OperationsTableCard } from './OperationsTableCard';
import { RaisedBedActionsMenu } from './RaisedBedActionsMenu';
import { RaisedBedGallery } from './RaisedBedGallery';
import { RaisedBedPhysicalIdInput } from './RaisedBedPhysicalIdInput';
import { RaisedBedSections } from './RaisedBedSections';
import { RaisedBedStatusDisplayItems } from './RaisedBedStatusItems';
import { RaisedBedStatusSelect } from './RaisedBedStatusSelect';
import { RaisedBedWeedStateSelect } from './RaisedBedWeedStateSelect';

export const dynamic = 'force-dynamic';

export default async function RaisedBedPage({
    params,
    searchParams,
}: {
    params: Promise<{ raisedBedId: string }>;
    searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
    const { raisedBedId: raisedBedIdParam } = await params;
    const resolvedSearchParams = await searchParams;
    const raisedBedId = parsePositiveIntegerRouteParam(raisedBedIdParam);
    if (raisedBedId === null) {
        notFound();
    }

    await auth(['admin']);
    const raisedBed = await getRaisedBed(raisedBedId);
    if (!raisedBed) {
        notFound();
    }
    const raisedBedTitle =
        raisedBed.name || `Gredica ${raisedBed.physicalId ?? raisedBed.id}`;
    const isAbandoned = isRaisedBedAbandoned(raisedBed.status);
    const showAccountHistory = Boolean(
        raisedBed.accountId && raisedBed.gardenId,
    );
    const list = bedListQuery(resolvedSearchParams);
    const { section, history } = raisedBedNavigation(
        raisedBed.id,
        resolvedSearchParams,
        showAccountHistory,
    );
    const propertyItems: EntityDetailsPropertyListItem[] = [
        { id: 'id', label: 'ID', value: raisedBed.id, mono: true },
        { id: 'name', label: 'Naziv', value: raisedBed.name },
        {
            id: 'created-at',
            label: 'Datum kreiranja',
            value: raisedBed.createdAt,
        },
    ];
    const propertiesPanel = (
        <EntityDetailsPropertiesPanel>
            <EntityDetailsPanelCard title="Detalji">
                <EntityDetailsPropertyList items={propertyItems} />
            </EntityDetailsPanelCard>
            <EntityDetailsPanelCard title="Uređivanje">
                <Stack spacing={4} className="px-4 pb-4">
                    <RaisedBedPhysicalIdInput
                        raisedBedId={raisedBed.id}
                        physicalId={raisedBed.physicalId}
                    />
                    <RaisedBedStatusSelect
                        raisedBedId={raisedBed.id}
                        status={raisedBed.status}
                    />
                    <RaisedBedWeedStateSelect
                        raisedBedId={raisedBed.id}
                        level={raisedBed.weedState?.level ?? 'none'}
                    />
                </Stack>
            </EntityDetailsPanelCard>
            <Suspense fallback={null}>
                <RelatedKnowledge path={KnownPages.RaisedBed(raisedBed.id)} />
            </Suspense>
        </EntityDetailsPropertiesPanel>
    );

    return (
        <EntityDetailsPropertiesProvider>
            <Stack spacing={8}>
                <AdminPageTitle title={raisedBedTitle} />
                <AdminPageHeader
                    breadcrumbs={
                        <Breadcrumbs
                            items={[
                                {
                                    label: (
                                        <AdminBreadcrumbLevelSelector
                                            currentHref={listHref(
                                                KnownPages.RaisedBeds,
                                                list,
                                            )}
                                        />
                                    ),
                                },
                                { label: 'Računi', href: KnownPages.Accounts },
                                {
                                    label: raisedBed.accountId ?? 'Nepoznato',
                                    href: raisedBed.accountId
                                        ? KnownPages.Account(
                                              raisedBed.accountId,
                                          )
                                        : undefined,
                                },
                                {
                                    label: 'Vrtovi',
                                    href: KnownPages.Gardens,
                                },
                                {
                                    label: raisedBed.gardenId ?? 'Nepoznato',
                                    href: raisedBed.gardenId
                                        ? KnownPages.Garden(raisedBed.gardenId)
                                        : undefined,
                                },
                                { label: raisedBed?.id },
                            ]}
                        />
                    }
                    actions={
                        <Row className="items-center" spacing={2}>
                            <RaisedBedActionsMenu
                                accountId={raisedBed.accountId}
                                gardenId={raisedBed.gardenId}
                                raisedBedName={raisedBedTitle}
                                status={raisedBed.status}
                                targetRaisedBedId={raisedBed.id}
                            />
                            <EntityDetailsPropertiesToggle />
                        </Row>
                    }
                    heading={`Gredica ${raisedBed.physicalId || `#${raisedBed.id}`}`}
                />
                <EntityDetailsPropertiesLayout properties={propertiesPanel}>
                    <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                            <Typography
                                level="body1"
                                semiBold
                                className="break-words"
                            >
                                {raisedBedTitle}
                            </Typography>
                            <Typography
                                level="body2"
                                className="text-muted-foreground"
                            >
                                {RaisedBedStatusDisplayItems.find(
                                    ({ value }) => value === raisedBed.status,
                                )?.label ?? raisedBed.status}
                            </Typography>
                        </div>
                        <Suspense
                            fallback={
                                raisedBed.latestPhotoOperation ? (
                                    <Skeleton className="h-16 w-[92px] shrink-0" />
                                ) : null
                            }
                        >
                            <RaisedBedGallery raisedBed={raisedBed} />
                        </Suspense>
                    </div>
                    {isAbandoned && (
                        <Alert
                            color="warning"
                            startDecorator={
                                <Warning className="size-4 shrink-0" />
                            }
                        >
                            <Stack spacing={1}>
                                <Typography level="body2" semiBold>
                                    {
                                        RAISED_BED_ABANDONED_DUE_TO_INACTIVITY_MESSAGE
                                    }
                                </Typography>
                                <Typography level="body3">
                                    {
                                        RAISED_BED_ABANDONED_ACTIONS_DISABLED_MESSAGE
                                    }
                                </Typography>
                            </Stack>
                        </Alert>
                    )}
                    <RaisedBedSections
                        list={list}
                        active={section}
                        raisedBedId={raisedBed.id}
                        showAccountHistory={showAccountHistory}
                    />
                    {section === 'fields' && (
                        <Card
                            id="raised-bed-fields"
                            className="min-w-0 overflow-hidden"
                        >
                            <CardHeader>
                                <CardTitle>Polja</CardTitle>
                            </CardHeader>
                            <CardOverflow className="mt-0 min-w-0 overflow-hidden">
                                <Suspense
                                    fallback={
                                        <Skeleton className="h-80 w-full" />
                                    }
                                >
                                    <RaisedBedFieldsTable
                                        raisedBed={raisedBed}
                                    />
                                </Suspense>
                            </CardOverflow>
                        </Card>
                    )}
                    {section === 'operations' &&
                        raisedBed.accountId &&
                        raisedBed.gardenId && (
                            <Suspense fallback={<Skeleton className="h-96" />}>
                                <OperationsTableCard
                                    history={history}
                                    accountId={raisedBed.accountId}
                                    gardenId={raisedBed.gardenId}
                                    isRaisedBedAbandoned={isAbandoned}
                                    raisedBed={raisedBed}
                                />
                            </Suspense>
                        )}
                    {section === 'notifications' &&
                        raisedBed.accountId &&
                        raisedBed.gardenId && (
                            <Suspense fallback={<Skeleton className="h-96" />}>
                                <NotificationsTableCard
                                    history={history}
                                    accountId={raisedBed.accountId}
                                    gardenId={raisedBed.gardenId}
                                    raisedBedId={raisedBed.id}
                                    raisedBedPhysicalId={raisedBed.physicalId}
                                />
                            </Suspense>
                        )}
                    {section === 'events' && (
                        <Card>
                            <CardHeader>
                                <CardTitle id="raised-bed-events">
                                    Događaji
                                </CardTitle>
                            </CardHeader>
                            <Suspense fallback={<Skeleton className="h-48" />}>
                                <RaisedBedEventsTable
                                    history={history}
                                    raisedBed={raisedBed}
                                    searchParams={resolvedSearchParams}
                                />
                            </Suspense>
                        </Card>
                    )}
                </EntityDetailsPropertiesLayout>
            </Stack>
        </EntityDetailsPropertiesProvider>
    );
}
