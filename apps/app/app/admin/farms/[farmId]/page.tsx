import { getFarm } from '@gredice/storage';
import { Breadcrumbs } from '@gredice/ui/Breadcrumbs';
import { Button } from '@gredice/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@gredice/ui/Card';
import { ExternalLink } from '@gredice/ui/icons';
import { Row } from '@gredice/ui/Row';
import { Stack } from '@gredice/ui/Stack';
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
import { auth } from '../../../../lib/auth/auth';
import { listHref, listValue } from '../../../../lib/utils/listQuery';
import { KnownPages } from '../../../../src/KnownPages';
import { parsePositiveIntegerRouteParam } from '../../../../src/routeParams';
import { FarmSlackChannelForm } from './FarmSlackChannelForm';
import { FarmSnowAccumulationForm } from './FarmSnowAccumulationForm';
import { FarmUsersCard } from './FarmUsersCard';

export const dynamic = 'force-dynamic';

export default async function FarmPage({
    params,
    searchParams,
}: PageProps<'/admin/farms/[farmId]'>) {
    await auth(['admin']);
    const farmId = parsePositiveIntegerRouteParam((await params).farmId);
    if (!farmId || farmId > 2147483647) notFound();
    const from = listValue((await searchParams).from);

    const farm = await getFarm(farmId);

    if (!farm) {
        notFound();
    }
    const propertyItems: EntityDetailsPropertyListItem[] = [
        { id: 'id', label: 'ID farme', value: farm.id, mono: true },
        { id: 'name', label: 'Naziv', value: farm.name },
        { id: 'latitude', label: 'Latitude', value: farm.latitude },
        { id: 'longitude', label: 'Longitude', value: farm.longitude },
        {
            id: 'slack-channel',
            label: 'Slack kanal',
            value: farm.slackChannelId ?? '-',
        },
        { id: 'snow', label: 'Snijeg', value: `${farm.snowAccumulation} cm` },
        {
            id: 'created-at',
            label: 'Datum kreiranja',
            value: farm.createdAt,
        },
        {
            id: 'updated-at',
            label: 'Datum ažuriranja',
            value: farm.updatedAt,
        },
        { id: 'deleted', label: 'Obrisana', value: farm.isDeleted },
    ];
    const propertiesPanel = (
        <EntityDetailsPropertiesPanel>
            <EntityDetailsPanelCard title="Detalji">
                <EntityDetailsPropertyList items={propertyItems} />
            </EntityDetailsPanelCard>
            <Suspense fallback={null}>
                <RelatedKnowledge path={KnownPages.Farm(farm.id)} />
            </Suspense>
        </EntityDetailsPropertiesPanel>
    );

    return (
        <EntityDetailsPropertiesProvider>
            <Stack spacing={8}>
                <AdminPageTitle title={farm.name} />
                <AdminPageHeader
                    breadcrumbs={
                        <Breadcrumbs
                            items={[
                                {
                                    label: (
                                        <AdminBreadcrumbLevelSelector
                                            currentHref={listHref(
                                                KnownPages.Farms,
                                                { from },
                                            )}
                                        />
                                    ),
                                },
                                { label: farm.name },
                            ]}
                        />
                    }
                    actions={
                        <Row className="items-center" spacing={2}>
                            <Button
                                href={`https://vrt.gredice.com/farme/${farm.id}`}
                                target="_blank"
                                rel="noreferrer"
                                startDecorator={
                                    <ExternalLink className="size-4 shrink-0" />
                                }
                            >
                                Stranica farme
                            </Button>
                            <EntityDetailsPropertiesToggle />
                        </Row>
                    }
                    heading={farm.name}
                />
                <EntityDetailsPropertiesLayout
                    properties={propertiesPanel}
                    recordTitle={farm.name}
                    recordStatus={farm.isDeleted ? 'Obrisana' : 'Aktivna'}
                >
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        <Card>
                            <CardHeader>
                                <CardTitle>Slack kanal</CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-2">
                                <FarmSlackChannelForm
                                    farmId={farmId}
                                    slackChannelId={farm.slackChannelId}
                                />
                                <p className="text-sm text-muted-foreground">
                                    Koristimo ovaj kanal za administrativne
                                    obavijesti o promjenama radnji na farmi.
                                </p>
                            </CardContent>
                        </Card>
                        <Card>
                            <CardHeader>
                                <CardTitle>Snijeg</CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-2">
                                <FarmSnowAccumulationForm
                                    farmId={farmId}
                                    snowAccumulation={farm.snowAccumulation}
                                />
                                <p className="text-sm text-muted-foreground">
                                    Trenutna količina snijega na farmi.
                                    Automatski se ažurira svakih sat vremena.
                                </p>
                            </CardContent>
                        </Card>
                        <FarmUsersCard farmId={farmId} />
                    </div>
                </EntityDetailsPropertiesLayout>
            </Stack>
        </EntityDetailsPropertiesProvider>
    );
}
