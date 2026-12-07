'use client';

import type { OperationAssignedUser } from '@gredice/storage';
import { bulkScheduleAction } from '../../(actions)/bulkScheduleActions';
import type {
    BulkFieldTarget,
    BulkOperationTarget,
    BulkScheduleCommand,
    BulkScheduleRequest,
} from './bulkScheduleActionModel';
import {
    createOperationAssignedUsers,
    parseScheduledDateInput,
} from './scheduleOptimisticHelpers';
import {
    type OperationOptimisticPatch,
    type RaisedBedFieldOptimisticPatch,
    useOptimisticScheduleActions,
} from './useOptimisticScheduleActions';

type OperationTarget = BulkOperationTarget & {
    farmUsers?: Parameters<typeof createOperationAssignedUsers>[1];
    assignedUsers?: OperationAssignedUser[];
};

function operationPatch(
    command: BulkScheduleCommand,
    operation: OperationTarget,
): OperationOptimisticPatch {
    switch (command.type) {
        case 'approve':
            return { isAccepted: true };
        case 'assign': {
            const { assignedUserIds } = command;
            const assignedUsers = createOperationAssignedUsers(
                assignedUserIds,
                operation.farmUsers ?? [],
                operation.assignedUsers,
            );
            return {
                assignedUser: assignedUsers[0] ?? null,
                assignedUserId: assignedUserIds[0] ?? null,
                assignedUserIds,
                assignedUsers,
            };
        }
        case 'reschedule':
            return {
                scheduledDate: parseScheduledDateInput(command.scheduledDate),
            };
        case 'cancel':
            return { status: 'canceled' };
    }
}

function fieldPatch(
    command: BulkScheduleCommand,
): RaisedBedFieldOptimisticPatch {
    switch (command.type) {
        case 'approve':
            return { plantStatus: 'planned' };
        case 'assign':
            return {
                assignedUserId: command.assignedUserIds[0] ?? null,
                assignedUserIds: command.assignedUserIds,
            };
        case 'reschedule':
            return {
                plantScheduledDate: parseScheduledDateInput(
                    command.scheduledDate,
                ),
            };
        case 'cancel':
            return { isDeleted: true };
    }
}

export function useBulkScheduleAction(
    fields: BulkFieldTarget[],
    operations: OperationTarget[],
) {
    const { runOptimisticAction } = useOptimisticScheduleActions();

    return (command: BulkScheduleCommand) =>
        runOptimisticAction({
            operationPatches: operations.map((operation) => ({
                id: operation.id,
                patch: operationPatch(command, operation),
            })),
            fieldPatches: fields.map(({ id }) => ({
                id,
                patch: fieldPatch(command),
            })),
            action: (getVersion) =>
                bulkScheduleAction({
                    ...command,
                    targets: [
                        ...operations.map<
                            BulkScheduleRequest['targets'][number]
                        >(({ id, entityId, taskVersionEventId }) => ({
                            kind: 'operation',
                            id,
                            entityId,
                            taskVersionEventId: getVersion(
                                `operation:${id}`,
                                taskVersionEventId,
                            ),
                        })),
                        ...fields.map<BulkScheduleRequest['targets'][number]>(
                            ({
                                id,
                                expectedPlantCycleEventId,
                                expectedPlantCycleVersionEventId,
                                expectedPlantSortId,
                            }) => ({
                                kind: 'field',
                                id,
                                expectedPlantCycleEventId,
                                expectedPlantSortId,
                                expectedPlantCycleVersionEventId: getVersion(
                                    `field:${id}`,
                                    expectedPlantCycleVersionEventId,
                                ),
                            }),
                        ),
                    ],
                }),
            errorLogMessage: 'Bulk schedule request failed',
            errorAlertMessage:
                'Rezultat skupne promjene nije dostupan. Osvježi raspored i provjeri stanje zadataka.',
        });
}
