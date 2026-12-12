import { isCalendarDateKey } from '@gredice/storage/timezoneUtils';
import { KnownPages } from '../../../src/KnownPages';

export function getScheduleOperationHref(
    operationId: number,
    origin?: { dateKey: string; group: string },
) {
    if (!origin) return KnownPages.Operation(operationId);
    const params = new URLSearchParams({
        scheduleDate: origin.dateKey,
        scheduleGroup: origin.group,
    });
    return `${KnownPages.Operation(operationId)}?${params}` as const;
}

export function getScheduleReturnHref(
    params?: Record<string, string | string[] | undefined>,
) {
    const date = params?.scheduleDate;
    const group = params?.scheduleGroup;
    if (
        typeof date !== 'string' ||
        !isCalendarDateKey(date) ||
        typeof group !== 'string' ||
        !/^(?:bed|farm)-[1-9]\d*$/.test(group)
    )
        return null;
    return `${KnownPages.Schedule}?date=${date}#${date}-${group}` as const;
}
