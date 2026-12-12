import type {
    EntityStandardized,
    OperationStatus,
    RaisedBedPlantingWithFields,
} from '@gredice/storage';
import { getTaskImage } from './schedule/scheduleEntry';
import {
    buildGreenhouseTransplantingOperationLabel,
    getScheduleOperationCrop,
    SEEDLING_TRANSPLANTING_OPERATION_ENTITY_ID,
} from './schedule/scheduleOperationPresentation';
import {
    getScheduleOperationCompletionRequirements,
    type ScheduleOperationCompletionRequirements,
} from './schedule/scheduleOperationRequirements';
import { buildFarmScheduleSelectedPlantingLabel } from './schedule/schedulePlantingPresentation';
import {
    compareScheduleDates,
    getFieldPhysicalPositionIndex,
    getOperationDurationMinutes,
    getScheduleRaisedBedKey,
    getScheduleTaskAgeIndicator,
    isGroupedHarvestScheduleOperation,
    isGroupedWateringScheduleOperation,
    isScheduleDatePast,
    PLANTING_TASK_DURATION_MINUTES,
    type ScheduleTaskAgeIndicator,
} from './schedule/scheduleShared';
import {
    getScheduleOperationTaskAssignment,
    getSchedulePlantingTaskAssignment,
    type ScheduleTaskAssignment,
} from './schedule/scheduleTaskAssignment';
import type { ScheduleTaskBlockerTarget } from './schedule/scheduleTaskBlocker';
import {
    getSchedulePlantingTaskIdentity,
    type SchedulePlantingTaskIdentity,
} from './schedule/scheduleTaskIdentity';
import {
    getOperationTaskState,
    getPlantingTaskState,
    getScheduleTaskSummary,
    getSelectedPlantingTaskState,
    isActionableTaskState,
    type ScheduleTaskState,
} from './schedule/scheduleTaskState';

type DateInput = Date | string | null | undefined;

export type FarmTodaySource<T> =
    | { status: 'ready'; data: T }
    | { status: 'unavailable' };

export type FarmTodayFarmInput = {
    id: number;
    name: string;
};

export type FarmTodayPlantingInput = {
    active?: boolean;
    assignedUserId?: string | null;
    assignedUserIds?: string[];
    blockedAt?: DateInput;
    blockReasonLabel?: string | null;
    id: number;
    plantScheduledDate?: DateInput;
    plantSortId?: number | null;
    plantSowDate?: DateInput;
    plantStatus?: string | null;
    plantCycles?: readonly {
        active: boolean;
        endedEventId: number;
        plantPlaceEventId: number;
    }[];
    positionIndex: number;
    raisedBedId: number;
    sowingLocation?: 'direct' | 'greenhouse';
};

export type FarmTodayRaisedBedInput = {
    accountId?: string | null;
    farmId: number | null;
    fields: FarmTodayPlantingInput[];
    gardenId?: number | null;
    id: number;
    plantings?: FarmTodaySelectedPlantingInput[];
    physicalId?: string | null;
    status?: string | null;
};

export type FarmTodayOperationInput = {
    assignedUserId?: string | null;
    assignedUserIds?: string[];
    blockedAt?: DateInput;
    blockReasonLabel?: string | null;
    completedAt?: DateInput;
    entityId: number;
    farmId: number | null;
    id: number;
    plantingId?: number | null;
    requestNote?: string | null;
    raisedBedFieldId?: number | null;
    raisedBedId: number | null;
    scheduledDate?: DateInput;
    status: OperationStatus;
    taskVersionEventId?: number;
};

export type FarmTodayPlantingsSourceData = {
    raisedBeds: FarmTodayRaisedBedInput[];
    scheduledFields: FarmTodayPlantingInput[];
    scheduledSelectedPlantings?: Array<{
        planting: FarmTodaySelectedPlantingInput;
        raisedBedId: number;
    }>;
};

type FarmTodaySelectedPlantingTask = Pick<
    NonNullable<RaisedBedPlantingWithFields['selectedTask']>,
    | 'assignedUserIds'
    | 'block'
    | 'completion'
    | 'identity'
    | 'scheduledDate'
    | 'sowingLocation'
    | 'status'
>;

export type FarmTodaySelectedPlantingInput = Pick<
    RaisedBedPlantingWithFields,
    | 'configurationSource'
    | 'id'
    | 'plantCount'
    | 'plantSortId'
    | 'plantsPerAxis'
    | 'selectedSeedingDistanceCm'
    | 'spanColumns'
    | 'spanRows'
> & {
    memberships: readonly {
        isDeleted?: boolean;
        raisedBedField: {
            isDeleted?: boolean;
            positionIndex: number;
            raisedBedId: number;
        };
    }[];
    selectedTask: FarmTodaySelectedPlantingTask | null;
};

export type FarmTodayOperationsSourceData = {
    authorizationScope: 'farmMembership';
    pendingOperations: FarmTodayOperationInput[];
    pendingOperationsComplete: boolean;
    raisedBeds: FarmTodayRaisedBedInput[];
    raisedBedsComplete: boolean;
    scheduledOperations: FarmTodayOperationInput[];
    scheduledOperationsComplete: boolean;
};

export type FarmTodayDataIssue =
    | 'farmsUnavailable'
    | 'plantingsUnavailable'
    | 'operationsUnavailable'
    | 'scheduledOperationsUnavailable'
    | 'pendingOperationsUnavailable'
    | 'plantSortsUnavailable'
    | 'operationDefinitionsUnavailable'
    | 'plantSortMetadataMissing'
    | 'operationDefinitionMissing';

export type FarmTodayTaskAssignment = Exclude<ScheduleTaskAssignment, 'other'>;

export type FarmTodayTaskLocation =
    | {
          kind: 'farm';
          farmId: number;
          label: string;
      }
    | {
          kind: 'raisedBed' | 'greenhouse';
          farmId: number | null;
          groupKey: string;
          label: string;
          physicalId: string | null;
          positionIndex: number | null;
          positionNumber: number | null;
          raisedBedId: number;
      };

type FarmTodayTaskBase = {
    plantingId?: number;
    plantSortId?: number;
    imageUrl?: string | null;
    cropName?: string | null;
    requestNote?: string | null;
    fieldNumbers?: number[];
    ageIndicator: ScheduleTaskAgeIndicator | null;
    assignment: FarmTodayTaskAssignment;
    blocker?: {
        occurredAt: string | null;
        reason: string | null;
    };
    durationMinutes: number | null;
    href: string;
    key: string;
    label: string;
    location: FarmTodayTaskLocation;
    occurredAt: string | null;
    overdue: boolean;
    scheduledDate: string | null;
    state: ScheduleTaskState;
};

export type FarmTodayOperationTask = FarmTodayTaskBase & {
    actionTarget: Extract<
        ScheduleTaskBlockerTarget,
        { kind: 'operation' }
    > | null;
    completionConditions?: EntityStandardized['conditions'];
    kind: 'operation';
    operationGroup: 'harvest' | 'watering' | null;
    operationDefinitionAvailable: boolean;
    operationId: number;
    proofRequirements: ScheduleOperationCompletionRequirements;
};

export type FarmTodayPlantingTask = FarmTodayTaskBase & {
    actionTarget: Extract<
        ScheduleTaskBlockerTarget,
        { kind: 'planting' | 'selected' }
    > | null;
    fieldId?: number;
    kind: 'planting';
    plantSortId: number;
    proofRequirements: {
        images: 'none';
        notes: 'none';
    };
    raisedBedId: number;
};

export type FarmTodayTask = FarmTodayOperationTask | FarmTodayPlantingTask;

export type FarmTodayAttentionReason =
    | 'blocked'
    | 'canceled'
    | 'failed'
    | 'overdue'
    | 'pendingVerification'
    | 'unassigned';

export type FarmTodayAttentionItem = {
    reasons: FarmTodayAttentionReason[];
    task: FarmTodayTask;
};

export type FarmTodaySummary = {
    assignedToMe: number;
    completed: number;
    countsComplete: boolean;
    overdue: number;
    pendingVerification: number;
    remaining: number;
    remainingDuration: {
        complete: boolean;
        minutes: number;
    };
    unassigned: number;
};

export type FarmTodayWorkState =
    | 'allDone'
    | 'empty'
    | 'hasWork'
    | 'incomplete'
    | 'noAssignedWork';

type FarmTodayAvailableData = {
    farms?: FarmTodayFarmInput[];
    attentionItems: FarmTodayAttentionItem[];
    dataIssues: FarmTodayDataIssue[];
    dateKey: string;
    focusQueue: FarmTodayTask[];
    status: 'partial' | 'ready';
    summary: FarmTodaySummary;
    workState: FarmTodayWorkState;
};

export type FarmTodayData =
    | FarmTodayAvailableData
    | {
          dataIssues: [];
          dateKey: string;
          status: 'noFarm';
      }
    | {
          dataIssues: FarmTodayDataIssue[];
          dateKey: string;
          status: 'unavailable';
      };

export type ComposeFarmTodayDataInput = {
    dateKey: string;
    farms: FarmTodaySource<FarmTodayFarmInput[]>;
    operationDefinitions: FarmTodaySource<EntityStandardized[]>;
    operations: FarmTodaySource<FarmTodayOperationsSourceData>;
    plantings: FarmTodaySource<FarmTodayPlantingsSourceData>;
    plantSorts: FarmTodaySource<EntityStandardized[]>;
    referenceDate: Date;
    userId: string;
};

type CandidateBuildResult = {
    authorizedCandidateCount: number;
    tasks: FarmTodayTask[];
};

const dataIssueOrder: FarmTodayDataIssue[] = [
    'farmsUnavailable',
    'plantingsUnavailable',
    'operationsUnavailable',
    'scheduledOperationsUnavailable',
    'pendingOperationsUnavailable',
    'plantSortsUnavailable',
    'operationDefinitionsUnavailable',
    'plantSortMetadataMissing',
    'operationDefinitionMissing',
];

function orderedIssues(issues: Set<FarmTodayDataIssue>) {
    return dataIssueOrder.filter((issue) => issues.has(issue));
}

function toIsoString(value: DateInput) {
    if (!value) {
        return null;
    }

    const parsed = typeof value === 'string' ? new Date(value) : value;
    return Number.isFinite(parsed.getTime()) ? parsed.toISOString() : null;
}

function getRaisedBedLabel(raisedBed: FarmTodayRaisedBedInput) {
    return raisedBed.physicalId
        ? `Gr ${raisedBed.physicalId}`
        : `Gredica ${raisedBed.id}`;
}

function getPhysicalRaisedBedGroup(
    raisedBed: FarmTodayRaisedBedInput,
    relatedRaisedBeds: FarmTodayRaisedBedInput[],
) {
    if (!raisedBed.physicalId) return [raisedBed];
    return relatedRaisedBeds.filter(
        (candidate) =>
            candidate.accountId === raisedBed.accountId &&
            candidate.farmId === raisedBed.farmId &&
            candidate.gardenId === raisedBed.gardenId &&
            candidate.physicalId === raisedBed.physicalId,
    );
}

function getPlantingPositions(
    planting: FarmTodaySelectedPlantingInput,
    beds: FarmTodayRaisedBedInput[],
) {
    return planting.memberships
        .filter(
            ({ isDeleted, raisedBedField }) =>
                !isDeleted && !raisedBedField.isDeleted,
        )
        .map(({ raisedBedField }) =>
            getFieldPhysicalPositionIndex(raisedBedField, beds),
        )
        .sort((a, b) => a - b);
}

function getRaisedBedLocation({
    greenhouse,
    positionIndex,
    raisedBed,
    relatedRaisedBeds,
}: {
    greenhouse: boolean;
    positionIndex: number | null;
    raisedBed: FarmTodayRaisedBedInput;
    relatedRaisedBeds: FarmTodayRaisedBedInput[];
}): FarmTodayTaskLocation {
    const groupedRaisedBeds = getPhysicalRaisedBedGroup(
        raisedBed,
        relatedRaisedBeds,
    );
    const positionNumber =
        positionIndex === null
            ? null
            : getFieldPhysicalPositionIndex(
                  { positionIndex, raisedBedId: raisedBed.id },
                  groupedRaisedBeds,
              );
    const positionLabel =
        positionNumber === null ? '' : ` · pozicija ${positionNumber}`;
    const raisedBedLabel = `${getRaisedBedLabel(raisedBed)}${positionLabel}`;

    return {
        farmId: raisedBed.farmId,
        groupKey: getScheduleRaisedBedKey(raisedBed),
        kind: greenhouse ? 'greenhouse' : 'raisedBed',
        label: greenhouse ? `Staklenik · ${raisedBedLabel}` : raisedBedLabel,
        physicalId: raisedBed.physicalId ?? null,
        positionIndex,
        positionNumber,
        raisedBedId: raisedBed.id,
    };
}

function getOperationActionTarget(operation: FarmTodayOperationInput) {
    if (
        typeof operation.taskVersionEventId !== 'number' ||
        !Number.isSafeInteger(operation.taskVersionEventId) ||
        operation.taskVersionEventId < 0
    ) {
        return null;
    }

    return {
        expectedEntityId: operation.entityId,
        expectedTaskVersionEventId: operation.taskVersionEventId,
        kind: 'operation' as const,
        operationId: operation.id,
    };
}

function getPlantingActionTarget(
    field: FarmTodayPlantingInput,
): Extract<ScheduleTaskBlockerTarget, { kind: 'planting' }> | null {
    const identity: SchedulePlantingTaskIdentity | null =
        getSchedulePlantingTaskIdentity({
            plantCycles: field.plantCycles ?? [],
            plantSortId: field.plantSortId,
        });

    return identity
        ? {
              ...identity,
              kind: 'planting',
              positionIndex: field.positionIndex,
              raisedBedId: field.raisedBedId,
          }
        : null;
}

function buildTaskTiming(
    state: ScheduleTaskState,
    scheduledDate: DateInput,
    referenceDate: Date,
) {
    const overdue =
        state === 'actionable' &&
        isScheduleDatePast(scheduledDate, referenceDate);

    return {
        ageIndicator:
            state === 'actionable'
                ? getScheduleTaskAgeIndicator(scheduledDate, referenceDate)
                : null,
        overdue,
        scheduledDate: toIsoString(scheduledDate),
    };
}

function dedupeById<T extends { id: number }>(items: T[]) {
    return [...new Map(items.map((item) => [item.id, item])).values()];
}

function buildPlantingCandidates({
    activeFarmIds,
    issues,
    plantSorts,
    referenceDate,
    source,
    userId,
}: {
    activeFarmIds: Set<number>;
    issues: Set<FarmTodayDataIssue>;
    plantSorts: FarmTodaySource<EntityStandardized[]>;
    referenceDate: Date;
    source: FarmTodayPlantingsSourceData;
    userId: string;
}): CandidateBuildResult {
    const authorizedRaisedBeds = source.raisedBeds.filter(
        (raisedBed) =>
            typeof raisedBed.farmId === 'number' &&
            activeFarmIds.has(raisedBed.farmId),
    );
    const raisedBedById = new Map(
        authorizedRaisedBeds.map((raisedBed) => [raisedBed.id, raisedBed]),
    );
    const pendingFields = authorizedRaisedBeds
        .flatMap((raisedBed) => raisedBed.fields)
        .filter(
            (field) =>
                field.active !== false &&
                field.plantSortId &&
                getPlantingTaskState(field.plantStatus) ===
                    'pendingVerification',
        );
    const fields = dedupeById([...source.scheduledFields, ...pendingFields]);
    const pendingSelectedPlantings = authorizedRaisedBeds.flatMap((raisedBed) =>
        (raisedBed.plantings ?? [])
            .filter((planting) => {
                const task = planting.selectedTask;
                return (
                    planting.configurationSource === 'selected' &&
                    task !== null &&
                    getSelectedPlantingTaskState(task.status) ===
                        'pendingVerification'
                );
            })
            .map((planting) => ({ planting, raisedBedId: raisedBed.id })),
    );
    const selectedPlantings = [
        ...new Map(
            [
                ...(source.scheduledSelectedPlantings ?? []),
                ...pendingSelectedPlantings,
            ].map((entry) => [entry.planting.id, entry]),
        ).values(),
    ];
    const plantSortById =
        plantSorts.status === 'ready'
            ? new Map(
                  plantSorts.data.map((plantSort) => [plantSort.id, plantSort]),
              )
            : new Map<number, EntityStandardized>();
    const tasks: FarmTodayTask[] = [];
    let authorizedCandidateCount = 0;

    for (const field of fields) {
        const raisedBed = raisedBedById.get(field.raisedBedId);
        const state = getPlantingTaskState(field.plantStatus);
        if (!raisedBed || !field.plantSortId || !state) {
            continue;
        }
        if (raisedBed.status === 'abandoned' && isActionableTaskState(state)) {
            continue;
        }

        authorizedCandidateCount += 1;
        const assignment = getSchedulePlantingTaskAssignment(field, userId);
        if (assignment === 'other') {
            continue;
        }

        const plantSort = plantSortById.get(field.plantSortId);
        if (plantSorts.status === 'ready' && !plantSort) {
            issues.add('plantSortMetadataMissing');
        }
        const plantName = plantSort?.information?.name ?? 'Nepoznata biljka';
        const greenhouse = field.sowingLocation === 'greenhouse';

        tasks.push({
            ...buildTaskTiming(state, field.plantScheduledDate, referenceDate),
            actionTarget: getPlantingActionTarget(field),
            assignment,
            blocker:
                state === 'blocked'
                    ? {
                          occurredAt: toIsoString(field.blockedAt),
                          reason: field.blockReasonLabel?.trim() || null,
                      }
                    : undefined,
            durationMinutes: PLANTING_TASK_DURATION_MINUTES,
            fieldId: field.id,
            href: `/raised-beds/${field.raisedBedId}`,
            key: `planting:${field.id}`,
            kind: 'planting',
            label: `${greenhouse ? 'Sijanje u stakleniku' : 'Sijanje'}: ${plantName}`,
            location: getRaisedBedLocation({
                greenhouse,
                positionIndex: field.positionIndex,
                raisedBed,
                relatedRaisedBeds: authorizedRaisedBeds,
            }),
            occurredAt: toIsoString(
                state === 'blocked' ? field.blockedAt : field.plantSowDate,
            ),
            imageUrl: getTaskImage(plantSort),
            plantSortId: field.plantSortId,
            proofRequirements: {
                images: 'none',
                notes: 'none',
            },
            raisedBedId: field.raisedBedId,
            state,
        });
    }

    for (const entry of selectedPlantings) {
        const { planting, raisedBedId } = entry;
        const raisedBed = raisedBedById.get(raisedBedId);
        const task = planting.selectedTask;
        if (
            !raisedBed ||
            planting.configurationSource !== 'selected' ||
            !task
        ) {
            continue;
        }
        const state = getSelectedPlantingTaskState(task.status);
        if (raisedBed.status === 'abandoned' && isActionableTaskState(state)) {
            continue;
        }

        authorizedCandidateCount += 1;
        const assignment =
            task.assignedUserIds.length === 0
                ? 'shared'
                : task.assignedUserIds.includes(userId)
                  ? 'mine'
                  : 'other';
        if (assignment === 'other') {
            continue;
        }

        const plantSort = plantSortById.get(planting.plantSortId);
        if (plantSorts.status === 'ready' && !plantSort) {
            issues.add('plantSortMetadataMissing');
        }
        const physicalRaisedBedGroup = getPhysicalRaisedBedGroup(
            raisedBed,
            authorizedRaisedBeds,
        );
        const physicalPositions = getPlantingPositions(
            planting,
            physicalRaisedBedGroup,
        );
        const label = buildFarmScheduleSelectedPlantingLabel({
            plantCount: planting.plantCount,
            plantName: plantSort?.information?.name,
            plantsPerAxis: planting.plantsPerAxis,
            selectedSeedingDistanceCm: planting.selectedSeedingDistanceCm,
            sowingLocation: task.sowingLocation,
            spanColumns: planting.spanColumns,
            spanRows: planting.spanRows,
        });

        tasks.push({
            ...buildTaskTiming(state, task.scheduledDate, referenceDate),
            actionTarget: task.identity,
            assignment,
            blocker:
                state === 'blocked'
                    ? {
                          occurredAt: toIsoString(task.block?.blockedAt),
                          reason: task.block?.reasonLabel ?? null,
                      }
                    : undefined,
            durationMinutes: PLANTING_TASK_DURATION_MINUTES,
            href: `/raised-beds/${raisedBedId.toString()}`,
            key: `selected-planting:${planting.id.toString()}`,
            kind: 'planting',
            label,
            location: getRaisedBedLocation({
                greenhouse: task.sowingLocation === 'greenhouse',
                positionIndex: null,
                raisedBed,
                relatedRaisedBeds: authorizedRaisedBeds,
            }),
            occurredAt: toIsoString(
                state === 'blocked'
                    ? task.block?.blockedAt
                    : task.completion?.completedAt,
            ),
            imageUrl: getTaskImage(plantSort),
            fieldNumbers: physicalPositions,
            plantingId: planting.id,
            plantSortId: planting.plantSortId,
            proofRequirements: {
                images: 'none',
                notes: 'none',
            },
            raisedBedId,
            state,
        });
    }

    return { authorizedCandidateCount, tasks };
}

function isOperationAuthorized(
    operation: FarmTodayOperationInput,
    activeFarmIds: Set<number>,
    authorizedRaisedBedFarmIds: Map<number, number>,
    authorizationScope: FarmTodayOperationsSourceData['authorizationScope'],
    raisedBedsComplete: boolean,
) {
    if (
        typeof operation.farmId === 'number' &&
        !activeFarmIds.has(operation.farmId)
    ) {
        return false;
    }

    if (typeof operation.raisedBedId === 'number') {
        const raisedBedFarmId = authorizedRaisedBedFarmIds.get(
            operation.raisedBedId,
        );
        if (typeof raisedBedFarmId === 'number') {
            return (
                operation.farmId === null ||
                operation.farmId === raisedBedFarmId
            );
        }

        if (raisedBedsComplete) {
            return false;
        }

        return operation.farmId === null
            ? authorizationScope === 'farmMembership'
            : activeFarmIds.has(operation.farmId);
    }

    return (
        typeof operation.farmId === 'number' &&
        activeFarmIds.has(operation.farmId)
    );
}

function buildOperationCandidates({
    activeFarmIds,
    farms,
    issues,
    operationDefinitions,
    plantSorts,
    referenceDate,
    source,
    userId,
}: {
    activeFarmIds: Set<number>;
    farms: FarmTodayFarmInput[];
    issues: Set<FarmTodayDataIssue>;
    operationDefinitions: FarmTodaySource<EntityStandardized[]>;
    plantSorts: FarmTodaySource<EntityStandardized[]>;
    referenceDate: Date;
    source: FarmTodayOperationsSourceData;
    userId: string;
}): CandidateBuildResult {
    const authorizedRaisedBeds = source.raisedBeds.filter(
        (raisedBed) =>
            typeof raisedBed.farmId === 'number' &&
            activeFarmIds.has(raisedBed.farmId),
    );
    const raisedBedById = new Map(
        authorizedRaisedBeds.map((raisedBed) => [raisedBed.id, raisedBed]),
    );
    const authorizedRaisedBedFarmEntries: [number, number][] = [];
    for (const raisedBed of authorizedRaisedBeds) {
        if (typeof raisedBed.farmId === 'number') {
            authorizedRaisedBedFarmEntries.push([
                raisedBed.id,
                raisedBed.farmId,
            ]);
        }
    }
    const authorizedRaisedBedFarmIds = new Map(authorizedRaisedBedFarmEntries);
    const pendingOperations = source.pendingOperations.filter(
        (operation) =>
            getOperationTaskState(operation.status) === 'pendingVerification',
    );
    const operations = dedupeById([
        ...source.scheduledOperations,
        ...pendingOperations,
    ]);
    const farmById = new Map(farms.map((farm) => [farm.id, farm]));
    const operationDefinitionById =
        operationDefinitions.status === 'ready'
            ? new Map(
                  operationDefinitions.data.map((definition) => [
                      definition.id,
                      definition,
                  ]),
              )
            : new Map<number, EntityStandardized>();
    const plantSortById =
        plantSorts.status === 'ready'
            ? new Map(
                  plantSorts.data.map((plantSort) => [plantSort.id, plantSort]),
              )
            : new Map<number, EntityStandardized>();
    const tasks: FarmTodayTask[] = [];
    let authorizedCandidateCount = 0;

    for (const operation of operations) {
        if (
            !isOperationAuthorized(
                operation,
                activeFarmIds,
                authorizedRaisedBedFarmIds,
                source.authorizationScope,
                source.raisedBedsComplete,
            )
        ) {
            continue;
        }

        const state = getOperationTaskState(operation.status);
        const raisedBed =
            typeof operation.raisedBedId === 'number'
                ? raisedBedById.get(operation.raisedBedId)
                : undefined;
        if (raisedBed?.status === 'abandoned' && isActionableTaskState(state)) {
            continue;
        }

        authorizedCandidateCount += 1;
        const assignment = getScheduleOperationTaskAssignment(
            operation,
            userId,
        );
        if (assignment === 'other') {
            continue;
        }

        const operationDefinition = operationDefinitionById.get(
            operation.entityId,
        );
        if (operationDefinitions.status === 'ready' && !operationDefinition) {
            issues.add('operationDefinitionMissing');
        }
        const raisedBedField = raisedBed?.fields.find(
            (field) => field.id === operation.raisedBedFieldId,
        );
        const wholeBed =
            operationDefinition?.attributes?.application === 'raisedBedFull';
        const selectedPlanting = raisedBed?.plantings?.find(
            (planting) => planting.id === operation.plantingId,
        );
        const { plantSortId, sowingLocation, plantCount } =
            getScheduleOperationCrop({
                wholeBed,
                plantingId: operation.plantingId,
                planting: selectedPlanting,
                field: raisedBedField,
            });
        const plantSort = plantSortId
            ? plantSortById.get(plantSortId)
            : undefined;
        const positions =
            !wholeBed && selectedPlanting && raisedBed
                ? getPlantingPositions(
                      selectedPlanting,
                      getPhysicalRaisedBedGroup(
                          raisedBed,
                          authorizedRaisedBeds,
                      ),
                  )
                : undefined;
        if (
            plantSorts.status === 'ready' &&
            operation.entityId === SEEDLING_TRANSPLANTING_OPERATION_ENTITY_ID &&
            sowingLocation === 'greenhouse' &&
            plantSortId &&
            !plantSort
        ) {
            issues.add('plantSortMetadataMissing');
        }
        let location: FarmTodayTaskLocation;
        if (raisedBed) {
            location = getRaisedBedLocation({
                greenhouse: false,
                positionIndex: wholeBed
                    ? null
                    : (raisedBedField?.positionIndex ?? null),
                raisedBed,
                relatedRaisedBeds: authorizedRaisedBeds,
            });
        } else if (typeof operation.raisedBedId === 'number') {
            location = {
                farmId: operation.farmId,
                groupKey: getScheduleRaisedBedKey({
                    id: operation.raisedBedId,
                    farmId: operation.farmId,
                }),
                kind: 'raisedBed',
                label: `Gredica ${operation.raisedBedId}`,
                physicalId: null,
                positionIndex: null,
                positionNumber: null,
                raisedBedId: operation.raisedBedId,
            };
        } else {
            if (typeof operation.farmId !== 'number') {
                continue;
            }

            const farm = farmById.get(operation.farmId);
            location = {
                kind: 'farm',
                farmId: operation.farmId,
                label: farm?.name ?? `Farma ${operation.farmId}`,
            };
        }

        const operationLabel =
            operationDefinition?.information?.label ??
            operationDefinition?.information?.name ??
            `Radnja #${operation.entityId}`;

        tasks.push({
            ...buildTaskTiming(state, operation.scheduledDate, referenceDate),
            actionTarget: getOperationActionTarget(operation),
            assignment,
            blocker:
                state === 'blocked'
                    ? {
                          occurredAt: toIsoString(operation.blockedAt),
                          reason: operation.blockReasonLabel?.trim() || null,
                      }
                    : undefined,
            durationMinutes: operationDefinition
                ? getOperationDurationMinutes(operationDefinition)
                : null,
            imageUrl:
                getTaskImage(operationDefinition) ?? getTaskImage(plantSort),
            cropName: plantSort?.information?.name,
            fieldNumbers: positions,
            plantSortId: plantSortId ?? undefined,
            plantingId: wholeBed
                ? undefined
                : (operation.plantingId ?? undefined),
            requestNote: operation.requestNote?.trim() || null,
            completionConditions: operationDefinition?.conditions,
            href: `/operations/${operation.entityId}`,
            key: `operation:${operation.id}`,
            kind: 'operation',
            label:
                buildGreenhouseTransplantingOperationLabel({
                    operationEntityId: operation.entityId,
                    operationLabel,
                    plantSort,
                    sowingLocation,
                    plantCount,
                }) ?? operationLabel,
            location,
            occurredAt: toIsoString(
                state === 'blocked'
                    ? operation.blockedAt
                    : operation.completedAt,
            ),
            operationId: operation.id,
            operationGroup: isGroupedWateringScheduleOperation(
                operation,
                operationDefinition,
            )
                ? 'watering'
                : isGroupedHarvestScheduleOperation(
                        operation,
                        operationDefinition,
                    )
                  ? 'harvest'
                  : null,
            operationDefinitionAvailable: Boolean(operationDefinition),
            proofRequirements: getScheduleOperationCompletionRequirements(
                operationDefinition,
                operationDefinitions.status === 'ready',
            ),
            state,
        });
    }

    return { authorizedCandidateCount, tasks };
}

function compareFocusTasks(left: FarmTodayTask, right: FarmTodayTask) {
    const assignmentComparison =
        Number(left.assignment === 'shared') -
        Number(right.assignment === 'shared');
    if (assignmentComparison !== 0) {
        return assignmentComparison;
    }

    const overdueComparison = Number(right.overdue) - Number(left.overdue);
    if (overdueComparison !== 0) {
        return overdueComparison;
    }

    const dateComparison = compareScheduleDates(
        left.scheduledDate,
        right.scheduledDate,
    );
    return dateComparison || left.key.localeCompare(right.key);
}

function getAttentionReasons(task: FarmTodayTask) {
    const reasons: FarmTodayAttentionReason[] = [];

    if (task.state === 'blocked') {
        reasons.push('blocked');
    } else if (task.state === 'failed') {
        reasons.push('failed');
    } else if (task.state === 'canceled') {
        reasons.push('canceled');
    } else if (task.state === 'pendingVerification') {
        reasons.push('pendingVerification');
    }

    if (task.overdue) {
        reasons.push('overdue');
    }

    if (task.assignment === 'shared' && task.state !== 'completed') {
        reasons.push('unassigned');
    }

    return reasons;
}

function attentionPriority(item: FarmTodayAttentionItem) {
    if (item.reasons.includes('blocked')) {
        return 0;
    }
    if (item.reasons.includes('failed')) {
        return 1;
    }
    if (item.reasons.includes('canceled')) {
        return 2;
    }
    if (item.reasons.includes('pendingVerification')) {
        return 3;
    }
    if (item.reasons.includes('overdue')) {
        return 4;
    }
    return 5;
}

function compareAttentionItems(
    left: FarmTodayAttentionItem,
    right: FarmTodayAttentionItem,
) {
    const priorityComparison =
        attentionPriority(left) - attentionPriority(right);
    return priorityComparison || compareFocusTasks(left.task, right.task);
}

function getWorkState(
    tasks: FarmTodayTask[],
    authorizedCandidateCount: number,
    summary: FarmTodaySummary,
): FarmTodayWorkState {
    if (!summary.countsComplete && summary.remaining === 0) {
        return 'incomplete';
    }

    if (tasks.length === 0) {
        return authorizedCandidateCount > 0 ? 'noAssignedWork' : 'empty';
    }

    const hasBlockedWork = tasks.some((task) => task.state === 'blocked');
    if (
        summary.remaining === 0 &&
        summary.pendingVerification === 0 &&
        !hasBlockedWork
    ) {
        return 'allDone';
    }

    return 'hasWork';
}

function buildSummary(
    tasks: FarmTodayTask[],
    countsComplete: boolean,
): FarmTodaySummary {
    const stateSummary = getScheduleTaskSummary(
        tasks.map((task) => ({
            state: task.state,
            durationMinutes: task.durationMinutes ?? 0,
        })),
    );
    const actionableTasks = tasks.filter((task) => task.state === 'actionable');

    return {
        assignedToMe: actionableTasks.filter(
            (task) => task.assignment === 'mine',
        ).length,
        completed: stateSummary.completed.count,
        countsComplete,
        overdue: actionableTasks.filter((task) => task.overdue).length,
        pendingVerification: stateSummary.pendingVerification.count,
        remaining: stateSummary.actionable.count,
        remainingDuration: {
            complete:
                countsComplete &&
                actionableTasks.every((task) => task.durationMinutes !== null),
            minutes: stateSummary.actionable.durationMinutes,
        },
        unassigned: actionableTasks.filter(
            (task) => task.assignment === 'shared',
        ).length,
    };
}

export function composeFarmTodayData({
    dateKey,
    farms,
    operationDefinitions,
    operations,
    plantings,
    plantSorts,
    referenceDate,
    userId,
}: ComposeFarmTodayDataInput): FarmTodayData {
    if (farms.status === 'unavailable') {
        return {
            dataIssues: ['farmsUnavailable'],
            dateKey,
            status: 'unavailable',
        };
    }

    if (farms.data.length === 0) {
        return {
            dataIssues: [],
            dateKey,
            status: 'noFarm',
        };
    }

    const issues = new Set<FarmTodayDataIssue>();
    if (plantings.status === 'unavailable') {
        issues.add('plantingsUnavailable');
    }
    if (operations.status === 'unavailable') {
        issues.add('operationsUnavailable');
    } else if (
        !operations.data.scheduledOperationsComplete &&
        !operations.data.pendingOperationsComplete
    ) {
        issues.add('operationsUnavailable');
    } else {
        if (!operations.data.scheduledOperationsComplete) {
            issues.add('scheduledOperationsUnavailable');
        }
        if (!operations.data.pendingOperationsComplete) {
            issues.add('pendingOperationsUnavailable');
        }
    }
    if (plantSorts.status === 'unavailable') {
        issues.add('plantSortsUnavailable');
    }
    if (operationDefinitions.status === 'unavailable') {
        issues.add('operationDefinitionsUnavailable');
    }

    const operationsHaveTaskData =
        operations.status === 'ready' &&
        (operations.data.scheduledOperationsComplete ||
            operations.data.pendingOperationsComplete);
    if (plantings.status === 'unavailable' && !operationsHaveTaskData) {
        return {
            dataIssues: orderedIssues(issues),
            dateKey,
            status: 'unavailable',
        };
    }

    const activeFarmIds = new Set(farms.data.map((farm) => farm.id));
    const plantingResult =
        plantings.status === 'ready'
            ? buildPlantingCandidates({
                  activeFarmIds,
                  issues,
                  plantSorts,
                  referenceDate,
                  source: plantings.data,
                  userId,
              })
            : { authorizedCandidateCount: 0, tasks: [] };
    const operationResult =
        operations.status === 'ready'
            ? buildOperationCandidates({
                  activeFarmIds,
                  farms: farms.data,
                  issues,
                  operationDefinitions,
                  plantSorts,
                  referenceDate,
                  source: operations.data,
                  userId,
              })
            : { authorizedCandidateCount: 0, tasks: [] };
    const tasks = [...plantingResult.tasks, ...operationResult.tasks];
    const countsComplete =
        plantings.status === 'ready' &&
        operations.status === 'ready' &&
        operations.data.scheduledOperationsComplete &&
        operations.data.pendingOperationsComplete;
    const summary = buildSummary(tasks, countsComplete);
    const focusQueue = tasks
        .filter((task) => task.state === 'actionable')
        .sort(compareFocusTasks);
    const attentionItems = tasks
        .map((task) => ({ reasons: getAttentionReasons(task), task }))
        .filter((item) => item.reasons.length > 0)
        .sort(compareAttentionItems);
    const dataIssues = orderedIssues(issues);
    const authorizedCandidateCount =
        plantingResult.authorizedCandidateCount +
        operationResult.authorizedCandidateCount;

    return {
        farms: farms.data.map(({ id, name }) => ({ id, name })),
        attentionItems,
        dataIssues,
        dateKey,
        focusQueue,
        status: dataIssues.length > 0 ? 'partial' : 'ready',
        summary,
        workState: getWorkState(tasks, authorizedCandidateCount, summary),
    };
}
