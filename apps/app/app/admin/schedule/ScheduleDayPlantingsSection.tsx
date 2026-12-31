import { getAssignableFarmUsersByRaisedBedFieldIds } from '@gredice/storage';
import { Stack } from '@gredice/ui/Stack';
import { Typography } from '@gredice/ui/Typography';
import { RaisedBedPlantingScheduleSection } from './RaisedBedPlantingScheduleSection';
import { ScheduleDayPlantingsBulkActions } from './ScheduleDayPlantingsBulkActions';
import { getScheduleDayData, getSchedulePlantSorts } from './scheduleData';
import { scheduleBedFields } from './schedulePresentation';
import {
    activePlantCycleEventId,
    activePlantCycleVersionEventId,
    canReschedulePlantingTask,
    groupRaisedBedsForSchedule,
    isFieldApproved,
    isFieldBlocked,
    isFieldCompleted,
    isFieldPendingVerification,
} from './scheduleShared';
import { buildAdminSelectedPlantingScheduleItem } from './selectedPlantingSchedulePresentation';

interface ScheduleDayPlantingsSectionProps {
    isToday: boolean;
    date: Date;
}

export async function getScheduleDayPlantingsSection({
    isToday,
    date,
}: ScheduleDayPlantingsSectionProps) {
    const [
        {
            dateKey,
            raisedBeds,
            scheduledFields,
            scheduledSelectedPlantings,
            timeZone,
        },
        plantSorts,
    ] = await Promise.all([
        getScheduleDayData(date, isToday),
        getSchedulePlantSorts(),
    ]);
    if (
        scheduledFields.length === 0 &&
        scheduledSelectedPlantings.length === 0
    ) {
        return null;
    }

    const affectedRaisedBedIds = [
        ...new Set([
            ...scheduledFields.map((field) => field.raisedBedId),
            ...scheduledSelectedPlantings.flatMap(({ planting }) =>
                planting.memberships.map(
                    (membership) => membership.raisedBedField.raisedBedId,
                ),
            ),
        ]),
    ];
    const selectedAnchorFieldIds = scheduledSelectedPlantings.flatMap(
        ({ planting }) => {
            const anchorMembership = planting.memberships.find(
                (membership) => membership.isAnchor,
            );
            return anchorMembership ? [anchorMembership.raisedBedFieldId] : [];
        },
    );
    const assignableFarmUsersByRaisedBedFieldId =
        await getAssignableFarmUsersByRaisedBedFieldIds([
            ...new Set([
                ...scheduledFields.map((field) => field.id),
                ...selectedAnchorFieldIds,
            ]),
        ]);
    const raisedBedGroups = groupRaisedBedsForSchedule(
        raisedBeds,
        affectedRaisedBedIds,
    );
    const customerBedIds = new Set(
        raisedBeds.filter((bed) => bed.accountId).map((bed) => bed.id),
    );

    const dayFieldsToApprove = scheduledFields
        .filter(
            (field) =>
                !isFieldBlocked(field.plantStatus) &&
                !isFieldApproved(field.plantStatus) &&
                !isFieldPendingVerification(field.plantStatus) &&
                !isFieldCompleted(field.plantStatus) &&
                !!field.assignedUserId,
        )
        .flatMap((field) => {
            const expectedPlantCycleEventId = activePlantCycleEventId(field);
            const expectedPlantCycleVersionEventId =
                activePlantCycleVersionEventId(field);
            return expectedPlantCycleEventId &&
                expectedPlantCycleVersionEventId &&
                field.plantSortId
                ? [
                      {
                          id: field.id,
                          raisedBedId: field.raisedBedId,
                          positionIndex: field.positionIndex,
                          expectedPlantCycleEventId,
                          expectedPlantCycleVersionEventId,
                          expectedPlantSortId: field.plantSortId,
                          label: `${field.positionIndex + 1}`,
                      },
                  ]
                : [];
        });

    const dayFieldsToAssign = scheduledFields
        .filter(
            (field) =>
                !field.assignedUserId &&
                !isFieldBlocked(field.plantStatus) &&
                !isFieldCompleted(field.plantStatus) &&
                !isFieldPendingVerification(field.plantStatus),
        )
        .flatMap((field) => {
            const expectedPlantCycleEventId = activePlantCycleEventId(field);
            const expectedPlantCycleVersionEventId =
                activePlantCycleVersionEventId(field);
            return expectedPlantCycleEventId &&
                expectedPlantCycleVersionEventId &&
                field.plantSortId
                ? [
                      {
                          id: field.id,
                          expectedPlantCycleEventId,
                          expectedPlantCycleVersionEventId,
                          expectedPlantSortId: field.plantSortId,
                          farmUsers:
                              assignableFarmUsersByRaisedBedFieldId[field.id] ??
                              [],
                          assignmentRequired: field.plantStatus === 'planned',
                      },
                  ]
                : [];
        });
    const dayFieldsToReschedule = scheduledFields
        .filter(
            (field) =>
                !isFieldApproved(field.plantStatus) &&
                canReschedulePlantingTask(field.plantStatus),
        )
        .flatMap((field) => {
            const expectedPlantCycleEventId = activePlantCycleEventId(field);
            const expectedPlantCycleVersionEventId =
                activePlantCycleVersionEventId(field);
            return expectedPlantCycleEventId &&
                expectedPlantCycleVersionEventId &&
                field.plantSortId
                ? [
                      {
                          id: field.id,
                          raisedBedId: field.raisedBedId,
                          positionIndex: field.positionIndex,
                          expectedPlantCycleEventId,
                          expectedPlantCycleVersionEventId,
                          expectedPlantSortId: field.plantSortId,
                      },
                  ]
                : [];
        });
    const dayFieldsToCancel = scheduledFields
        .filter(
            (field) =>
                !isFieldBlocked(field.plantStatus) &&
                !isFieldCompleted(field.plantStatus) &&
                !isFieldPendingVerification(field.plantStatus),
        )
        .flatMap((field) => {
            const expectedPlantCycleEventId = activePlantCycleEventId(field);
            const expectedPlantCycleVersionEventId =
                activePlantCycleVersionEventId(field);
            return expectedPlantCycleEventId &&
                expectedPlantCycleVersionEventId &&
                field.plantSortId
                ? [
                      {
                          id: field.id,
                          raisedBedId: field.raisedBedId,
                          positionIndex: field.positionIndex,
                          expectedPlantCycleEventId,
                          expectedPlantCycleVersionEventId,
                          expectedPlantSortId: field.plantSortId,
                          label: `${field.positionIndex + 1}`,
                          notifiesCustomer: customerBedIds.has(
                              field.raisedBedId,
                          ),
                      },
                  ]
                : [];
        });

    return {
        actions: (
            <>
                <div className="border-t px-3 pt-2 text-xs font-medium text-muted-foreground">
                    Sijanje
                </div>
                <ScheduleDayPlantingsBulkActions
                    dateKey={dateKey}
                    fieldsToApprove={dayFieldsToApprove}
                    fieldsToAssign={dayFieldsToAssign}
                    fieldsToReschedule={dayFieldsToReschedule}
                    fieldsToCancel={dayFieldsToCancel}
                />
            </>
        ),
        content: (
            <Stack spacing={4}>
                <Typography level="h6">Sijanje</Typography>
                {raisedBedGroups.map(
                    ({ key, physicalId, raisedBeds: beds }) => {
                        const bedIds = new Set(beds.map((bed) => bed.id));
                        const firstBedId = beds[0].id;
                        const selectedPlantingItems =
                            scheduledSelectedPlantings.flatMap(
                                ({ planting, raisedBedId }) => {
                                    if (!bedIds.has(raisedBedId)) {
                                        return [];
                                    }
                                    const physicalPositionNumbers =
                                        planting.memberships.flatMap(
                                            (membership) => {
                                                if (
                                                    !bedIds.has(
                                                        membership
                                                            .raisedBedField
                                                            .raisedBedId,
                                                    )
                                                ) {
                                                    return [];
                                                }
                                                return [
                                                    membership.raisedBedField
                                                        .positionIndex +
                                                        (membership
                                                            .raisedBedField
                                                            .raisedBedId ===
                                                        firstBedId
                                                            ? 1
                                                            : 10),
                                                ];
                                            },
                                        );
                                    const plantName = plantSorts.get(
                                        planting.plantSortId,
                                    )?.name;
                                    const item =
                                        buildAdminSelectedPlantingScheduleItem({
                                            physicalPositionNumbers,
                                            planting,
                                            plantName,
                                            raisedBedId,
                                        });
                                    return item
                                        ? [
                                              {
                                                  ...item,
                                                  coverUrl: plantSorts.get(
                                                      item.identity
                                                          .expectedPlantSortId,
                                                  )?.coverUrl,
                                              },
                                          ]
                                        : [];
                                },
                            );
                        return (
                            <RaisedBedPlantingScheduleSection
                                key={key}
                                dateKey={dateKey}
                                timeZone={timeZone}
                                physicalId={physicalId}
                                firstBedId={firstBedId}
                                notifiesCustomer={customerBedIds.has(
                                    firstBedId,
                                )}
                                scheduledFields={scheduleBedFields(
                                    beds,
                                    scheduledFields,
                                    plantSorts,
                                )}
                                scheduledSelectedPlantings={
                                    selectedPlantingItems
                                }
                                assignableFarmUsersByRaisedBedFieldId={
                                    assignableFarmUsersByRaisedBedFieldId
                                }
                            />
                        );
                    },
                )}
            </Stack>
        ),
    };
}
