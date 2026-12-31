import {
    getAssignableFarmUsersByOperationIds,
    getFarms,
    RAISED_BED_PHOTO_OPERATION_NAME,
} from '@gredice/storage';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import {
    type BulkPhotoOperationTarget,
    isRaisedBedPhotoOperationInformation,
} from './bulkPhotoOperationImportModel';
import { FarmOperationsScheduleSection } from './FarmOperationsScheduleSection';
import { RaisedBedOperationsScheduleSection } from './RaisedBedOperationsScheduleSection';
import { ScheduleDayOperationsBulkActions } from './ScheduleDayOperationsBulkActions';
import {
    getScheduleDayData,
    getScheduleOperationsData,
    getSchedulePlantSorts,
} from './scheduleData';
import { scheduleBedOperations } from './schedulePresentation';
import {
    canAcceptOperationTask,
    canRescheduleOperationTask,
    groupRaisedBedsForSchedule,
    isOperationBlocked,
    isOperationCancelled,
    isOperationCompleted,
    isOperationPendingVerification,
} from './scheduleShared';

interface ScheduleDayOperationsSectionProps {
    isToday: boolean;
    date: Date;
}

export async function getScheduleDayOperationsSection({
    isToday,
    date,
}: ScheduleDayOperationsSectionProps) {
    const [
        { dateKey, raisedBeds, scheduledOperations, timeZone },
        plantSorts,
        definitions,
    ] = await Promise.all([
        getScheduleDayData(date, isToday),
        getSchedulePlantSorts(),
        getScheduleOperationsData(),
    ]);
    if (scheduledOperations.length === 0) {
        return null;
    }

    const entityIds = new Set(
        scheduledOperations.map((operation) => operation.entityId),
    );
    const operationsData = definitions.filter(({ id }) => entityIds.has(id));
    const affectedRaisedBedIds = [
        ...new Set(
            scheduledOperations
                .map((operation) => operation.raisedBedId)
                .filter((id): id is number => id !== null),
        ),
    ];
    const raisedBedGroups = groupRaisedBedsForSchedule(
        raisedBeds,
        affectedRaisedBedIds,
    );
    const farmOperations = scheduledOperations.filter(
        (operation) =>
            typeof operation.farmId === 'number' &&
            operation.raisedBedId === null,
    );
    const operationFarmIds = new Set(
        farmOperations
            .map((operation) => operation.farmId)
            .filter((farmId): farmId is number => typeof farmId === 'number'),
    );
    const [assignableFarmUsersByOperationId, farms] = await Promise.all([
        getAssignableFarmUsersByOperationIds(
            scheduledOperations.map((operation) => operation.id),
        ),
        operationFarmIds.size ? getFarms() : [],
    ]);
    const operationFarms = farms
        .filter((farm) => operationFarmIds.has(farm.id))
        .map((farm) => ({ id: farm.id, name: farm.name }));

    const photoOperationEntityIds = new Set(
        operationsData
            .filter((operationData) =>
                isRaisedBedPhotoOperationInformation(
                    operationData.information,
                    RAISED_BED_PHOTO_OPERATION_NAME,
                ),
            )
            .map((operationData) => operationData.id),
    );
    const raisedBedPhysicalIdById = new Map<number, string>();
    for (const raisedBed of raisedBeds) {
        if (raisedBed.physicalId) {
            raisedBedPhysicalIdById.set(raisedBed.id, raisedBed.physicalId);
        }
    }
    const photoOperationTargets = scheduledOperations
        .flatMap((operation): BulkPhotoOperationTarget[] => {
            const physicalId = operation.raisedBedId
                ? raisedBedPhysicalIdById.get(operation.raisedBedId)
                : undefined;
            if (
                !physicalId ||
                !photoOperationEntityIds.has(operation.entityId) ||
                !operation.isAccepted ||
                (operation.status !== 'new' && operation.status !== 'planned')
            ) {
                return [];
            }

            return [
                {
                    operationId: operation.id,
                    expectedEntityId: operation.entityId,
                    expectedTaskVersionEventId: operation.taskVersionEventId,
                    physicalId,
                    notifiesCustomer: Boolean(operation.accountId),
                },
            ];
        })
        .sort((left, right) =>
            left.physicalId.localeCompare(right.physicalId, undefined, {
                numeric: true,
            }),
        );

    const dayOperationsToApprove = scheduledOperations
        .filter(
            (operation) =>
                !operation.isAccepted &&
                canAcceptOperationTask(operation.status) &&
                !!operation.assignedUserId,
        )
        .map((operation) => ({
            id: operation.id,
            entityId: operation.entityId,
            taskVersionEventId: operation.taskVersionEventId,
            label: operation.entityId.toString(),
        }));

    const dayOperationsToAssign = scheduledOperations
        .filter(
            (operation) =>
                !operation.assignedUserId &&
                !isOperationBlocked(operation.status) &&
                !isOperationCompleted(operation.status) &&
                !isOperationCancelled(operation.status),
        )
        .map((operation) => ({
            id: operation.id,
            entityId: operation.entityId,
            taskVersionEventId: operation.taskVersionEventId,
            farmUsers: assignableFarmUsersByOperationId[operation.id] ?? [],
            assignmentRequired: operation.isAccepted,
        }));
    const dayOperationsToReschedule = scheduledOperations
        .filter(
            (operation) =>
                !operation.isAccepted &&
                canRescheduleOperationTask(operation.status),
        )
        .map((operation) => ({
            id: operation.id,
            entityId: operation.entityId,
            taskVersionEventId: operation.taskVersionEventId,
        }));
    const dayOperationsToCancel = scheduledOperations
        .filter(
            (operation) =>
                !isOperationBlocked(operation.status) &&
                !isOperationCompleted(operation.status) &&
                !isOperationPendingVerification(operation.status) &&
                !isOperationCancelled(operation.status) &&
                operation.status !== 'failed',
        )
        .map((operation) => ({
            id: operation.id,
            entityId: operation.entityId,
            taskVersionEventId: operation.taskVersionEventId,
            label: operation.entityId.toString(),
            notifiesCustomer: Boolean(operation.accountId),
        }));

    return {
        actions: (
            <>
                <div className="border-t px-3 pt-2 text-xs font-medium text-muted-foreground">
                    Radnje
                </div>
                <ScheduleDayOperationsBulkActions
                    dateKey={dateKey}
                    photoOperationTargets={photoOperationTargets}
                    operationsToApprove={dayOperationsToApprove}
                    operationsToAssign={dayOperationsToAssign}
                    operationsToReschedule={dayOperationsToReschedule}
                    operationsToCancel={dayOperationsToCancel}
                />
            </>
        ),
        content: (
            <Stack spacing={4}>
                <Typography level="h6">Radnje</Typography>
                {raisedBedGroups.map(
                    ({ key, physicalId, raisedBeds: beds }) => {
                        return (
                            <RaisedBedOperationsScheduleSection
                                key={key}
                                dateKey={dateKey}
                                timeZone={timeZone}
                                physicalId={physicalId}
                                firstBedId={beds[0].id}
                                scheduledOperations={scheduleBedOperations(
                                    beds,
                                    scheduledOperations,
                                    plantSorts,
                                )}
                                operationsData={operationsData}
                                assignableFarmUsersByOperationId={
                                    assignableFarmUsersByOperationId
                                }
                            />
                        );
                    },
                )}
                {operationFarms.map((farm) => (
                    <FarmOperationsScheduleSection
                        key={farm.id}
                        dateKey={dateKey}
                        timeZone={timeZone}
                        farm={farm}
                        scheduledOperations={farmOperations.filter(
                            (operation) => operation.farmId === farm.id,
                        )}
                        operationsData={operationsData}
                        assignableFarmUsersByOperationId={
                            assignableFarmUsersByOperationId
                        }
                    />
                ))}
            </Stack>
        ),
    };
}
