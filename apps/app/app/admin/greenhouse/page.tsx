import type { PlantSortData } from '@gredice/client';
import {
    getAllRaisedBeds,
    getEntitiesFormatted,
    getOperations,
    getPreviousPlantStatusChangedAtForUpdate,
    getRaisedBedPlantOccupancy,
    isRaisedBedPlantInGreenhouse,
    type RaisedBedPlantOccupancy,
} from '@gredice/storage';
import { Button } from '@gredice/ui/Button';
import { Card, CardHeader, CardOverflow } from '@gredice/ui/Card';
import { Chip, type ColorPaletteProp } from '@gredice/ui/Chip';
import { GamePlantStatusIcon } from '@gredice/ui/GameIcons';
import { LocalDateTime } from '@gredice/ui/LocalDateTime';
import { PlantOrSortImage } from '@gredice/ui/plants';
import { Row } from '@gredice/ui/Row';
import { RaisedBedLabel, RaisedBedPlantingFacts } from '@gredice/ui/raisedBeds';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import Link from 'next/link';
import { ListSearch } from '../../../components/admin/ListSearch';
import { fieldStatusChangeNotifiesCustomer } from '../../../components/raised-beds/fieldStatusNotification';
import { SelectedPlantingOperationControl } from '../../../components/raised-beds/SelectedPlantingOperationControl';
import { SelectedPlantingStatusControl } from '../../../components/raised-beds/SelectedPlantingStatusControl';
import { getSelectedPlantingStatusControl } from '../../../components/raised-beds/selectedPlantingStatusControls';
import { TableFilter } from '../../../components/shared/filters';
import { NoDataPlaceholder } from '../../../components/shared/placeholders/NoDataPlaceholder';
import { auth } from '../../../lib/auth/auth';
import { type ListSearchParams, listValue } from '../../../lib/utils/listQuery';
import { KnownPages } from '../../../src/KnownPages';
import { SEEDLING_TRANSPLANTING_OPERATION_ENTITY_ID } from './constants';
import {
    filterGreenhouseBeds,
    greenhousePlantNames,
} from './greenhouseFilters';
import { isOperationInActivePlantCycle } from './operationMatching';
import { SeedlingTransplantingQuickAction } from './SeedlingTransplantingQuickAction';
import { SproutedDateQuickAction } from './SproutedDateQuickAction';
import { formatSproutedDate } from './sproutedDateInput';

export const dynamic = 'force-dynamic';

const statusLabels: Record<string, string> = {
    new: 'Novo',
    planned: 'Planirano',
    pendingVerification: 'Čeka verifikaciju',
    sowed: 'Sijano',
    sprouted: 'Proklijalo',
};

type RaisedBed = Awaited<ReturnType<typeof getAllRaisedBeds>>[number];
type RaisedBedField = RaisedBed['fields'][number];
type GreenhouseRaisedBed = Omit<RaisedBed, 'fields'> & {
    fields: RaisedBedPlantOccupancy[];
};

function compareRaisedBeds(
    left: GreenhouseRaisedBed,
    right: GreenhouseRaisedBed,
) {
    const leftLabel = left.physicalId ?? left.name ?? left.id.toString();
    const rightLabel = right.physicalId ?? right.name ?? right.id.toString();

    return leftLabel.localeCompare(rightLabel, 'hr-HR', {
        numeric: true,
        sensitivity: 'base',
    });
}

function getStatusColor(status?: string | null): ColorPaletteProp {
    switch (status) {
        case 'planned':
            return 'info';
        case 'pendingVerification':
            return 'warning';
        case 'sowed':
            return 'primary';
        case 'sprouted':
            return 'success';
        default:
            return 'neutral';
    }
}

function getSproutedDateMinimum(
    field: RaisedBedField,
    activePlantCycle: RaisedBedField['plantCycles'][number],
) {
    const previousStatusChangedAt = getPreviousPlantStatusChangedAtForUpdate({
        currentStatus: field.plantStatus,
        latestStatusChangedAt: field.plantStatusChangedAt,
        nextStatus: 'sprouted',
        statusChanges: activePlantCycle.statusChanges,
    });

    return previousStatusChangedAt &&
        previousStatusChangedAt > activePlantCycle.startedAt
        ? previousStatusChangedAt
        : activePlantCycle.startedAt;
}

function localCalendarDayIndex(date: Date) {
    const millisecondsPerDay = 24 * 60 * 60 * 1000;

    return (
        Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) /
        millisecondsPerDay
    );
}

function formatDayCount(days: number) {
    return days === 1 ? '1 dan' : `${days} dana`;
}

function daysBetweenDates(startDate: Date, endDate: Date) {
    const difference =
        localCalendarDayIndex(endDate) - localCalendarDayIndex(startDate);

    return Math.max(0, difference);
}

function sowingDateCell(
    sowDate: Date | undefined,
    sproutedDate: Date | undefined,
    today: Date,
) {
    if (!sowDate) {
        return <span className="text-muted-foreground">-</span>;
    }

    const targetDate = sproutedDate ?? today;
    const dayCount = daysBetweenDates(sowDate, targetDate);
    const label = sproutedDate
        ? `${formatDayCount(dayCount)} do klijanja`
        : `${formatDayCount(dayCount)} do danas`;

    return (
        <div className="space-y-0.5">
            <LocalDateTime time={false}>{sowDate}</LocalDateTime>
            <div className="text-xs tabular-nums text-muted-foreground">
                {label}
            </div>
        </div>
    );
}

function getGreenhouseRaisedBeds(
    raisedBeds: RaisedBed[],
): GreenhouseRaisedBed[] {
    return raisedBeds
        .map((raisedBed) => ({
            ...raisedBed,
            fields: getRaisedBedPlantOccupancy(raisedBed)
                .filter(isRaisedBedPlantInGreenhouse)
                .sort(
                    (left, right) => left.positionIndex - right.positionIndex,
                ),
        }))
        .filter((raisedBed) => raisedBed.fields.length > 0)
        .sort(compareRaisedBeds);
}

async function getTransplantingOperationIdsByFieldId(
    raisedBeds: GreenhouseRaisedBed[],
) {
    const fieldsById = new Map(
        raisedBeds.flatMap((raisedBed) =>
            raisedBed.fields.flatMap((plant) =>
                plant.legacyField
                    ? [[plant.legacyField.id, plant.legacyField] as const]
                    : [],
            ),
        ),
    );
    const operations = (
        await Promise.all(
            raisedBeds.map((raisedBed) => {
                if (
                    !raisedBed.accountId ||
                    !raisedBed.fields.some((plant) => plant.legacyField)
                ) {
                    return Promise.resolve([]);
                }

                return getOperations(
                    raisedBed.accountId,
                    raisedBed.gardenId ?? undefined,
                    raisedBed.id,
                    raisedBed.fields.flatMap((plant) =>
                        plant.legacyField ? [plant.legacyField.id] : [],
                    ),
                );
            }),
        )
    ).flat();
    const operationIdsByFieldId = new Map<number, number>();

    for (const operation of operations) {
        const field =
            operation.raisedBedFieldId != null
                ? fieldsById.get(operation.raisedBedFieldId)
                : undefined;

        if (
            field &&
            operation.entityTypeName === 'operation' &&
            operation.entityId === SEEDLING_TRANSPLANTING_OPERATION_ENTITY_ID &&
            isOperationInActivePlantCycle(operation, field) &&
            !operationIdsByFieldId.has(field.id)
        ) {
            operationIdsByFieldId.set(field.id, operation.id);
        }
    }

    return operationIdsByFieldId;
}

export default async function GreenhousePage({
    searchParams,
}: {
    searchParams: Promise<ListSearchParams>;
}) {
    await auth(['admin']);

    const [raisedBeds, plantSorts] = await Promise.all([
        getAllRaisedBeds(),
        getEntitiesFormatted<PlantSortData>('plantSort'),
    ]);
    const plantSortById = new Map(
        (plantSorts ?? []).map((plantSort) => [plantSort.id, plantSort]),
    );
    const greenhouseRaisedBeds = getGreenhouseRaisedBeds(raisedBeds);

    if (greenhouseRaisedBeds.length === 0) {
        return (
            <NoDataPlaceholder>
                Nema biljaka koje su trenutno u stakleniku.
            </NoDataPlaceholder>
        );
    }

    const params = await searchParams;
    const { visibleBeds, plantingCount } = filterGreenhouseBeds(
        greenhouseRaisedBeds,
        plantSortById,
        listValue(params.q),
        listValue(params.status),
    );
    const transplantingOperationIdsByFieldId =
        await getTransplantingOperationIdsByFieldId(visibleBeds);
    const today = new Date();

    return (
        <Stack spacing={3}>
            <div className="flex flex-wrap items-center gap-2">
                <ListSearch placeholder="Biljka ili sorta" />
                <TableFilter
                    filters={[
                        {
                            key: 'status',
                            label: 'Faza rasta',
                            options: [
                                { value: 'all', label: 'Sve faze' },
                                ...Object.entries(statusLabels).map(
                                    ([value, label]) => ({ value, label }),
                                ),
                            ],
                        },
                    ]}
                />
                <Chip size="sm">Sadnji: {plantingCount}</Chip>
            </div>
            {!visibleBeds.length && (
                <Stack spacing={2} className="items-center py-4">
                    <NoDataPlaceholder>
                        Nema sadnji koje odgovaraju odabiru.
                    </NoDataPlaceholder>
                    <Button
                        variant="outlined"
                        size="sm"
                        href={KnownPages.Greenhouse}
                    >
                        Prikaži sve gredice
                    </Button>
                </Stack>
            )}
            {visibleBeds.map((raisedBed) => (
                <Card key={raisedBed.id}>
                    <CardHeader>
                        <Row
                            spacing={2}
                            className="flex-wrap items-center justify-between gap-y-2"
                        >
                            <Link
                                href={KnownPages.RaisedBed(raisedBed.id)}
                                className="rounded-md outline-hidden hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                            >
                                <RaisedBedLabel
                                    name={raisedBed.name}
                                    physicalId={raisedBed.physicalId}
                                    size="compact"
                                />
                            </Link>
                            <Chip size="sm">
                                Sadnji: {raisedBed.fields.length}
                            </Chip>
                        </Row>
                    </CardHeader>
                    <CardOverflow>
                        <ul className="divide-y">
                            {raisedBed.fields.map((field) => {
                                const plantSort = plantSortById.get(
                                    field.plantSortId,
                                );
                                const { name: plantName, variety } =
                                    greenhousePlantNames(
                                        plantSort,
                                        field.plantSortId,
                                    );
                                const scheduledDate = !field.plantSowDate
                                    ? field.plantScheduledDate
                                    : undefined;
                                const statusControl =
                                    getSelectedPlantingStatusControl(
                                        field.planting,
                                    );
                                const activePlantCycle =
                                    field.legacyField?.plantCycles.find(
                                        (plantCycle) => plantCycle.active,
                                    );

                                return (
                                    <li
                                        key={`${raisedBed.id}-${field.key}`}
                                        className="px-3 py-3 transition-colors hover:bg-muted/40 sm:px-4"
                                    >
                                        <div className="flex min-w-0 flex-col gap-3 xl:flex-row xl:items-start xl:justify-between">
                                            <div className="flex min-w-0 flex-1 items-start gap-3">
                                                <div className="relative size-10 shrink-0 overflow-hidden rounded-md border bg-muted/30">
                                                    <PlantOrSortImage
                                                        plantSort={plantSort}
                                                        alt={plantName}
                                                        fill
                                                        className="object-contain"
                                                        sizes="40px"
                                                    />
                                                </div>
                                                <Stack
                                                    spacing={1}
                                                    className="min-w-0 flex-1"
                                                >
                                                    <div className="flex min-w-0 items-center gap-2">
                                                        <Typography
                                                            level="body2"
                                                            component="h3"
                                                            semiBold
                                                            className="min-w-0 wrap-anywhere"
                                                        >
                                                            {plantName}
                                                        </Typography>
                                                        <Chip
                                                            color={getStatusColor(
                                                                field.plantStatus,
                                                            )}
                                                            size="sm"
                                                            startDecorator={
                                                                <GamePlantStatusIcon
                                                                    status={
                                                                        field.plantStatus
                                                                    }
                                                                    className="size-5 shrink-0"
                                                                    aria-hidden
                                                                />
                                                            }
                                                        >
                                                            {statusLabels[
                                                                field.plantStatus ??
                                                                    ''
                                                            ] ??
                                                                field.plantStatus ??
                                                                'Nepoznato'}
                                                        </Chip>
                                                    </div>
                                                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                                                        {variety && (
                                                            <Typography
                                                                level="body2"
                                                                className="min-w-0 wrap-anywhere text-muted-foreground"
                                                            >
                                                                {variety}
                                                            </Typography>
                                                        )}
                                                        <Chip
                                                            size="sm"
                                                            variant="outlined"
                                                        >
                                                            {field
                                                                .positionNumbers
                                                                .length === 1
                                                                ? 'Polje'
                                                                : 'Polja'}{' '}
                                                            {field.positionNumbers.join(
                                                                ', ',
                                                            )}
                                                        </Chip>
                                                    </div>
                                                    <RaisedBedPlantingFacts
                                                        {...field.planting}
                                                    />
                                                </Stack>
                                            </div>
                                            <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-3 xl:min-w-[28rem] xl:justify-items-end xl:text-right">
                                                <div className="min-w-0 space-y-1">
                                                    <Typography
                                                        level="body3"
                                                        semiBold
                                                        className="text-muted-foreground"
                                                    >
                                                        {scheduledDate
                                                            ? 'Planirano sijanje'
                                                            : 'Sijano'}
                                                    </Typography>
                                                    {scheduledDate ? (
                                                        <LocalDateTime
                                                            time={false}
                                                        >
                                                            {scheduledDate}
                                                        </LocalDateTime>
                                                    ) : (
                                                        sowingDateCell(
                                                            field.plantSowDate,
                                                            field.plantGrowthDate,
                                                            today,
                                                        )
                                                    )}
                                                </div>
                                                <div className="min-w-0 space-y-1">
                                                    <Typography
                                                        level="body3"
                                                        semiBold
                                                        className="text-muted-foreground"
                                                    >
                                                        Proklijalo
                                                    </Typography>
                                                    {activePlantCycle &&
                                                    field.legacyField ? (
                                                        <SproutedDateQuickAction
                                                            raisedBedId={
                                                                raisedBed.id
                                                            }
                                                            positionIndex={
                                                                field.positionIndex
                                                            }
                                                            expectedPlantCycleEventId={
                                                                activePlantCycle.plantPlaceEventId
                                                            }
                                                            expectedPlantCycleVersionEventId={
                                                                activePlantCycle.endedEventId
                                                            }
                                                            expectedPlantSortId={
                                                                field.plantSortId
                                                            }
                                                            minimumDate={getSproutedDateMinimum(
                                                                field.legacyField,
                                                                activePlantCycle,
                                                            )}
                                                            sproutedDate={
                                                                field.plantGrowthDate ??
                                                                null
                                                            }
                                                            notifiesCustomer={
                                                                Boolean(
                                                                    raisedBed.accountId,
                                                                ) &&
                                                                fieldStatusChangeNotifiesCustomer(
                                                                    field.plantStatus,
                                                                    'sprouted',
                                                                )
                                                            }
                                                        />
                                                    ) : statusControl?.options.some(
                                                          (option) =>
                                                              option.value ===
                                                              'sprouted',
                                                      ) ? (
                                                        <SelectedPlantingStatusControl
                                                            control={
                                                                statusControl
                                                            }
                                                            initialStatus="sprouted"
                                                            label={
                                                                field.plantGrowthDate
                                                                    ? formatSproutedDate(
                                                                          field.plantGrowthDate,
                                                                      )
                                                                    : 'Datum klijanja'
                                                            }
                                                        />
                                                    ) : field.plantGrowthDate ? (
                                                        <LocalDateTime
                                                            time={false}
                                                        >
                                                            {
                                                                field.plantGrowthDate
                                                            }
                                                        </LocalDateTime>
                                                    ) : (
                                                        '-'
                                                    )}
                                                </div>
                                                <div className="min-w-0 space-y-1">
                                                    <Typography
                                                        level="body3"
                                                        semiBold
                                                        className="text-muted-foreground"
                                                    >
                                                        Presađivanje
                                                    </Typography>
                                                    <div className="flex min-w-0 xl:justify-end">
                                                        {field.legacyField &&
                                                        field.plantStatus ===
                                                            'sprouted' &&
                                                        raisedBed.accountId ? (
                                                            <SeedlingTransplantingQuickAction
                                                                raisedBedId={
                                                                    raisedBed.id
                                                                }
                                                                positionIndex={
                                                                    field.positionIndex
                                                                }
                                                                existingOperationId={
                                                                    transplantingOperationIdsByFieldId.get(
                                                                        field
                                                                            .legacyField
                                                                            .id,
                                                                    ) ?? null
                                                                }
                                                            />
                                                        ) : field.planting
                                                              ?.selectedTask &&
                                                          field.plantStatus ===
                                                              'sprouted' ? (
                                                            <SelectedPlantingOperationControl
                                                                identity={
                                                                    field
                                                                        .planting
                                                                        .selectedTask
                                                                        .identity
                                                                }
                                                                label="Presađivanje"
                                                                options={[
                                                                    {
                                                                        value: String(
                                                                            SEEDLING_TRANSPLANTING_OPERATION_ENTITY_ID,
                                                                        ),
                                                                        label: 'Presađivanje presadnica',
                                                                    },
                                                                ]}
                                                            />
                                                        ) : (
                                                            <span className="text-sm text-muted-foreground">
                                                                -
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    </li>
                                );
                            })}
                        </ul>
                    </CardOverflow>
                </Card>
            ))}
        </Stack>
    );
}
