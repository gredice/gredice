import type {
    PublicGardenRaisedBed,
    RaisedBedFieldWithEvents,
    RaisedBedPlantingWithFields,
} from '@gredice/storage';

type SceneField = PublicGardenRaisedBed['fields'][number];
type SceneCycle = SceneField['plantCycles'][number];

export function serializePublicWeedState(
    state: PublicGardenRaisedBed['weedState'],
) {
    if (!state) return null;
    const { level, source, observedAt, updatedAt, eventId } = state;
    return { level, source, observedAt, updatedAt, eventId };
}

// Both the current field and its history can carry staff IDs, free text,
// photos and purchase details. Only copy the public lifecycle fields.
function publicPlantState(plant: SceneField | SceneCycle) {
    return {
        active: plant.active,
        plantStatus: plant.plantStatus,
        plantStatusEventId: plant.plantStatusEventId,
        plantSortId: plant.plantSortId,
        plantScheduledDate: plant.plantScheduledDate,
        sowingLocation: plant.sowingLocation,
        plantSowDate: plant.plantSowDate,
        plantGrowthDate: plant.plantGrowthDate,
        plantReadyDate: plant.plantReadyDate,
        plantDeadDate: plant.plantDeadDate,
        plantHarvestedDate: plant.plantHarvestedDate,
        plantRemovedDate: plant.plantRemovedDate,
        stoppedDate: plant.stoppedDate,
        toBeRemoved: plant.toBeRemoved,
        blockedAt: plant.blockedAt,
        blockedEventId: plant.blockedEventId,
        blockReasonCode: plant.blockReasonCode,
        blockReasonLabel: plant.blockReasonLabel,
    };
}

export type PublicRaisedBedFieldPlantCycle = Pick<
    SceneCycle,
    | keyof ReturnType<typeof publicPlantState>
    | 'aggregateId'
    | 'positionIndex'
    | 'plantPlaceEventId'
    | 'eventIds'
    | 'startedAt'
    | 'endedAt'
    | 'endedEventId'
    | 'statusChanges'
>;

function serializePublicPlantCycle(
    cycle: SceneCycle,
): PublicRaisedBedFieldPlantCycle {
    return {
        aggregateId: cycle.aggregateId,
        positionIndex: cycle.positionIndex,
        plantPlaceEventId: cycle.plantPlaceEventId,
        eventIds: cycle.eventIds,
        startedAt: cycle.startedAt,
        endedAt: cycle.endedAt,
        endedEventId: cycle.endedEventId,
        statusChanges: cycle.statusChanges,
        ...publicPlantState(cycle),
    };
}

export function serializePublicRaisedBedField(field: SceneField) {
    return {
        id: field.id,
        raisedBedId: field.raisedBedId,
        positionIndex: field.positionIndex,
        createdAt: field.createdAt,
        updatedAt: field.updatedAt,
        isDeleted: field.isDeleted,
        plantStatusChangedAt: field.plantStatusChangedAt,
        weedState: serializePublicWeedState(field.weedState),
        plantCycles: field.plantCycles.map(serializePublicPlantCycle),
        ...publicPlantState(field),
    };
}

export type PublicRaisedBedField = ReturnType<
    typeof serializePublicRaisedBedField
>;

type GardenRaisedBedPlantingSource = Pick<
    RaisedBedPlantingWithFields,
    | 'anchorPositionIndex'
    | 'configurationSource'
    | 'id'
    | 'isActive'
    | 'layoutKey'
    | 'layoutVersion'
    | 'lifecycleStatus'
    | 'lifecycleStartedAt'
    | 'lifecycleStoppedAt'
    | 'lifecycleVersionEventId'
    | 'maxSeedingDistanceCm'
    | 'minSeedingDistanceCm'
    | 'optimalSeedingDistanceCm'
    | 'plantCount'
    | 'plantSortId'
    | 'plantsPerAxis'
    | 'selectedSeedingDistanceCm'
    | 'spanColumns'
    | 'spanRows'
> & {
    selectedTask: RaisedBedPlantingWithFields['selectedTask'];
    memberships: Array<
        Pick<
            RaisedBedPlantingWithFields['memberships'][number],
            'isAnchor' | 'raisedBedFieldId' | 'relativeColumn' | 'relativeRow'
        > & {
            raisedBedField: Pick<
                RaisedBedPlantingWithFields['memberships'][number]['raisedBedField'],
                'positionIndex'
            >;
        }
    >;
};

export type GardenRaisedBedPlanting = Omit<
    GardenRaisedBedPlantingSource,
    'memberships' | 'selectedTask'
> & {
    memberships: Array<
        Omit<
            GardenRaisedBedPlantingSource['memberships'][number],
            'raisedBedField'
        > & {
            positionIndex: number;
        }
    >;
    selectedTask: {
        status: NonNullable<
            RaisedBedPlantingWithFields['selectedTask']
        >['status'];
        scheduledDate: string | null;
        sowingLocation: NonNullable<
            RaisedBedPlantingWithFields['selectedTask']
        >['sowingLocation'];
        block: null | {
            reasonCode: string;
            reasonLabel: string;
            note?: string;
            images?: string[];
            blockedAt: Date;
        };
        completion: null | {
            completedAt: Date;
            images: string[];
            notes?: string;
            status: 'pendingVerification' | 'sowed';
        };
        verification: null | { verifiedAt: Date };
        cancellation: null | {
            cancelledAt: Date;
            reason: string;
        };
    } | null;
};

function serializeGardenSelectedTask(
    task: RaisedBedPlantingWithFields['selectedTask'],
): GardenRaisedBedPlanting['selectedTask'] {
    if (!task) {
        return null;
    }
    return {
        status: task.status,
        scheduledDate: task.scheduledDate,
        sowingLocation: task.sowingLocation,
        block: task.block
            ? {
                  reasonCode: task.block.reasonCode,
                  reasonLabel: task.block.reasonLabel,
                  ...(task.block.note ? { note: task.block.note } : {}),
                  ...(task.block.images ? { images: task.block.images } : {}),
                  blockedAt: task.block.blockedAt,
              }
            : null,
        completion: task.completion
            ? {
                  completedAt: task.completion.completedAt,
                  images: task.completion.images,
                  ...(task.completion.notes
                      ? { notes: task.completion.notes }
                      : {}),
                  status: task.completion.status,
              }
            : null,
        verification: task.verification
            ? { verifiedAt: task.verification.verifiedAt }
            : null,
        cancellation: task.cancellation
            ? {
                  cancelledAt: task.cancellation.cancelledAt,
                  reason: task.cancellation.reason,
              }
            : null,
    };
}

function serializeGardenRaisedBedPlanting(
    planting: GardenRaisedBedPlantingSource,
): GardenRaisedBedPlanting {
    return {
        id: planting.id,
        plantSortId: planting.plantSortId,
        anchorPositionIndex: planting.anchorPositionIndex,
        minSeedingDistanceCm: planting.minSeedingDistanceCm,
        optimalSeedingDistanceCm: planting.optimalSeedingDistanceCm,
        maxSeedingDistanceCm: planting.maxSeedingDistanceCm,
        selectedSeedingDistanceCm: planting.selectedSeedingDistanceCm,
        plantsPerAxis: planting.plantsPerAxis,
        plantCount: planting.plantCount,
        layoutKey: planting.layoutKey,
        spanRows: planting.spanRows,
        spanColumns: planting.spanColumns,
        layoutVersion: planting.layoutVersion,
        configurationSource: planting.configurationSource,
        isActive: planting.isActive,
        lifecycleStartedAt: planting.lifecycleStartedAt,
        lifecycleStoppedAt: planting.lifecycleStoppedAt,
        lifecycleVersionEventId: planting.lifecycleVersionEventId,
        lifecycleStatus: planting.lifecycleStatus,
        selectedTask: serializeGardenSelectedTask(planting.selectedTask),
        memberships: planting.memberships.map((membership) => ({
            raisedBedFieldId: membership.raisedBedFieldId,
            relativeRow: membership.relativeRow,
            relativeColumn: membership.relativeColumn,
            isAnchor: membership.isAnchor,
            positionIndex: membership.raisedBedField.positionIndex,
        })),
    };
}

/**
 * Authenticated Garden reads expose an allowlisted domain projection. Storage
 * row timestamps are intentionally omitted: lifecycleStartedAt is the crop's
 * event-derived start, while row createdAt is only projection audit metadata.
 */
export function serializeRaisedBedPlantingsForGardenView(
    plantings: GardenRaisedBedPlantingSource[],
    options: { publicView?: boolean } = {},
) {
    return options.publicView
        ? {}
        : { plantings: plantings.map(serializeGardenRaisedBedPlanting) };
}

export function countPublicGardenActivePlants(
    raisedBeds: Array<{ fields: RaisedBedFieldWithEvents[] }>,
): number {
    return raisedBeds.reduce(
        (total, raisedBed) =>
            total +
            raisedBed.fields.filter(
                (field) =>
                    field.active && typeof field.plantSortId === 'number',
            ).length,
        0,
    );
}
