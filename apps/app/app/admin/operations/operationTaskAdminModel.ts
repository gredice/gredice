import type { OperationTaskAdminValues } from '@gredice/storage/operationTaskAdministration';

export const operationTaskDateFields = [
    { name: 'scheduledDate', label: 'Zakazano za' },
    { name: 'timestamp', label: 'Datum radnje' },
    { name: 'createdAt', label: 'Datum stvaranja' },
    { name: 'scheduledAt', label: 'Datum zakazivanja' },
    { name: 'assignedAt', label: 'Datum dodjele' },
    { name: 'completedAt', label: 'Datum završetka' },
    { name: 'verifiedAt', label: 'Datum verifikacije' },
    { name: 'blockedAt', label: 'Datum blokade' },
    { name: 'canceledAt', label: 'Datum otkazivanja' },
] as const;

export type OperationTaskDateField = (typeof operationTaskDateFields)[number];

/**
 * A task planned for a day without a time is stored as midnight UTC, like in
 * the schedule. Only the planned date reads that moment as 00:00 of its day.
 */
export function operationTaskDateInputValue(
    name: OperationTaskDateField['name'],
    value: string | null,
) {
    if (!value) return '';
    const date = new Date(value);
    const moment = date.toISOString();
    if (name === 'scheduledDate' && moment.endsWith('T00:00:00.000Z')) {
        return moment.slice(0, 19);
    }
    const localDate = new Date(
        date.getTime() - date.getTimezoneOffset() * 60000,
    );
    return localDate.toISOString().slice(0, 19);
}

/** The moment to save, or `null` for an emptied field. */
export function operationTaskDateFromInput(
    name: OperationTaskDateField['name'],
    text: string,
) {
    const isWholeDay = name === 'scheduledDate' && /T00:00(:00)?$/.test(text);
    const date = new Date(isWholeDay ? `${text.slice(0, 10)}T00:00Z` : text);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function operationTaskWithStatus(
    values: OperationTaskAdminValues,
    status: OperationTaskAdminValues['status'],
    now = new Date(),
) {
    const next = { ...values, status };
    const occurredAt = now.toISOString();
    if (status === 'new' || status === 'planned') {
        next.completedAt = null;
        next.verifiedAt = null;
        next.blockedAt = null;
        next.canceledAt = null;
    } else if (status === 'pendingVerification' || status === 'completed') {
        next.completedAt ??= occurredAt;
        next.verifiedAt =
            status === 'completed' ? (next.verifiedAt ?? occurredAt) : null;
        next.blockedAt = null;
        next.canceledAt = null;
    } else if (status === 'blocked') {
        next.blockedAt ??= occurredAt;
        next.verifiedAt = null;
    } else if (status === 'canceled') {
        next.canceledAt ??= occurredAt;
        next.verifiedAt = null;
    } else {
        next.verifiedAt = null;
    }
    return next;
}
