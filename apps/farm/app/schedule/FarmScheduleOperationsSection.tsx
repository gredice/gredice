import type { EntityStandardized } from '@gredice/storage';
import { CompleteOperationModal } from './CompleteOperationModal';
import type { FarmScheduleEntry } from './FarmScheduleList';
import {
    type FarmOperationCardData,
    FarmScheduleOperationTaskCard,
} from './FarmScheduleOperationTaskCard';
import { FarmScheduleTaskLinks } from './FarmScheduleTaskLinks';
import { FarmScheduleTaskRow } from './FarmScheduleTaskRow';
import type { FarmScheduleDayData } from './scheduleData';
import {
    getAssignmentText,
    getScheduleLocation,
    getScheduleLocationLabel,
    getTaskImage,
    type ScheduleEntryContext,
} from './scheduleEntry';
import {
    buildGreenhouseTransplantingOperationLabel,
    getScheduleOperationCrop,
} from './scheduleOperationPresentation';
import {
    compareScheduleDates,
    getFieldPhysicalPositionIndex,
    getOperationDurationMinutes,
    isGroupedHarvestScheduleOperation,
    isGroupedWateringScheduleOperation,
} from './scheduleShared';
import { getScheduleOperationTaskAssignment } from './scheduleTaskAssignment';
import { getScheduleTaskAnchorId } from './scheduleTaskIds';
import { buildScheduleTaskGuidanceHref } from './scheduleTaskNavigation';
import { getOperationTaskState } from './scheduleTaskState';

type FarmRaisedBed = FarmScheduleDayData['raisedBeds'][number];
type FarmOperation = FarmScheduleDayData['scheduledOperations'][number];

type SortableOperationCard = Pick<
    FarmOperationCardData,
    'label' | 'positionNumber' | 'scheduledDate'
>;

export function compareRaisedBedScheduleOperations(
    left: SortableOperationCard,
    right: SortableOperationCard,
) {
    const dateComparison = compareScheduleDates(
        left.scheduledDate,
        right.scheduledDate,
    );
    if (dateComparison !== 0) {
        return dateComparison;
    }

    const leftPosition = left.positionNumber ?? Number.POSITIVE_INFINITY;
    const rightPosition = right.positionNumber ?? Number.POSITIVE_INFINITY;
    if (leftPosition !== rightPosition) {
        return leftPosition - rightPosition;
    }

    return left.label.localeCompare(right.label, undefined, {
        numeric: true,
    });
}

function buildOperationCardData(
    operation: FarmOperation,
    raisedBeds: FarmRaisedBed[],
    plantSortById: Map<number, EntityStandardized>,
    operationDataById: Map<number, EntityStandardized>,
    multipleFarms: boolean,
) {
    const operationData = operationDataById.get(operation.entityId);
    const raisedBed =
        operation.raisedBedId === null
            ? undefined
            : raisedBeds.find(
                  (candidate) => candidate.id === operation.raisedBedId,
              );
    const isFullRaisedBed =
        operationData?.attributes?.application === 'raisedBedFull';
    const field = raisedBed?.fields.find(
        (candidate) => candidate.id === operation.raisedBedFieldId,
    );
    const planting = isFullRaisedBed
        ? undefined
        : raisedBed?.plantings.find(
              (planting) => planting.id === operation.plantingId,
          );
    const plantingPositions =
        planting?.memberships
            .filter(
                (membership) =>
                    !membership.isDeleted &&
                    !membership.raisedBedField.isDeleted,
            )
            .map((membership) =>
                getFieldPhysicalPositionIndex(
                    membership.raisedBedField,
                    raisedBeds,
                ),
            )
            .sort((a, b) => a - b) ?? [];
    const { plantSortId, sowingLocation, plantCount } =
        getScheduleOperationCrop({
            wholeBed: isFullRaisedBed,
            plantingId: operation.plantingId,
            planting,
            field,
        });
    const sort = plantSortId ? plantSortById.get(plantSortId) : undefined;
    const physicalPositionIndex = field
        ? getFieldPhysicalPositionIndex(field, raisedBeds)
        : null;
    const operationLabel =
        operationData?.information?.label ??
        operationData?.information?.name ??
        `Radnja #${operation.entityId}`;
    const defaultLabel = `${operationLabel}${sort ? `: ${sort.information?.name ?? 'Nepoznato'}` : ''}`;

    return {
        ...operation,
        plantingId: isFullRaisedBed ? null : operation.plantingId,
        positions: isFullRaisedBed
            ? []
            : plantingPositions.length > 0
              ? plantingPositions
              : physicalPositionIndex === null
                ? []
                : [physicalPositionIndex],
        operationLabel,
        imageUrl: getTaskImage(operationData) ?? getTaskImage(sort),
        plantSortId,
        durationMinutes: getOperationDurationMinutes(operationData),
        label:
            buildGreenhouseTransplantingOperationLabel({
                operationEntityId: operation.entityId,
                operationLabel,
                plantSort: sort,
                sowingLocation,
                plantCount,
            }) ??
            (planting
                ? `${defaultLabel} · Broj biljaka: ${plantCount ?? '—'}`
                : defaultLabel),
        positionNumber: isFullRaisedBed
            ? null
            : (plantingPositions[0] ?? physicalPositionIndex),
        raisedBedLabel: getScheduleLocationLabel(
            multipleFarms,
            raisedBed?.farmId ?? operation.farmId,
            raisedBed?.physicalId ?? raisedBed?.id,
        ),
    };
}

export function buildOperationEntries({
    accountId,
    dayData,
    groupById,
    multipleFarms,
    plantSortById,
    operationDataById,
    groupPriorityOperations,
    photos,
    selectedDateKey,
    sessionIncarnation,
    userId,
}: ScheduleEntryContext & {
    accountId: string;
    operationDataById: Map<number, EntityStandardized>;
    groupPriorityOperations: boolean;
    sessionIncarnation: string;
}): FarmScheduleEntry[] {
    return dayData.scheduledOperations
        .flatMap((operation) => {
            const group =
                operation.raisedBedId === null
                    ? undefined
                    : groupById.get(operation.raisedBedId);
            if (
                !group &&
                (operation.raisedBedId !== null || operation.farmId === null)
            )
                return [];
            return [
                buildOperationCardData(
                    operation,
                    group?.raisedBeds ?? [],
                    plantSortById,
                    operationDataById,
                    multipleFarms,
                ),
            ];
        })
        .sort(compareRaisedBedScheduleOperations)
        .map((operation) => {
            const operationData = operationDataById.get(operation.entityId);
            const group =
                operation.raisedBedId === null
                    ? undefined
                    : groupById.get(operation.raisedBedId);
            const assignment = getScheduleOperationTaskAssignment(
                operation,
                userId,
            );
            const watering =
                groupPriorityOperations &&
                isGroupedWateringScheduleOperation(operation, operationData);
            const harvest =
                groupPriorityOperations &&
                isGroupedHarvestScheduleOperation(operation, operationData);
            const action = watering
                ? 'Zalijevanje'
                : harvest
                  ? 'Berba'
                  : /^Inventura\b/iu.test(operation.operationLabel)
                    ? 'Inventura'
                    : operation.operationLabel;
            const entry = {
                id: getScheduleTaskAnchorId('operation', operation.id),
                assignment,
                label: operation.label,
                taskLocation: getScheduleLocation(
                    operation.raisedBedLabel,
                    operation.positions,
                ),
                locationId: group
                    ? `bed-${group.raisedBeds[0].id}`
                    : `farm-${operation.farmId}`,
                location: operation.raisedBedLabel,
                action,
                priority: watering ? 0 : harvest ? 1 : 2,
                durationMinutes: operation.durationMinutes,
                state: getOperationTaskState(operation.status),
            };
            const summary = {
                taskId: entry.id,
                location: entry.taskLocation,
                assignment: getAssignmentText(assignment),
                durationMinutes: entry.durationMinutes,
                requestNote: operation.requestNote,
                imageUrl: operation.imageUrl,
            };
            return {
                ...entry,
                row: (
                    <FarmScheduleTaskRow
                        entry={entry}
                        summary={summary}
                        label={operation.label}
                        date={operation.scheduledDate}
                    >
                        <FarmScheduleOperationTaskCard
                            summary={summary}
                            completionAction={
                                <CompleteOperationModal
                                    accountId={accountId}
                                    expectedEntityId={operation.entityId}
                                    expectedTaskVersionEventId={
                                        operation.taskVersionEventId
                                    }
                                    operationId={operation.id}
                                    label={operation.label}
                                    summary={summary}
                                    sessionIncarnation={sessionIncarnation}
                                    userId={userId}
                                    conditions={operationData?.conditions}
                                />
                            }
                            operation={operation}
                            operationData={operationData}
                            selectedDateKey={selectedDateKey}
                            userId={userId}
                        >
                            <FarmScheduleTaskLinks
                                group={group}
                                raisedBedId={operation.raisedBedId}
                                positions={operation.positions}
                                plantingId={operation.plantingId}
                                sortId={operation.plantSortId}
                                photos={photos}
                                guidanceHref={
                                    operationData
                                        ? buildScheduleTaskGuidanceHref({
                                              dateKey: selectedDateKey,
                                              guidancePath: `/operations/${operation.entityId}`,
                                              taskId: operation.id,
                                          })
                                        : undefined
                                }
                            />
                        </FarmScheduleOperationTaskCard>
                    </FarmScheduleTaskRow>
                ),
            };
        });
}
