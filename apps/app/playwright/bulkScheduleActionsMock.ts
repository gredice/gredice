import type {
    BulkScheduleItemResult,
    BulkScheduleRequest,
} from '../app/admin/schedule/bulkScheduleActionModel';

export async function bulkScheduleAction(
    request: BulkScheduleRequest,
): Promise<BulkScheduleItemResult[]> {
    const response = await fetch('/bulk-schedule-test-action', {
        method: 'POST',
        body: JSON.stringify(request),
    });
    if (!response.ok) {
        throw new Error('Bulk schedule request failed');
    }
    return response.json();
}
