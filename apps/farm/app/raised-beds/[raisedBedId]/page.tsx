import {
    type RaisedBedObservationTarget,
    resolveRaisedBedAddons,
} from '@gredice/js/operations';
import { buildRaisedBedPlantingReadModels } from '@gredice/js/plants';
import {
    type EntityStandardized,
    getAppliedRaisedBedOperations,
    getApprovalRequests,
    getEntitiesFormatted,
    getFarmUserRaisedBeds,
    getRaisedBedPhotoPreviews,
    getRaisedBedPlantOccupancy,
    isRaisedBedPlantInGreenhouse,
    type RaisedBedPlantOccupancy,
} from '@gredice/storage';
import { AuthProtectedSection, SignedOut } from '@gredice/ui/auth/server';
import { Button } from '@gredice/ui/Button';
import { Info, LayoutGrid } from '@gredice/ui/icons';
import { PlantOrSortImage } from '@gredice/ui/plants';
import {
    RaisedBedPlantingFacts,
    RaisedBedPlantingsReadOnly,
} from '@gredice/ui/raisedBeds';
import { notFound } from 'next/navigation';
import LoginDialog from '../../../components/auth/LoginDialog';
import { FarmPage } from '../../../components/FarmPage';
import { auth } from '../../../lib/auth/auth';
import { KnownPages } from '../../../src/KnownPages';
import { getFarmScheduleOperations } from '../../schedule/scheduleData';
import { FARM_SCHEDULE_TIME_ZONE } from '../../schedule/scheduleShared';
import { BedDisclosure } from '../BedDisclosure';
import { PlantStatus } from '../PlantStatus';
import {
    type BedSearchParams,
    bedFilters,
    getPlantPreview,
    positionLabel,
} from '../plantPresentation';
import { getActiveBedTasks } from '../plantTasks';
import {
    getPhysicalPositionOffset,
    getPlantDetailsPositionIndex,
    getRaisedBedPositionIndexesDescending,
} from '../raisedBedPositionOrder';
import { PlantStateRequestForm } from './PlantStateRequestForm';
import {
    getPendingPlantStateRequestStatus,
    getSelectedPlantStateRequestIdentity,
} from './plantStatusRequests';
import { RaisedBedDetailHeader } from './RaisedBedDetailHeader';
import { RaisedBedFieldSelector } from './RaisedBedFieldSelector';
import { RaisedBedObservationForm } from './RaisedBedObservationForm';
import { RaisedBedTasks } from './RaisedBedTasks';

export const dynamic = 'force-dynamic';

const dateFormat = new Intl.DateTimeFormat('hr-HR', {
    timeZone: FARM_SCHEDULE_TIME_ZONE,
    dateStyle: 'medium',
});

function getObservationTarget(
    raisedBedId: number,
    plant: RaisedBedPlantOccupancy,
): RaisedBedObservationTarget | undefined {
    if (plant.planting?.lifecycleVersionEventId) {
        return {
            kind: 'planting',
            raisedBedId,
            plantingId: plant.planting.id,
            expectedLifecycleVersionEventId:
                plant.planting.lifecycleVersionEventId,
            expectedPlantSortId: plant.plantSortId,
        };
    }
    const cycle = plant.legacyField?.plantCycles.find((cycle) => cycle.active);
    if (!cycle) return;
    return {
        kind: 'field',
        raisedBedId,
        positionIndex: plant.positionIndex,
        plantCycleEventId: cycle.plantPlaceEventId,
        expectedPlantSortId: plant.plantSortId,
    };
}

async function RaisedBedDetailPageContent({
    raisedBedId,
    params,
}: {
    raisedBedId: number;
    params: BedSearchParams;
}) {
    const { userId } = await auth(['farmer', 'admin']);
    const [raisedBeds, plantSorts, pendingRequests] = await Promise.all([
        getFarmUserRaisedBeds(userId),
        getEntitiesFormatted<EntityStandardized>('plantSort'),
        getApprovalRequests({ status: 'pending' }),
    ]);
    const raisedBed = raisedBeds.find((item) => item.id === raisedBedId);
    if (!raisedBed) notFound();

    const [appliedOperations, operationDefinitions, photoPreviews, operations] =
        await Promise.all([
            raisedBed.accountId && !params.plant
                ? getAppliedRaisedBedOperations(
                      raisedBed.accountId,
                      raisedBedId,
                  )
                : [],
            getEntitiesFormatted<EntityStandardized>('operation'),
            getRaisedBedPhotoPreviews([raisedBedId], 20),
            raisedBed.status === 'abandoned'
                ? []
                : getFarmScheduleOperations(userId).catch(() => null),
        ]);
    const sorts = new Map(plantSorts?.map((sort) => [sort.id, sort]));
    const offset = getPhysicalPositionOffset(raisedBed, raisedBeds);
    const plants = getRaisedBedPlantOccupancy(raisedBed).map((plant) => {
        const preview = getPlantPreview(
            plant,
            sorts.get(plant.plantSortId),
            isRaisedBedPlantInGreenhouse(plant),
            offset,
        );
        return {
            plant,
            target: getObservationTarget(raisedBedId, plant),
            preview: {
                ...preview,
                requestedStatus: getPendingPlantStateRequestStatus(
                    pendingRequests,
                    raisedBedId,
                    plant,
                ),
                sowDate: plant.plantSowDate
                    ? dateFormat.format(new Date(plant.plantSowDate))
                    : undefined,
                plantCount: plant.planting?.plantCount,
            },
        };
    });
    const observationPlants = plants.flatMap(({ preview, target }) =>
        target
            ? [
                  {
                      label: `${positionLabel(preview.positionNumbers)} · ${preview.name}`,
                      target,
                  },
              ]
            : [],
    );
    const recorded = raisedBed.fields.map(
        (field) => field.positionIndex + 1 + offset,
    );
    const occupied = new Set(
        plants.flatMap((item) => item.preview.positionNumbers),
    );
    const requested =
        typeof params.fields === 'string'
            ? params.fields
                  .split(',')
                  .map(Number)
                  .filter(
                      (position) =>
                          recorded.includes(position) || occupied.has(position),
                  )
            : [];
    const filters = bedFilters(params);
    const fromGreenhouse = params.from === 'greenhouse';
    const listUrl = fromGreenhouse
        ? KnownPages.Greenhouse
        : KnownPages.RaisedBeds;
    const backHref = Object.keys(filters).length
        ? `${listUrl}?${new URLSearchParams(filters)}`
        : listUrl;
    const bedLabel = `Gredica ${raisedBed.physicalId ?? raisedBed.id}`;
    const imageUrls = photoPreviews[0]?.imageUrls ?? [];
    const disabled = raisedBed.status === 'abandoned';
    const selected = plants.find((p) => p.preview.key === params.plant);

    const tasks = disabled
        ? []
        : getActiveBedTasks(
              operations ?? [],
              raisedBedId,
              operationDefinitions ?? [],
              plants,
              selected?.preview.key,
          );
    const tasksError = !operations && (
        <p role="status" className="farm-empty">
            Raspored zadataka nije dostupan.
        </p>
    );
    if (params.plant) {
        const fields = requested.length
            ? requested
            : (selected?.preview.positionNumbers ?? []);
        const bedUrl = `${KnownPages.RaisedBed(raisedBedId)}?${new URLSearchParams({ ...(!fromGreenhouse ? filters : {}), fields: fields.join(',') })}`;
        const header = (
            <RaisedBedDetailHeader
                bedLabel={bedLabel}
                imageUrls={imageUrls}
                title={
                    selected?.preview.inGreenhouse
                        ? 'Sadnja u stakleniku'
                        : 'Detalji sadnje'
                }
                backHref={
                    fromGreenhouse || filters.view === 'requests'
                        ? backHref
                        : bedUrl
                }
                backLabel={
                    fromGreenhouse
                        ? 'Povratak u staklenik'
                        : filters.view === 'requests'
                          ? 'Povratak na zahtjeve'
                          : 'Povratak na gredicu'
                }
            />
        );
        if (!selected) {
            return (
                <div className="mx-auto max-w-2xl space-y-4">
                    {header}
                    <p role="alert" className="farm-empty">
                        Sadnja je promijenjena ili uklonjena.
                    </p>
                    <Button
                        href={bedUrl}
                        size="lg"
                        className="w-full rounded-xl"
                    >
                        {bedLabel}
                    </Button>
                </div>
            );
        }
        const { plant, target, preview } = selected;
        const identity = getSelectedPlantStateRequestIdentity(plant);
        const dates = [
            {
                label: 'Početak sadnje',
                value:
                    plant.planting?.lifecycleStartedAt ??
                    plant.legacyField?.createdAt,
            },
            { label: 'Planirano', value: plant.plantScheduledDate },
            { label: 'Posijano', value: plant.plantSowDate },
            { label: 'Proklijalo', value: plant.plantGrowthDate },
            { label: 'Spremno', value: plant.plantReadyDate },
            { label: 'Ubrano', value: plant.plantHarvestedDate },
            { label: 'Uginulo', value: plant.plantDeadDate },
            { label: 'Uklonjeno', value: plant.plantRemovedDate },
        ];
        return (
            <div className="mx-auto max-w-2xl space-y-4">
                {header}
                <div className="farm-panel flex items-center gap-3 p-3 sm:p-4">
                    <PlantOrSortImage
                        coverUrl={preview.coverUrl}
                        width={68}
                        height={68}
                        className="size-16 shrink-0 bg-transparent object-contain"
                        alt={preview.name}
                    />
                    <div className="min-w-0 space-y-1">
                        <p className="text-xs font-semibold text-primary">
                            {bedLabel} ·{' '}
                            {positionLabel(preview.positionNumbers)}
                        </p>
                        <h2 className="farm-section-title leading-tight [overflow-wrap:anywhere]">
                            {preview.name}
                        </h2>
                        <PlantStatus status={plant.plantStatus} />
                    </div>
                </div>
                <div className="space-y-2">
                    {target && (
                        <RaisedBedObservationForm
                            key={`observation-${preview.key}`}
                            raisedBedId={raisedBedId}
                            userId={userId}
                            plants={observationPlants}
                            initialTarget={target}
                            disabled={disabled}
                            bedLabel={bedLabel}
                        />
                    )}
                    {(preview.requestedStatus ||
                        (!disabled &&
                            (identity || target?.kind === 'field'))) && (
                        <PlantStateRequestForm
                            key={`request-${preview.key}-${preview.status}-${preview.requestedStatus}`}
                            raisedBedId={raisedBedId}
                            positionIndex={getPlantDetailsPositionIndex(plant)}
                            selectedIdentity={identity}
                            legacyTarget={
                                target?.kind === 'field' ? target : undefined
                            }
                            currentStatus={plant.plantStatus}
                            pendingRequestedStatus={preview.requestedStatus}
                            context={`${bedLabel} · ${positionLabel(preview.positionNumbers)} · ${preview.name}`}
                        />
                    )}
                </div>
                {tasksError}
                {operations &&
                    preview.inGreenhouse &&
                    !disabled &&
                    !tasks.some((task) => task.transplant) && (
                        <p className="flex items-center gap-2 rounded-xl bg-muted/50 p-3 text-xs text-primary">
                            <Info className="size-4 shrink-0" aria-hidden />
                            Nema zakazanog presađivanja.
                        </p>
                    )}
                <RaisedBedTasks tasks={tasks} title="Zadaci za ovu biljku" />
                <section className="space-y-2">
                    <h2 className="farm-section-title">Podaci o sadnji</h2>
                    <dl className="farm-list text-sm">
                        <div className="flex justify-between gap-3 p-3">
                            <dt className="text-muted-foreground">Lokacija</dt>
                            <dd className="font-medium">
                                {preview.inGreenhouse ? 'Staklenik' : bedLabel}
                            </dd>
                        </div>
                        {dates.map(
                            (date) =>
                                date.value && (
                                    <div
                                        key={date.label}
                                        className="flex justify-between gap-3 p-3"
                                    >
                                        <dt className="text-muted-foreground">
                                            {date.label}
                                        </dt>
                                        <dd className="font-medium">
                                            {dateFormat.format(
                                                new Date(date.value),
                                            )}
                                        </dd>
                                    </div>
                                ),
                        )}
                    </dl>
                    <RaisedBedPlantingFacts {...plant.planting} />
                </section>
                <Button
                    size="lg"
                    className="w-full rounded-xl bg-card text-sm"
                    variant="outlined"
                    href={bedUrl}
                    startDecorator={
                        <LayoutGrid className="size-4" aria-hidden />
                    }
                >
                    {bedLabel}
                </Button>
            </div>
        );
    }

    const positions = getRaisedBedPositionIndexesDescending(
        [...recorded, ...occupied].map((position) => position - 1),
    ).map((index) => index + 1);
    const addons = resolveRaisedBedAddons({
        raisedBedId,
        positionNumbers: [...new Set([...recorded, ...occupied])].map(
            (position) => position - offset,
        ),
        fields: raisedBed.fields,
        plantings: raisedBed.plantings,
        operations: appliedOperations,
        definitions: operationDefinitions ?? [],
    }).map((addon) => ({
        ...addon,
        positionNumbers: addon.positionNumbers.map(
            (position) => position + offset,
        ),
    }));
    const plantingItems = buildRaisedBedPlantingReadModels(
        raisedBed.plantings.filter((planting) => !planting.isActive),
    ).map((planting) => ({
        ...planting,
        positionNumbers: planting.positionNumbers.map(
            (position) => position + offset,
        ),
        plantName:
            sorts.get(planting.plantSortId)?.information?.name ??
            `Sorta #${planting.plantSortId}`,
    }));
    const taskPlant = plants.find(({ plant, preview }) =>
        params.plantingId
            ? plant.planting?.id === Number(params.plantingId)
            : params.sortId &&
              plant.plantSortId === Number(params.sortId) &&
              preview.positionNumbers.some((position) =>
                  requested.includes(position),
              ),
    );
    const initialPositions = taskPlant?.preview.positionNumbers ?? requested;
    return (
        <>
            <RaisedBedDetailHeader
                bedLabel={bedLabel}
                imageUrls={imageUrls}
                count={occupied.size}
                backHref={backHref}
                backLabel={
                    fromGreenhouse
                        ? 'Povratak u staklenik'
                        : 'Povratak na gredice'
                }
            />
            {(((params.plantingId || (params.sortId && params.fields)) &&
                !taskPlant) ||
                (params.fields && !requested.length)) && (
                <p role="alert" className="farm-empty">
                    Sadnja je promijenjena ili uklonjena.
                </p>
            )}
            <RaisedBedFieldSelector
                key={initialPositions.join(',')}
                raisedBedId={raisedBedId}
                positions={positions}
                recordedPositions={recorded}
                plants={plants.map((item) => item.preview)}
                initialPositions={initialPositions}
                filters={filters}
                addons={addons}
            >
                <RaisedBedObservationForm
                    raisedBedId={raisedBedId}
                    userId={userId}
                    plants={observationPlants}
                    disabled={disabled}
                    bedLabel={bedLabel}
                    wholeBed
                />
                {tasksError}
                <RaisedBedTasks tasks={tasks} title="Zadaci u gredici" />
            </RaisedBedFieldSelector>
            {plantingItems.length > 0 && (
                <BedDisclosure
                    title="Povijest sadnji"
                    count={plantingItems.length}
                >
                    <div className="border-t [&_ul]:border-0">
                        <RaisedBedPlantingsReadOnly items={plantingItems} />
                    </div>
                </BedDisclosure>
            )}
        </>
    );
}

export default async function RaisedBedDetailPage({
    params,
    searchParams,
}: {
    params: Promise<{ raisedBedId: string }>;
    searchParams: Promise<BedSearchParams>;
}) {
    const { raisedBedId } = await params;
    const parsedRaisedBedId = Number(raisedBedId);
    if (!Number.isSafeInteger(parsedRaisedBedId) || parsedRaisedBedId <= 0)
        notFound();
    const authFarmer = auth.bind(null, ['farmer', 'admin']);
    return (
        <FarmPage>
            <AuthProtectedSection auth={authFarmer}>
                <RaisedBedDetailPageContent
                    raisedBedId={parsedRaisedBedId}
                    params={await searchParams}
                />
            </AuthProtectedSection>
            <SignedOut auth={authFarmer}>
                <LoginDialog />
            </SignedOut>
        </FarmPage>
    );
}
