import type { OperationScheduleActionResult } from './operationScheduleActionResult';

export type BulkOperationTarget = {
    id: number;
    entityId: number;
    taskVersionEventId: number;
};

export type BulkFieldTarget = {
    id: number;
    expectedPlantCycleEventId: number;
    expectedPlantCycleVersionEventId: number;
    expectedPlantSortId: number;
};

// The cancel dialog promises a refund and a message only for targets with a
// customer, so every caller has to say which ones have one.
export type BulkCancelOperationTarget = BulkOperationTarget & {
    notifiesCustomer: boolean;
};
export type BulkCancelFieldTarget = BulkFieldTarget & {
    notifiesCustomer: boolean;
};

type BulkScheduleTarget =
    | (BulkOperationTarget & { kind: 'operation' })
    | (BulkFieldTarget & { kind: 'field' });

export type BulkScheduleCommand =
    | { type: 'approve' }
    | { type: 'assign'; assignedUserIds: string[] }
    | { type: 'reschedule'; scheduledDate: string }
    | {
          type: 'cancel';
          reason: string;
          shouldRefund: boolean;
          shouldNotify: boolean;
      };

export type BulkScheduleRequest = BulkScheduleCommand & {
    targets: BulkScheduleTarget[];
};

export type BulkScheduleItemResult = OperationScheduleActionResult & {
    key: string;
};

export const MAX_BULK_SCHEDULE_TARGETS = 1000;

function isPositiveId(value: unknown): value is number {
    return (
        typeof value === 'number' && Number.isSafeInteger(value) && value > 0
    );
}

function isBulkScheduleTarget(value: unknown): value is BulkScheduleTarget {
    if (
        typeof value !== 'object' ||
        !value ||
        !('kind' in value) ||
        !('id' in value) ||
        !isPositiveId(value.id)
    ) {
        return false;
    }

    switch (value.kind) {
        case 'operation':
            return (
                'entityId' in value &&
                isPositiveId(value.entityId) &&
                'taskVersionEventId' in value &&
                isPositiveId(value.taskVersionEventId)
            );
        case 'field':
            return (
                'expectedPlantCycleEventId' in value &&
                isPositiveId(value.expectedPlantCycleEventId) &&
                'expectedPlantCycleVersionEventId' in value &&
                isPositiveId(value.expectedPlantCycleVersionEventId) &&
                'expectedPlantSortId' in value &&
                isPositiveId(value.expectedPlantSortId)
            );
        default:
            return false;
    }
}

function isScheduleDate(value: unknown): value is string {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return false;
    }
    const date = new Date(value);
    return (
        Number.isFinite(date.getTime()) && date.toISOString().startsWith(value)
    );
}

export function isBulkScheduleRequest(
    value: unknown,
): value is BulkScheduleRequest {
    if (
        typeof value !== 'object' ||
        !value ||
        !('type' in value) ||
        !('targets' in value) ||
        !Array.isArray(value.targets) ||
        value.targets.length === 0 ||
        value.targets.length > MAX_BULK_SCHEDULE_TARGETS
    ) {
        return false;
    }

    const keys = new Set<string>();
    for (const target of value.targets) {
        if (!isBulkScheduleTarget(target)) {
            return false;
        }
        const key = `${target.kind}:${target.id}`;
        if (keys.has(key)) {
            return false;
        }
        keys.add(key);
    }

    switch (value.type) {
        case 'approve':
            return true;
        case 'assign':
            return (
                'assignedUserIds' in value &&
                Array.isArray(value.assignedUserIds) &&
                Array.from(value.assignedUserIds).every(
                    (id) => typeof id === 'string' && id.trim().length > 0,
                )
            );
        case 'reschedule':
            return (
                'scheduledDate' in value && isScheduleDate(value.scheduledDate)
            );
        case 'cancel':
            return (
                'reason' in value &&
                typeof value.reason === 'string' &&
                value.reason.trim().length > 0 &&
                'shouldRefund' in value &&
                typeof value.shouldRefund === 'boolean' &&
                'shouldNotify' in value &&
                typeof value.shouldNotify === 'boolean'
            );
        default:
            return false;
    }
}
