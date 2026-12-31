import 'server-only';

import { cursorCodec, cursorPage } from '@gredice/js/pagination';

import {
    getAccounts,
    getAllOperations,
    getAllRaisedBeds,
    getBlockedOperations,
    getEntitiesFormatted,
    getFarms,
    getGardens,
    getUsers,
} from '@gredice/storage';
import {
    isValidFilterValue,
    matchesGroup,
    normalizeFilterText,
    parseGroup,
    parseSelection,
} from '@gredice/ui/TableFilter/model';
import type { EntityStandardized } from '../../../lib/@types/EntityStandardized';
import { getTimeFilterRange } from '../../../lib/utils/timeFilters';
import { serializeOperationDefinitionForList } from './operationListDefinitionVisual';
import { operationsFilterOptions } from './operationsFilterOptions';
import { defaultOperationsListSort } from './operationsListConfig';
import {
    filterOperationsByEntityIds,
    type OperationConditions,
} from './operationsListQuery';
import type {
    OperationEntityFilterOption,
    OperationsListOperation,
    OperationsListOperationDefinition,
    OperationsListOperationRow,
    OperationsListPage,
    OperationsListRecordType,
    OperationsListSort,
    OperationsListSortDirection,
    OperationsListSortKey,
    OperationsListSowingTask,
    OperationsListSowingTaskDetails,
    OperationsListStatus,
} from './operationsListTypes';

type RawOperation = {
    id: number;
    entityId: number;
    entityTypeName: string;
    taskVersionEventId: number;
    status: OperationsListStatus;
    accountId?: string | null;
    farmId?: number | null;
    gardenId?: number | null;
    raisedBedId?: number | null;
    raisedBedFieldId?: number | null;
    timestamp: Date | string;
    createdAt?: Date | string | null;
    scheduledDate?: Date | string | null;
    completedAt?: Date | string | null;
    requestNote?: string | null;
    completionNotes?: string | null;
    blockedAt?: Date | string | null;
    assignedUsers?: Array<{
        userName: string | null;
        displayName: string | null;
    }>;
};
type RawOperations = RawOperation[];
type RawUser = {
    id: string;
    userName: string | null;
    displayName: string | null;
};
type RawRaisedBedFieldPlantCycle = {
    plantPlaceEventId: number;
    positionIndex: number;
    active: boolean;
    plantStatus?: string;
    plantSortId?: number;
    plantScheduledDate?: Date;
    sowingLocation: OperationsListSowingTask['sowingLocation'];
    plantSowDate?: Date;
    blockedAt?: Date;
    blockedBy?: string;
    blockReasonCode?: string;
    blockReasonLabel?: string;
    blockNote?: string;
    blockImageUrls?: string[];
    stoppedDate?: Date;
    startedAt: Date;
    endedAt: Date;
    endedEventId?: number;
    eventIds?: number[];
    assignedUserIds?: string[];
    assignedBy?: string | null;
    assignedAt?: Date;
    cancellationReason?: string;
};
type RawRaisedBedField = {
    id: number;
    positionIndex: number;
    plantCycles: RawRaisedBedFieldPlantCycle[];
};
type RawRaisedBed = {
    id: number;
    accountId?: string | null;
    gardenId?: number | null;
    physicalId?: string | null;
    name?: string | null;
    fields: RawRaisedBedField[];
};

type RawAccount = {
    id: string;
    accountUsers: Array<{
        user: {
            userName: string | null;
        };
    }>;
};
type RawFarm = {
    id: number;
    name: string;
};
type RawGarden = {
    id: number;
    farmId: number;
    name: string;
};

export type OperationsListContext = {
    accounts: RawAccount[];
    farms: RawFarm[];
    gardens: RawGarden[];
    operationFilterOptions: OperationEntityFilterOption[];
    operationDefinitions: EntityStandardized[];
    plantSorts: EntityStandardized[];
    raisedBeds: RawRaisedBed[];
    users: RawUser[];
};

export const operationsListPageSize = 40;
export const maxOperationsListPageSize = 100;

export function normalizeOperationsListSortDirection(
    value: string | null,
): OperationsListSortDirection {
    return value === 'asc' ? 'asc' : 'desc';
}

export function normalizeOperationsListSortKey(
    value: string | null,
): OperationsListSortKey {
    if (
        value === 'date' ||
        value === 'createdAt' ||
        value === 'name' ||
        value === 'place' ||
        value === 'status'
    ) {
        return value;
    }

    return defaultOperationsListSort.key;
}

function normalizeLimit(limit: number | undefined) {
    if (!limit || !Number.isFinite(limit)) {
        return operationsListPageSize;
    }

    return Math.min(Math.max(Math.trunc(limit), 1), maxOperationsListPageSize);
}

function toIsoString(value: Date | string | null | undefined) {
    if (!value) {
        return null;
    }

    return typeof value === 'string' ? value : value.toISOString();
}

function operationDefinitionForOperation(
    operation: RawOperation,
    operationDefinitions: EntityStandardized[],
) {
    return operationDefinitions.find(
        (definition) => definition.id === operation.entityId,
    );
}

function entityLabel(entity: EntityStandardized | undefined, fallback: string) {
    return entity?.information?.label ?? entity?.information?.name ?? fallback;
}

function operationDefinitionLabel(
    operation: RawOperation,
    operationDefinition: EntityStandardized | undefined,
) {
    return entityLabel(operationDefinition, `Radnja ${operation.id}`);
}

function userDisplayName(user: RawUser | undefined) {
    return user?.displayName ?? user?.userName ?? null;
}

function isNonEmptyString(value: string | null | undefined): value is string {
    return typeof value === 'string' && value.length > 0;
}

function assignedUserNamesFromIds(
    assignedUserIds: string[] | undefined,
    usersById: Map<string, RawUser>,
) {
    return (assignedUserIds ?? [])
        .map((userId) => userDisplayName(usersById.get(userId)) ?? userId)
        .filter(isNonEmptyString);
}

function operationAssignedUserNames(operation: RawOperation) {
    return (operation.assignedUsers ?? [])
        .map((user) => user.displayName ?? user.userName)
        .filter(isNonEmptyString);
}

function plantSortCoverUrl(plantSort: EntityStandardized | undefined) {
    return (
        plantSort?.image?.cover?.url ??
        plantSort?.images?.cover?.url ??
        plantSort?.information?.plant?.image?.cover?.url ??
        plantSort?.information?.plant?.images?.cover?.url ??
        null
    );
}

function sowingTaskOperationDefinition(
    label: string,
    plantSort: EntityStandardized | undefined,
): OperationsListOperationDefinition {
    const coverUrl = plantSortCoverUrl(plantSort);

    return {
        image: coverUrl ? { cover: { url: coverUrl } } : null,
        information: { label },
        attributes: {
            category: { information: { name: 'sowing' } },
            stage: null,
        },
    };
}

function operationDefinitionFilterLabel(definition: EntityStandardized) {
    return (
        definition.information?.label ??
        definition.information?.name ??
        `Radnja ${definition.id}`
    );
}

function operationFilterOptions(
    operationDefinitions: EntityStandardized[],
): OperationEntityFilterOption[] {
    return operationDefinitions
        .map((definition) => ({
            value: definition.id.toString(),
            label: operationDefinitionFilterLabel(definition),
        }))
        .toSorted((left, right) =>
            left.label.localeCompare(right.label, 'hr', {
                numeric: true,
                sensitivity: 'base',
            }),
        );
}

function operationPlaceLabel(operation: OperationsListOperation) {
    return [
        operation.accountUserNames.join(', '),
        operation.farmName,
        operation.gardenName,
        operation.raisedBedPhysicalId
            ? `Gr ${operation.raisedBedPhysicalId}`
            : null,
        operation.raisedBedFieldPosition
            ? operation.raisedBedFieldPosition.toString()
            : null,
    ]
        .filter(Boolean)
        .join(' ');
}

function operationSortValue(
    operation: OperationsListOperation,
    key: OperationsListSortKey,
) {
    if (key === 'name') {
        return operation.label;
    }

    if (key === 'status') {
        return operation.status;
    }

    if (key === 'place') {
        return operationPlaceLabel(operation);
    }

    if (key === 'createdAt') {
        return operation.createdAt
            ? new Date(operation.createdAt).getTime()
            : 0;
    }

    return new Date(operation.timestamp).getTime();
}

function compareSortValues(left: string | number, right: string | number) {
    if (typeof left === 'number' && typeof right === 'number') {
        return left - right;
    }

    return String(left).localeCompare(String(right), 'hr', {
        numeric: true,
        sensitivity: 'base',
    });
}

function operationSortPosition(
    operation: OperationsListOperation,
    sort: OperationsListSort,
) {
    return {
        value: operationSortValue(operation, sort.key),
        rowId: operation.rowId,
    };
}

type OperationSortPosition = ReturnType<typeof operationSortPosition>;

function compareOperations(
    left: OperationSortPosition,
    right: OperationSortPosition,
    sort: OperationsListSort,
) {
    const compared = compareSortValues(left.value, right.value);
    if (compared !== 0) return sort.direction === 'asc' ? compared : -compared;
    return right.rowId.localeCompare(left.rowId, 'hr', {
        numeric: true,
        sensitivity: 'base',
    });
}

const operationCursorSchema = {
    safeParse(
        value: unknown,
    ): { success: true; data: OperationSortPosition } | { success: false } {
        if (
            typeof value !== 'object' ||
            value === null ||
            !('rowId' in value) ||
            !('value' in value)
        )
            return { success: false };
        const { rowId, value: sortValue } = value;
        if (
            typeof rowId !== 'string' ||
            (typeof sortValue !== 'string' && !Number.isFinite(sortValue))
        )
            return { success: false };
        if (typeof sortValue !== 'string' && typeof sortValue !== 'number')
            return { success: false };
        return { success: true, data: { rowId, value: sortValue } };
    },
};

function serializeOperation(
    operation: RawOperation,
    context: OperationsListContext,
): OperationsListOperationRow {
    const operationDefinition = operationDefinitionForOperation(
        operation,
        context.operationDefinitions,
    );
    const label = operationDefinitionLabel(operation, operationDefinition);
    const account = operation.accountId
        ? context.accounts.find((item) => item.id === operation.accountId)
        : undefined;
    const farm = operation.farmId
        ? context.farms.find((item) => item.id === operation.farmId)
        : undefined;
    const garden = operation.gardenId
        ? context.gardens.find((item) => item.id === operation.gardenId)
        : undefined;
    const raisedBed = operation.raisedBedId
        ? context.raisedBeds.find((item) => item.id === operation.raisedBedId)
        : undefined;
    const raisedBedField =
        raisedBed && operation.raisedBedFieldId
            ? raisedBed.fields.find(
                  (field) => field.id === operation.raisedBedFieldId,
              )
            : undefined;

    return {
        kind: 'operation',
        rowId: `operation:${operation.id}`,
        id: operation.id,
        accountId: operation.accountId ?? null,
        entityId: operation.entityId,
        entityTypeName: operation.entityTypeName,
        taskVersionEventId: operation.taskVersionEventId,
        label,
        operationDefinition: serializeOperationDefinitionForList(
            operationDefinition,
            label,
        ),
        status: operation.status,
        accountUserNames:
            account?.accountUsers
                .map((accountUser) => accountUser.user.userName)
                .filter(isNonEmptyString) ?? [],
        assignedUserNames: operationAssignedUserNames(operation),
        farmName: farm?.name ?? null,
        gardenName: garden?.name ?? null,
        raisedBedPhysicalId: raisedBed?.physicalId ?? null,
        raisedBedName: raisedBed?.name ?? null,
        raisedBedFieldPosition:
            raisedBedField?.positionIndex === undefined
                ? null
                : raisedBedField.positionIndex + 1,
        timestamp:
            toIsoString(
                operation.status === 'blocked'
                    ? operation.blockedAt
                    : operation.timestamp,
            ) ?? new Date(0).toISOString(),
        createdAt: toIsoString(operation.createdAt),
        scheduledDate: toIsoString(operation.scheduledDate),
        completedAt: toIsoString(operation.completedAt),
        requestNote: operation.requestNote?.trim() || null,
        completionNotes: operation.completionNotes?.trim() || null,
    };
}

function sowingTaskName(
    sowingLocation: RawRaisedBedFieldPlantCycle['sowingLocation'],
) {
    return sowingLocation === 'greenhouse' ? 'Sijanje u stakleniku' : 'Sijanje';
}

function sowingTaskEntityTypeName(
    sowingLocation: RawRaisedBedFieldPlantCycle['sowingLocation'],
): OperationsListSowingTask['entityTypeName'] {
    return sowingLocation === 'greenhouse' ? 'sowingGreenhouse' : 'sowing';
}

function sowingTaskStatus(
    cycle: RawRaisedBedFieldPlantCycle,
): OperationsListStatus {
    if (cycle.plantStatus === 'blocked') {
        return 'blocked';
    }

    if (cycle.plantStatus === 'pendingVerification') {
        return 'pendingVerification';
    }

    if (cycle.plantSowDate) {
        return 'completed';
    }

    if (cycle.plantStatus === 'deleted' || !cycle.active) {
        return 'canceled';
    }

    if (cycle.plantStatus === 'planned') {
        return 'planned';
    }

    return 'new';
}

function sowingTaskRelevantDate(
    cycle: RawRaisedBedFieldPlantCycle,
    status: OperationsListStatus,
) {
    if (status === 'blocked') {
        return cycle.blockedAt ?? cycle.endedAt;
    }

    if (status === 'pendingVerification' || status === 'completed') {
        return cycle.plantSowDate ?? cycle.endedAt;
    }

    if (status === 'canceled') {
        return cycle.stoppedDate ?? cycle.endedAt;
    }

    return cycle.plantScheduledDate ?? cycle.startedAt;
}

function serializeSowingTask({
    context,
    cycle,
    field,
    raisedBed,
    usersById,
}: {
    context: OperationsListContext;
    cycle: RawRaisedBedFieldPlantCycle;
    field: RawRaisedBedField;
    raisedBed: RawRaisedBed;
    usersById: Map<string, RawUser>;
}): OperationsListSowingTask | null {
    if (typeof cycle.plantSortId !== 'number') {
        return null;
    }

    const status = sowingTaskStatus(cycle);
    const relevantDate = sowingTaskRelevantDate(cycle, status);
    const account = raisedBed.accountId
        ? context.accounts.find((item) => item.id === raisedBed.accountId)
        : undefined;
    const garden = raisedBed.gardenId
        ? context.gardens.find((item) => item.id === raisedBed.gardenId)
        : undefined;
    const farm = garden
        ? context.farms.find((item) => item.id === garden.farmId)
        : undefined;
    const plantSort = context.plantSorts.find(
        (candidate) => candidate.id === cycle.plantSortId,
    );
    const plantSortName = entityLabel(plantSort, `Sorta ${cycle.plantSortId}`);
    const label = `${sowingTaskName(cycle.sowingLocation)}: ${plantSortName}`;

    return {
        kind: 'sowing',
        rowId: `sowing:${field.id}:${cycle.plantPlaceEventId}`,
        id: field.id,
        entityId: null,
        entityTypeName: sowingTaskEntityTypeName(cycle.sowingLocation),
        raisedBedFieldId: field.id,
        plantSortId: cycle.plantSortId,
        plantCycleEventId: cycle.plantPlaceEventId,
        sowingLocation: cycle.sowingLocation,
        label,
        operationDefinition: sowingTaskOperationDefinition(label, plantSort),
        status,
        accountUserNames:
            account?.accountUsers
                .map((accountUser) => accountUser.user.userName)
                .filter(isNonEmptyString) ?? [],
        assignedUserNames: assignedUserNamesFromIds(
            cycle.assignedUserIds,
            usersById,
        ),
        farmName: farm?.name ?? null,
        gardenName: garden?.name ?? null,
        raisedBedPhysicalId: raisedBed.physicalId ?? null,
        raisedBedName: raisedBed.name ?? null,
        raisedBedFieldPosition: cycle.positionIndex + 1,
        timestamp: toIsoString(relevantDate) ?? new Date(0).toISOString(),
        createdAt: toIsoString(cycle.startedAt),
        scheduledDate: toIsoString(cycle.plantScheduledDate),
        completedAt:
            status === 'pendingVerification' || status === 'completed'
                ? toIsoString(cycle.plantSowDate ?? relevantDate)
                : null,
    };
}

function serializeSowingTasks(context: OperationsListContext) {
    const usersById = new Map(context.users.map((user) => [user.id, user]));

    return context.raisedBeds.flatMap((raisedBed) =>
        raisedBed.fields.flatMap((field) =>
            field.plantCycles
                .map((cycle) =>
                    serializeSowingTask({
                        context,
                        cycle,
                        field,
                        raisedBed,
                        usersById,
                    }),
                )
                .filter((operation): operation is OperationsListSowingTask =>
                    Boolean(operation),
                ),
        ),
    );
}

export function findSowingTaskDetails({
    context,
    plantCycleEventId,
    raisedBedFieldId,
}: {
    context: OperationsListContext;
    plantCycleEventId: number;
    raisedBedFieldId: number;
}): OperationsListSowingTaskDetails | null {
    const usersById = new Map(context.users.map((user) => [user.id, user]));

    for (const raisedBed of context.raisedBeds) {
        const field = raisedBed.fields.find(
            (candidate) => candidate.id === raisedBedFieldId,
        );
        if (!field) {
            continue;
        }

        const cycle = field.plantCycles.find(
            (candidate) => candidate.plantPlaceEventId === plantCycleEventId,
        );
        if (!cycle) {
            return null;
        }

        const task = serializeSowingTask({
            context,
            cycle,
            field,
            raisedBed,
            usersById,
        });
        if (!task) {
            return null;
        }

        const garden = raisedBed.gardenId
            ? context.gardens.find((item) => item.id === raisedBed.gardenId)
            : undefined;
        const farm = garden
            ? context.farms.find((item) => item.id === garden.farmId)
            : undefined;
        const plantSort = context.plantSorts.find(
            (candidate) => candidate.id === task.plantSortId,
        );
        const eventIds = cycle.eventIds ?? [cycle.plantPlaceEventId];

        return {
            ...task,
            accountId: raisedBed.accountId ?? null,
            farmId: farm?.id ?? null,
            gardenId: garden?.id ?? null,
            raisedBedId: raisedBed.id,
            raisedBedFieldId: field.id,
            plantSortName: entityLabel(plantSort, `Sorta ${task.plantSortId}`),
            active: cycle.active,
            assignedUsers: (cycle.assignedUserIds ?? []).map((userId) => ({
                id: userId,
                label: userDisplayName(usersById.get(userId)) ?? userId,
            })),
            assignedBy: cycle.assignedBy ?? null,
            assignedAt: toIsoString(cycle.assignedAt),
            canceledAt: toIsoString(cycle.stoppedDate),
            cancellationReason: cycle.cancellationReason ?? null,
            blockedAt: toIsoString(cycle.blockedAt),
            blockedBy: cycle.blockedBy ?? null,
            blockReasonCode: cycle.blockReasonCode ?? null,
            blockReasonLabel: cycle.blockReasonLabel ?? null,
            blockNote: cycle.blockNote ?? null,
            blockImageUrls: cycle.blockImageUrls ?? [],
            endedAt: toIsoString(cycle.endedAt) ?? new Date(0).toISOString(),
            eventIds,
            endedEventId:
                cycle.endedEventId ??
                eventIds[eventIds.length - 1] ??
                cycle.plantPlaceEventId,
        };
    }

    return null;
}

function operationInPeriod(
    operation: OperationsListOperation,
    fromDate?: Date,
    toDate?: Date,
) {
    const timestamp = new Date(operation.timestamp);
    return (
        (!fromDate || timestamp >= fromDate) && (!toDate || timestamp <= toDate)
    );
}

export async function getOperationsListContext(): Promise<OperationsListContext> {
    const [
        operationDefinitions,
        plantSorts,
        accounts,
        farms,
        gardens,
        raisedBeds,
        users,
    ] = await Promise.all([
        getEntitiesFormatted<EntityStandardized>('operation'),
        getEntitiesFormatted<EntityStandardized>('plantSort'),
        getAccounts(),
        getFarms(),
        getGardens(),
        getAllRaisedBeds(),
        getUsers(),
    ]);

    return {
        accounts,
        farms,
        gardens,
        operationFilterOptions: operationFilterOptions(
            operationDefinitions ?? [],
        ),
        operationDefinitions: operationDefinitions ?? [],
        plantSorts: plantSorts ?? [],
        raisedBeds,
        users,
    };
}

function operationPredicate(
    context: OperationsListContext,
    conditions: OperationConditions | undefined,
    ids: number[],
) {
    if (!conditions) return () => true;
    const fields = operationsFilterOptions(context.operationFilterOptions);
    const group = conditions.rules
        ? parseGroup(conditions.rules, fields)
        : null;
    const status = fields.find((field) => field.key === 'status');
    if (
        conditions.invalid ||
        (conditions.rules && !group) ||
        !status ||
        !isValidFilterValue(status, conditions.status) ||
        (conditions.excluded && !ids.length) ||
        ids.some(
            (id) =>
                !context.operationFilterOptions.some(
                    (option) => option.value === String(id),
                ),
        )
    )
        return () => false;
    const words = normalizeFilterText(conditions.q)
        .split(/\s+/)
        .filter(Boolean);
    const selection = parseSelection(conditions.status);
    const dates = new Map<string, ReturnType<typeof getTimeFilterRange>>();
    const now = new Date();
    return (row: OperationsListOperation) => {
        if (
            selection.values.length &&
            selection.values.includes(row.status) === selection.excluded
        )
            return false;
        if (words.length) {
            const text = normalizeFilterText(
                [
                    row.id,
                    row.label,
                    operationPlaceLabel(row),
                    ...row.accountUserNames,
                    ...row.assignedUserNames,
                ].join(' '),
            );
            if (!words.every((word) => text.includes(word))) return false;
        }
        return (
            !group ||
            matchesGroup(group, (key, value) => {
                if (key === 'type') return row.kind === value;
                if (key === 'from') {
                    const range =
                        dates.get(value) ?? getTimeFilterRange(value, now);
                    dates.set(value, range);
                    return operationInPeriod(row, range.fromDate, range.toDate);
                }
                const { values, excluded } = parseSelection(value);
                return (
                    values.includes(
                        key === 'status' ? row.status : String(row.entityId),
                    ) !== excluded
                );
            })
        );
    };
}

export function buildOperationsListPage({
    context,
    fromDate,
    toDate,
    limit,
    cursor,
    operations,
    operationEntityIds = [],
    conditions,
    recordType = 'all',
    sort = defaultOperationsListSort,
}: {
    context: OperationsListContext;
    fromDate?: Date;
    toDate?: Date;
    limit?: number;
    cursor?: string;
    operations: RawOperations;
    operationEntityIds?: number[];
    conditions?: OperationConditions;
    recordType?: OperationsListRecordType;
    sort?: OperationsListSort;
}): OperationsListPage {
    const pageSize = normalizeLimit(limit);
    const filteredOperations =
        recordType === 'sowing'
            ? []
            : filterOperationsByEntityIds(
                  operations,
                  operationEntityIds,
                  conditions?.excluded,
              );
    const includeSowingTasks =
        recordType !== 'operation' &&
        (!operationEntityIds.length || conditions?.excluded);
    const codec = cursorCodec(
        JSON.stringify([
            'admin-operations',
            fromDate?.toISOString() ?? null,
            toDate?.toISOString() ?? null,
            recordType,
            [...new Set(operationEntityIds)].toSorted(
                (left, right) => left - right,
            ),
            sort.key,
            sort.direction,
            conditions,
        ]),
        operationCursorSchema,
    );
    const boundary = cursor === undefined ? undefined : codec.decode(cursor);
    const matches = operationPredicate(context, conditions, operationEntityIds);
    const serializedOperations = [
        ...filteredOperations.map((operation) =>
            serializeOperation(operation, context),
        ),
        ...(includeSowingTasks ? serializeSowingTasks(context) : []),
    ].filter(
        (operation) =>
            operationInPeriod(operation, fromDate, toDate) &&
            matches(operation),
    );
    const rows = serializedOperations.map((operation) => ({
        operation,
        position: operationSortPosition(operation, sort),
    }));
    const eligibleRows = boundary
        ? rows.filter(
              ({ position }) => compareOperations(position, boundary, sort) > 0,
          )
        : rows;
    eligibleRows.sort((left, right) =>
        compareOperations(left.position, right.position, sort),
    );
    const page = cursorPage(eligibleRows, pageSize, ({ position }) =>
        codec.encode(position),
    );
    return {
        items: page.items.map(({ operation }) => operation),
        nextCursor: page.nextCursor,
        pageSize,
        totalCount: serializedOperations.length,
    };
}

export async function listOperationsPageFromContext({
    context,
    fromDate,
    toDate,
    limit,
    cursor,
    operationEntityIds = [],
    conditions,
    recordType = 'all',
    sort = defaultOperationsListSort,
}: {
    context: OperationsListContext;
    fromDate?: Date;
    toDate?: Date;
    limit?: number;
    cursor?: string;
    operationEntityIds?: number[];
    conditions?: OperationConditions;
    recordType?: OperationsListRecordType;
    sort?: OperationsListSort;
}): Promise<OperationsListPage> {
    if (conditions?.invalid)
        return {
            items: [],
            totalCount: 0,
            nextCursor: null,
            pageSize: normalizeLimit(limit),
        };
    const [operationsInRange, blockedOperationsInRange] = await Promise.all([
        getAllOperations(
            fromDate || toDate ? { from: fromDate, to: toDate } : undefined,
        ),
        fromDate || toDate
            ? getBlockedOperations({ from: fromDate, to: toDate })
            : [],
    ]);
    const operations = Array.from(
        new Map(
            [...operationsInRange, ...blockedOperationsInRange].map(
                (operation) => [operation.id, operation],
            ),
        ).values(),
    );

    return buildOperationsListPage({
        context,
        fromDate,
        toDate,
        limit,
        cursor,
        operationEntityIds,
        conditions,
        operations,
        recordType,
        sort,
    });
}

export async function listOperationsPage({
    fromDate,
    toDate,
    ...options
}: Omit<Parameters<typeof listOperationsPageFromContext>[0], 'context'>) {
    const context = await getOperationsListContext();
    return listOperationsPageFromContext({
        ...options,
        context,
        fromDate,
        toDate,
    });
}
