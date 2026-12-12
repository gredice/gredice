import {
    isValidFilterValue,
    TIME_FILTER_OPTIONS,
} from '@gredice/ui/TableFilter/model';
import { type ListSearchParams, listValue } from '../../../lib/utils/listQuery';
import type {
    OperationsListRecordType,
    OperationsListSort,
} from './operationsListTypes';

export const operationsListOperationEntityParam = 'operations';
export const operationsListRecordTypeParam = 'type';

export function normalizeOperationsListRecordType(
    value: string | null | undefined,
): OperationsListRecordType {
    return value === 'operation' || value === 'sowing' ? value : 'all';
}

export function parseOperationsListOperationEntityIds(
    value: string | undefined,
) {
    if (!value) {
        return [];
    }

    const ids: number[] = [];
    const seenIds = new Set<number>();

    for (const part of value.split(',')) {
        const trimmedPart = part.trim();
        if (!/^\d+$/.test(trimmedPart)) {
            continue;
        }

        const id = Number.parseInt(trimmedPart, 10);
        if (id <= 0 || seenIds.has(id)) {
            continue;
        }

        ids.push(id);
        seenIds.add(id);
    }

    return ids;
}

export function serializeOperationsListOperationEntityIds(ids: number[]) {
    return parseOperationsListOperationEntityIds(ids.join(',')).join(',');
}

export function operationConditions(params: ListSearchParams) {
    const rawIds = listValue(params.operations).replace(/^!/, '');
    const type = listValue(params.type);
    const invalid =
        ['from', 'type', 'status', 'rules', 'operations', 'q'].some((key) =>
            Array.isArray(params[key]),
        ) ||
        !isValidFilterValue(TIME_FILTER_OPTIONS, listValue(params.from)) ||
        (type &&
            type !== 'all' &&
            normalizeOperationsListRecordType(type) === 'all') ||
        (rawIds &&
            rawIds !== 'all' &&
            parseOperationsListOperationEntityIds(rawIds).join(',') !== rawIds);
    return {
        ...(invalid && { invalid: true }),
        q: listValue(params.q),
        rules: listValue(params.rules),
        status: listValue(params.status),
        excluded: listValue(params.operations).startsWith('!'),
    };
}
export type OperationConditions = ReturnType<typeof operationConditions>;

export function operationsListFilters(params: ListSearchParams = {}) {
    const type = normalizeOperationsListRecordType(listValue(params.type));
    const { q, status, rules, excluded } = operationConditions(params);
    const ids = parseOperationsListOperationEntityIds(
        listValue(params.operations).replace(/^!/, ''),
    ).join(',');
    const sort = listValue(params.sort);
    const direction = listValue(params.direction);
    return {
        from: listValue(params.from),
        type: type === 'all' ? '' : type,
        operations: ids && excluded ? `!${ids}` : ids,
        ...(q && { q }),
        ...(status && { status }),
        ...(rules && { rules }),
        ...(sort && { sort }),
        ...(direction && { direction }),
    };
}

export function filterOperationsByEntityIds<T extends { entityId: number }>(
    operations: T[],
    operationEntityIds: number[],
    excluded = false,
) {
    if (!operationEntityIds.length) {
        return operations;
    }

    const selectedEntityIds = new Set(operationEntityIds);
    return operations.filter(
        (operation) => selectedEntityIds.has(operation.entityId) !== excluded,
    );
}

export function createOperationsListSearchParams({
    direction,
    fromFilter,
    limit,
    cursor,
    operationEntityIds,
    conditions,
    recordType,
    sortKey,
}: {
    direction: OperationsListSort['direction'];
    fromFilter: string;
    limit: number;
    cursor?: string;
    operationEntityIds: number[];
    conditions?: OperationConditions;
    recordType: OperationsListRecordType;
    sortKey: OperationsListSort['key'];
}) {
    const searchParams = new URLSearchParams({
        direction,
        from: fromFilter,
        limit: String(limit),
        sort: sortKey,
    });
    if (cursor) searchParams.set('cursor', cursor);
    const operationEntityValue =
        serializeOperationsListOperationEntityIds(operationEntityIds);

    if (operationEntityValue) {
        searchParams.set(
            operationsListOperationEntityParam,
            conditions?.excluded
                ? `!${operationEntityValue}`
                : operationEntityValue,
        );
    }

    if (recordType !== 'all') {
        searchParams.set(operationsListRecordTypeParam, recordType);
    }

    if (conditions)
        for (const key of ['q', 'rules', 'status'] as const) {
            if (conditions[key]) searchParams.set(key, conditions[key]);
        }
    return searchParams;
}

export function createOperationsListQueryKey({
    fromFilter,
    operationEntityIds,
    conditions,
    recordType,
    sort,
}: {
    fromFilter: string;
    operationEntityIds: number[];
    conditions?: OperationConditions;
    recordType: OperationsListRecordType;
    sort: OperationsListSort;
}) {
    return [
        'admin-operations',
        fromFilter,
        recordType,
        serializeOperationsListOperationEntityIds(operationEntityIds),
        sort.key,
        sort.direction,
        ...(conditions ? [conditions] : []),
    ];
}
