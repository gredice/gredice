import {
    type EntityStandardized,
    getAssignableFarmUsersByRaisedBedFieldIds,
    type RaisedBedFieldAssignableFarmUser,
} from '@gredice/storage';
import { CompletePlantingModal } from './CompletePlantingModal';
import type { FarmScheduleEntry } from './FarmScheduleList';
import { FarmSchedulePlantingTaskCard } from './FarmSchedulePlantingTaskCard';
import { FarmScheduleSelectedPlantingTaskCard } from './FarmScheduleSelectedPlantingTaskCard';
import { FarmScheduleTaskLinks } from './FarmScheduleTaskLinks';
import { FarmScheduleTaskRow } from './FarmScheduleTaskRow';
import type {
    FarmScheduleDayData,
    FarmSchedulePlantingsDayData,
} from './scheduleData';
import {
    getAssignmentText,
    getScheduleLocation,
    getScheduleLocationLabel,
    getTaskImage,
    type ScheduleEntryContext,
} from './scheduleEntry';
import {
    buildFarmSchedulePlantingLabel,
    buildFarmScheduleSelectedPlantingLabel,
    getRecommendedPlantCountPerField,
} from './schedulePlantingPresentation';
import {
    compareScheduleDates,
    getFieldPhysicalPositionIndex,
    PLANTING_TASK_DURATION_MINUTES,
} from './scheduleShared';
import { getSchedulePlantingTaskAssignment } from './scheduleTaskAssignment';
import { getSchedulePlantingTaskIdentity } from './scheduleTaskIdentity';
import { getScheduleTaskAnchorId } from './scheduleTaskIds';
import { buildScheduleTaskGuidanceHref } from './scheduleTaskNavigation';
import {
    getPlantingTaskState,
    getSelectedPlantingTaskState,
} from './scheduleTaskState';

type FarmRaisedBedField = FarmScheduleDayData['scheduledFields'][number];

function buildFieldLabel(
    field: FarmRaisedBedField,
    plantSortById: Map<number, EntityStandardized>,
) {
    const sort = field.plantSortId
        ? plantSortById.get(field.plantSortId)
        : null;

    return buildFarmSchedulePlantingLabel({
        plantName: sort?.information?.name,
        recommendedPlantCount: getRecommendedPlantCountPerField(sort),
        sowingLocation: field.sowingLocation,
    });
}

async function getAssignedUserByFieldId(
    scheduledFields: FarmSchedulePlantingsDayData['scheduledFields'],
) {
    const assignedFields = scheduledFields.filter(
        (field) => field.assignedUserId,
    );
    if (assignedFields.length === 0) {
        return new Map<number, RaisedBedFieldAssignableFarmUser>();
    }

    const assignableFarmUsersByRaisedBedFieldId =
        await getAssignableFarmUsersByRaisedBedFieldIds(
            assignedFields.map((field) => field.id),
        );
    const assignedUserByFieldId = new Map<
        number,
        RaisedBedFieldAssignableFarmUser
    >();
    for (const field of assignedFields) {
        if (!field.assignedUserId) {
            continue;
        }
        const assignedUser = (
            assignableFarmUsersByRaisedBedFieldId[field.id] ?? []
        ).find((user) => user.id === field.assignedUserId);
        if (assignedUser) {
            assignedUserByFieldId.set(field.id, assignedUser);
        }
    }

    return assignedUserByFieldId;
}

export function buildPlantingEntries({
    dayData,
    groupById,
    multipleFarms,
    plantSortById,
    photos,
    selectedDateKey,
    userId,
}: ScheduleEntryContext): FarmScheduleEntry[] {
    const { scheduledFields, scheduledSelectedPlantings } = dayData;
    const assignedUserByFieldIdPromise =
        getAssignedUserByFieldId(scheduledFields);
    const tasks = [
        ...scheduledFields.map((field) => ({
            kind: 'planting' as const,
            id: field.id,
            raisedBedId: field.raisedBedId,
            date: field.plantScheduledDate,
            field,
        })),
        ...scheduledSelectedPlantings.map(({ planting, raisedBedId }) => ({
            kind: 'selected' as const,
            id: planting.id,
            raisedBedId,
            date: planting.selectedTask?.scheduledDate,
            planting,
        })),
    ];
    const entries: FarmScheduleEntry[] = [];
    for (const task of tasks.sort((a, b) =>
        compareScheduleDates(a.date, b.date),
    )) {
        const { id, kind, raisedBedId, date } = task;
        const group = groupById.get(raisedBedId);
        if (!group) continue;
        const field = task.kind === 'planting' ? task.field : undefined;
        const planting = task.kind === 'selected' ? task.planting : undefined;
        const target = field ?? planting?.selectedTask;
        if (!target) continue;
        const state = field
            ? getPlantingTaskState(field.plantStatus)
            : planting?.selectedTask
              ? getSelectedPlantingTaskState(planting.selectedTask.status)
              : null;
        if (!state) continue;
        const sortId = field?.plantSortId ?? planting?.plantSortId;
        const plantSort = sortId ? plantSortById.get(sortId) : undefined;
        const positions = (
            field
                ? [field]
                : (planting?.memberships
                      .filter(
                          (member) =>
                              !member.isDeleted &&
                              !member.raisedBedField.isDeleted,
                      )
                      .map(({ raisedBedField }) => raisedBedField) ?? [])
        )
            .map((member) =>
                getFieldPhysicalPositionIndex(member, group.raisedBeds),
            )
            .sort((a, b) => a - b);
        const label = planting
            ? buildFarmScheduleSelectedPlantingLabel({
                  plantCount: planting.plantCount,
                  plantName: plantSort?.information?.name,
                  plantsPerAxis: planting.plantsPerAxis,
                  selectedSeedingDistanceCm: planting.selectedSeedingDistanceCm,
                  sowingLocation: target.sowingLocation,
                  spanColumns: planting.spanColumns,
                  spanRows: planting.spanRows,
              })
            : field
              ? buildFieldLabel(field, plantSortById)
              : 'Sijanje';
        const [title, ...destination] = label.split(' · ');
        const assignment = getSchedulePlantingTaskAssignment(target, userId);
        const location = getScheduleLocationLabel(
            multipleFarms,
            group.raisedBeds[0].farmId,
            group.physicalId ?? raisedBedId,
        );
        const entry = {
            id: getScheduleTaskAnchorId(kind, id),
            assignment,
            label: title,
            taskLocation: getScheduleLocation(location, positions),
            locationId: `bed-${group.raisedBeds[0].id}`,
            location,
            action: 'Sijanje',
            priority: 2,
            durationMinutes: PLANTING_TASK_DURATION_MINUTES,
            state,
        };
        const summary = {
            taskId: entry.id,
            location: entry.taskLocation,
            durationMinutes: entry.durationMinutes,
            assignment: getAssignmentText(assignment),
            imageUrl: getTaskImage(plantSort),
            sowingDestination: [
                target.sowingLocation === 'greenhouse'
                    ? 'Staklenik'
                    : 'Gredica',
                ...destination,
            ].join(' · '),
        };
        const identity = field ? getSchedulePlantingTaskIdentity(field) : null;
        const links = (
            <FarmScheduleTaskLinks
                group={group}
                raisedBedId={raisedBedId}
                positions={positions}
                photos={photos}
                sortId={sortId}
                plantingId={planting?.id}
                guidanceHref={
                    plantSort
                        ? field
                            ? buildScheduleTaskGuidanceHref({
                                  dateKey: selectedDateKey,
                                  guidancePath: `/plants/${plantSort.id}`,
                                  taskId: field.id,
                              })
                            : `/plants/${plantSort.id}`
                        : undefined
                }
            />
        );
        entries.push({
            ...entry,
            row: (
                <FarmScheduleTaskRow
                    entry={entry}
                    summary={summary}
                    label={title}
                    date={date}
                >
                    {field && (
                        <FarmSchedulePlantingTaskCard
                            field={field}
                            label={title}
                            summary={summary}
                            plantingIdentity={identity}
                            plantSort={plantSort}
                            userId={userId}
                            selectedDateKey={selectedDateKey}
                            assignedUserByFieldIdPromise={
                                assignedUserByFieldIdPromise
                            }
                            positionNumber={positions[0]}
                            raisedBedLabel={entry.location}
                            completionAction={
                                identity ? (
                                    <CompletePlantingModal
                                        {...identity}
                                        label={title}
                                        summary={summary}
                                        raisedBedId={raisedBedId}
                                        positionIndex={field.positionIndex}
                                    />
                                ) : undefined
                            }
                        >
                            {links}
                        </FarmSchedulePlantingTaskCard>
                    )}
                    {planting && (
                        <FarmScheduleSelectedPlantingTaskCard
                            label={title}
                            summary={summary}
                            physicalPositionNumbers={positions}
                            planting={planting}
                            plantSort={plantSort}
                            raisedBedLabel={entry.location}
                            userId={userId}
                        >
                            {links}
                        </FarmScheduleSelectedPlantingTaskCard>
                    )}
                </FarmScheduleTaskRow>
            ),
        });
    }
    return entries;
}
