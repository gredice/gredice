'use server';

import {
    getRaisedBedFieldContext,
    ScheduleTaskSubmissionError,
} from '@gredice/storage';
import { revalidatePath } from 'next/cache';
import { runTasksWithConcurrency } from '../../components/shared/media/runTasksWithConcurrency';
import { auth } from '../../lib/auth/auth';
import { KnownPages } from '../../src/KnownPages';
import {
    type BulkScheduleItemResult,
    type BulkScheduleRequest,
    isBulkScheduleRequest,
    MAX_BULK_SCHEDULE_TARGETS,
} from '../admin/schedule/bulkScheduleActionModel';
import type { OperationScheduleActionResult } from '../admin/schedule/operationScheduleActionResult';
import {
    acceptOperationAction,
    assignOperationUserAction,
    cancelOperationAction,
    rescheduleOperationAction,
} from './operationActions';
import {
    acceptRaisedBedFieldAction,
    assignRaisedBedFieldUserAction,
    cancelRaisedBedFieldAction,
    rescheduleRaisedBedFieldAction,
} from './raisedBedFieldsActions';

async function updateScheduleTarget(
    request: BulkScheduleRequest,
    target: BulkScheduleRequest['targets'][number],
): Promise<OperationScheduleActionResult> {
    if (target.kind === 'operation') {
        const { id, entityId, taskVersionEventId } = target;
        if (request.type === 'approve') {
            return acceptOperationAction(id, entityId, taskVersionEventId);
        }
        if (request.type === 'assign') {
            return assignOperationUserAction(
                id,
                entityId,
                taskVersionEventId,
                request.assignedUserIds,
            );
        }

        const formData = new FormData();
        formData.set('operationId', id.toString());
        formData.set('expectedEntityId', entityId.toString());
        formData.set(
            'expectedTaskVersionEventId',
            taskVersionEventId.toString(),
        );
        if (request.type === 'reschedule') {
            formData.set('scheduledDate', request.scheduledDate);
            return rescheduleOperationAction(formData);
        }

        formData.set('reason', request.reason);
        formData.set('shouldRefund', String(request.shouldRefund));
        formData.set('shouldNotify', String(request.shouldNotify));
        return cancelOperationAction(formData);
    }

    const {
        id,
        expectedPlantCycleEventId,
        expectedPlantSortId,
        expectedPlantCycleVersionEventId,
    } = target;
    if (request.type === 'assign') {
        return assignRaisedBedFieldUserAction(
            id,
            expectedPlantCycleEventId,
            expectedPlantSortId,
            expectedPlantCycleVersionEventId,
            request.assignedUserIds,
        );
    }

    const fieldContext = await getRaisedBedFieldContext(id);
    if (!fieldContext) {
        return { success: false, message: 'Polje za sijanje nije pronađeno.' };
    }
    if (request.type === 'approve') {
        return acceptRaisedBedFieldAction(
            fieldContext.id,
            fieldContext.positionIndex,
            expectedPlantCycleEventId,
            expectedPlantSortId,
            expectedPlantCycleVersionEventId,
            id,
        );
    }

    const formData = new FormData();
    formData.set('raisedBedId', fieldContext.id.toString());
    formData.set('positionIndex', fieldContext.positionIndex.toString());
    formData.set(
        'expectedPlantCycleEventId',
        expectedPlantCycleEventId.toString(),
    );
    formData.set('expectedPlantSortId', expectedPlantSortId.toString());
    formData.set(
        'expectedPlantCycleVersionEventId',
        expectedPlantCycleVersionEventId.toString(),
    );
    if (request.type === 'reschedule') {
        formData.set('scheduledDate', request.scheduledDate);
        return rescheduleRaisedBedFieldAction(formData, id);
    }

    formData.set('reason', request.reason);
    return cancelRaisedBedFieldAction(formData, id);
}

export async function bulkScheduleAction(
    request: BulkScheduleRequest,
): Promise<BulkScheduleItemResult[] | OperationScheduleActionResult> {
    await auth(['admin']);
    if (!isBulkScheduleRequest(request)) {
        return {
            success: false,
            message: `Za skupnu promjenu odaberi od 1 do ${MAX_BULK_SCHEDULE_TARGETS} različitih zadataka i provjeri unesene podatke.`,
        };
    }

    // Let each task keep its own lock, transaction and side effects.
    const results = await runTasksWithConcurrency(
        request.targets,
        4,
        async (target): Promise<BulkScheduleItemResult> => {
            const key = `${target.kind}:${target.id}`;
            try {
                return {
                    key,
                    ...(await updateScheduleTarget(request, target)),
                };
            } catch (error) {
                if (error instanceof ScheduleTaskSubmissionError) {
                    return { key, success: false, message: error.message };
                }
                console.error('Failed to update a task in the schedule batch', {
                    action: request.type,
                    taskKey: key,
                    error,
                });
                return {
                    key,
                    success: false,
                    message:
                        'Osvježi raspored i provjeri stanje zadatka prije ponovnog pokušaja.',
                };
            }
        },
    );
    // A task can commit before a later notification fails. Refresh the schedule
    // even if its action threw before reaching its normal revalidation.
    revalidatePath(KnownPages.Schedule);
    return results;
}
