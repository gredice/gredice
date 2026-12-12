import 'server-only';

import { addCalendarDays } from '@gredice/storage';
import { getOperationLabel } from '../operations/operationUtils';
import {
    getFarmScheduleOperations,
    getFarmScheduleOperationsData,
    getFarmSchedulePendingOperations,
    getFarmScheduleRaisedBeds,
} from '../schedule/scheduleData';
import {
    getScheduleLocation,
    getScheduleLocationLabel,
    getTaskImage,
} from '../schedule/scheduleEntry';
import {
    getFarmScheduleDateKey,
    getFieldPhysicalPositionIndex,
} from '../schedule/scheduleShared';
import { getScheduleOperationTaskAssignment } from '../schedule/scheduleTaskAssignment';
import { getOperationTaskState } from '../schedule/scheduleTaskState';

// Resolve receipt details from farm-scoped schedule reads. Persisted receipts
// deliberately contain no private content or location.
export async function getSyncTasks(userId: string) {
    const [operations, pending, beds, definitions] = await Promise.all([
        getFarmScheduleOperations(userId),
        getFarmSchedulePendingOperations(userId),
        getFarmScheduleRaisedBeds(userId),
        getFarmScheduleOperationsData(),
    ]);
    const today = getFarmScheduleDateKey(new Date());
    // A local receipt survives for seven days, including across Zagreb midnight.
    const oldestReceiptDay = addCalendarDays(today, -7);
    const byId = new Map(
        [...operations, ...pending].map((operation) => [
            operation.id,
            operation,
        ]),
    );
    const definitionById = new Map(
        (definitions ?? []).map((item) => [item.id, item]),
    );
    const farmIds = new Set(
        [
            ...beds.map((bed) => bed.farmId),
            ...Array.from(byId.values(), (operation) => operation.farmId),
        ].filter((farmId) => farmId !== null),
    );
    const work = [];
    for (const operation of byId.values()) {
        const state = getOperationTaskState(operation.status);
        const receiptDate = operation.completedAt ?? operation.blockedAt;
        const date = receiptDate ?? operation.scheduledDate;
        const dateKey = date ? getFarmScheduleDateKey(new Date(date)) : today;
        const personal =
            operation.completedBy === userId || operation.blockedBy === userId;
        if (
            getScheduleOperationTaskAssignment(operation, userId) === 'other' &&
            !personal
        )
            continue;
        if (
            (state === 'completed' || state === 'blocked') &&
            dateKey < oldestReceiptDay
        ) {
            continue;
        }

        const definition = definitionById.get(operation.entityId);
        const bed = beds.find((row) => row.id === operation.raisedBedId);
        let location = getScheduleLocationLabel(
            farmIds.size > 1,
            bed?.farmId ?? operation.farmId,
            bed?.physicalId || operation.raisedBedId || undefined,
        );
        if (bed) {
            const group = beds.filter(
                (candidate) =>
                    candidate.id === bed.id ||
                    (bed.physicalId &&
                        candidate.physicalId === bed.physicalId &&
                        candidate.farmId === bed.farmId &&
                        candidate.accountId === bed.accountId &&
                        candidate.gardenId === bed.gardenId),
            );
            const field = bed.fields.find(
                (item) => item.id === operation.raisedBedFieldId,
            );
            const planting = bed.plantings.find(
                (item) => item.id === operation.plantingId,
            );
            const positions =
                planting?.memberships
                    .filter(
                        (item) =>
                            !item.isDeleted && !item.raisedBedField.isDeleted,
                    )
                    .map((item) =>
                        getFieldPhysicalPositionIndex(
                            item.raisedBedField,
                            group,
                        ),
                    )
                    .sort((a, b) => a - b) ?? [];
            if (!positions.length && field)
                positions.push(getFieldPhysicalPositionIndex(field, group));
            if (definition?.attributes?.application !== 'raisedBedFull')
                location = getScheduleLocation(location, positions);
        }
        work.push({
            operationId: operation.id,
            label: definition
                ? getOperationLabel(definition)
                : `Radnja #${operation.entityId}`,
            imageUrl: getTaskImage(definition) ?? null,
            location,
            state,
            dateKey:
                state === 'actionable' && dateKey < today ? today : dateKey,
            timestamp: receiptDate ? new Date(receiptDate).getTime() : null,
            showReceipt:
                personal &&
                (state === 'pendingVerification' ||
                    ((state === 'completed' || state === 'blocked') &&
                        dateKey === today)),
        });
    }
    return work;
}

export type SyncTask = Awaited<ReturnType<typeof getSyncTasks>>[number];
