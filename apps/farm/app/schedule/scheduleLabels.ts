import {
    buildHarvestTraceGroupPublicUrl,
    buildHarvestTracePublicUrl,
} from '@gredice/client';
import {
    getHarvestDayKey,
    groupConsecutiveHarvestFields,
} from '@gredice/js/harvests';
import { calculatePlantsPerField } from '@gredice/js/plants';
import type { FieldOperationLabelData } from '@gredice/label-printer';
import {
    createOrGetHarvestTraceGroup,
    createOrGetHarvestTraceLink,
    createOrGetSelectedPlantingHarvestTraceLink,
    type EntityStandardized,
} from '@gredice/storage';
import type { FarmScheduleDayData } from './scheduleData';
import { formatScheduleLabelDate } from './scheduleLabelDate';
import {
    findHarvestLabelPlantCycleAtDate,
    isHarvestLabelEligible,
} from './scheduleLabelEligibility';
import {
    getFieldPhysicalPositionIndex,
    groupRaisedBedsForSchedule,
} from './scheduleShared';
import {
    buildSelectedPlantingSowingLabels,
    SOWING_LABEL_PLANT_LIMIT,
} from './selectedPlantingSowingLabels';

type FarmRaisedBed = FarmScheduleDayData['raisedBeds'][number];
type FarmRaisedBedField = FarmScheduleDayData['scheduledFields'][number];
type FarmOperation = FarmScheduleDayData['scheduledOperations'][number];
type SowingLabelField = FarmRaisedBedField & {
    physicalPositionIndex: number;
};
type HarvestLabelField = FarmRaisedBed['fields'][number];
export type SchedulePrintLabel = FieldOperationLabelData & {
    farmId?: FarmRaisedBed['farmId'];
};
type HarvestPrintLabel = SchedulePrintLabel & {
    harvestGroup?: { groupKey: string; position: number };
};

function getEntityById(entities: EntityStandardized[] | null | undefined) {
    const entityById = new Map<number, EntityStandardized>();
    if (!entities) {
        return entityById;
    }

    for (const entity of entities) {
        entityById.set(entity.id, entity);
    }

    return entityById;
}

function getPlantsPerFieldCount(
    plantSort: EntityStandardized | null | undefined,
) {
    const seedingDistance =
        plantSort?.information?.plant?.attributes?.seedingDistance;
    return typeof seedingDistance === 'number'
        ? calculatePlantsPerField(
              seedingDistance,
              plantSort?.information?.name ??
                  `Plant sort #${plantSort?.id.toString() ?? 'unknown'}`,
          ).totalPlants
        : null;
}

function formatPieceCountLabel(count: number) {
    return `${count} ${count === 1 ? 'KOMAD' : 'KOMADA'}`;
}

function formatFieldRange(fields: SowingLabelField[]) {
    const positions = fields.map((field) => field.physicalPositionIndex);
    const firstPosition = positions.at(0);
    const lastPosition = positions.at(-1);

    if (firstPosition === undefined || lastPosition === undefined) {
        return '';
    }

    return firstPosition === lastPosition
        ? firstPosition.toString()
        : `${firstPosition}-${lastPosition}`;
}

function addSowingLabel(
    labels: FieldOperationLabelData[],
    physicalId: string,
    fields: SowingLabelField[],
    plantCount: number,
    plantSortName: string,
    dateLabel: string,
) {
    labels.push({
        raisedBedPhysicalId: physicalId,
        fieldLabel: formatFieldRange(fields),
        detailLabel: formatPieceCountLabel(plantCount),
        plantSortName,
        dateLabel,
    });
}

function buildSowingLabelsForFields(
    fields: SowingLabelField[],
    physicalId: string,
    plantSortById: Map<number, EntityStandardized>,
    dateLabel: string,
) {
    const labels: FieldOperationLabelData[] = [];
    let activeFields: SowingLabelField[] = [];
    let activePlantSortId: number | null = null;
    let activePlantSortName = '';
    let activePlantCount = 0;

    function flushActiveLabel() {
        if (activeFields.length === 0 || !activePlantSortName) {
            activeFields = [];
            activePlantSortId = null;
            activePlantSortName = '';
            activePlantCount = 0;
            return;
        }

        addSowingLabel(
            labels,
            physicalId,
            activeFields,
            activePlantCount,
            activePlantSortName,
            dateLabel,
        );
        activeFields = [];
        activePlantSortId = null;
        activePlantSortName = '';
        activePlantCount = 0;
    }

    for (const field of fields) {
        const plantSortId = field.plantSortId;
        if (typeof plantSortId !== 'number') {
            flushActiveLabel();
            continue;
        }

        const plantSort = plantSortById.get(plantSortId);
        const plantSortName = plantSort?.information?.name;
        if (!plantSortName) {
            flushActiveLabel();
            continue;
        }

        const plantsInField = Math.max(
            1,
            getPlantsPerFieldCount(plantSort) ?? 1,
        );
        const previousField = activeFields.at(-1);
        const continuesActiveRange =
            activePlantSortId === plantSortId &&
            previousField !== undefined &&
            field.physicalPositionIndex ===
                previousField.physicalPositionIndex + 1;

        if (!continuesActiveRange) {
            flushActiveLabel();
        }

        if (plantsInField > SOWING_LABEL_PLANT_LIMIT) {
            flushActiveLabel();

            let remainingPlants = plantsInField;
            while (remainingPlants > 0) {
                const labelPlantCount = Math.min(
                    remainingPlants,
                    SOWING_LABEL_PLANT_LIMIT,
                );
                addSowingLabel(
                    labels,
                    physicalId,
                    [field],
                    labelPlantCount,
                    plantSortName,
                    dateLabel,
                );
                remainingPlants -= labelPlantCount;
            }
            continue;
        }

        if (activePlantCount + plantsInField > SOWING_LABEL_PLANT_LIMIT) {
            flushActiveLabel();
        }

        activeFields.push(field);
        activePlantSortId = plantSortId;
        activePlantSortName = plantSortName;
        activePlantCount += plantsInField;
    }

    flushActiveLabel();
    return labels;
}

function buildSowingLabels(
    dayData: FarmScheduleDayData,
    plantSortById: Map<number, EntityStandardized>,
    dateLabel: string,
) {
    const affectedRaisedBedIds = [
        ...new Set(dayData.scheduledFields.map((field) => field.raisedBedId)),
    ];
    const raisedBedGroups = groupRaisedBedsForSchedule(
        dayData.raisedBeds,
        affectedRaisedBedIds,
    );
    const labels: SchedulePrintLabel[] = [];

    for (const { physicalId, raisedBeds } of raisedBedGroups) {
        if (!physicalId) {
            continue;
        }

        const fields = dayData.scheduledFields
            .filter(
                (field) =>
                    field.sowingLocation === 'greenhouse' &&
                    raisedBeds.some(
                        (raisedBed) => raisedBed.id === field.raisedBedId,
                    ),
            )
            .map((field) => ({
                ...field,
                physicalPositionIndex: getFieldPhysicalPositionIndex(
                    field,
                    raisedBeds,
                ),
            }))
            .sort(
                (left, right) =>
                    left.physicalPositionIndex - right.physicalPositionIndex,
            );

        labels.push(
            ...buildSowingLabelsForFields(
                fields,
                physicalId,
                plantSortById,
                dateLabel,
            ).map((label) => ({ ...label, farmId: raisedBeds[0].farmId })),
        );
    }

    return labels;
}

function buildSelectedSowingLabels(
    dayData: FarmScheduleDayData,
    plantSortById: Map<number, EntityStandardized>,
    dateLabel: string,
) {
    const affectedRaisedBedIds = [
        ...new Set(
            dayData.scheduledSelectedPlantings.map(
                (entry) => entry.raisedBedId,
            ),
        ),
    ];
    const raisedBedGroups = groupRaisedBedsForSchedule(
        dayData.raisedBeds,
        affectedRaisedBedIds,
    );

    return raisedBedGroups.flatMap(({ physicalId, raisedBeds }) =>
        buildSelectedPlantingSowingLabels(
            dayData.scheduledSelectedPlantings
                .filter((entry) =>
                    raisedBeds.some(
                        (raisedBed) => raisedBed.id === entry.raisedBedId,
                    ),
                )
                .map(({ planting }) => ({
                    dateLabel,
                    physicalPositionNumbers: planting.memberships.map(
                        (membership) =>
                            getFieldPhysicalPositionIndex(
                                {
                                    positionIndex:
                                        membership.raisedBedField.positionIndex,
                                    raisedBedId:
                                        membership.raisedBedField.raisedBedId,
                                },
                                raisedBeds,
                            ),
                    ),
                    plantCount: planting.plantCount,
                    plantSortName: plantSortById.get(planting.plantSortId)
                        ?.information?.name,
                    raisedBedPhysicalId: physicalId,
                    sowingLocation: planting.selectedTask?.sowingLocation,
                })),
        ).map((label) => ({ ...label, farmId: raisedBeds[0].farmId })),
    );
}

function isHarvestOperation(operationData: EntityStandardized | undefined) {
    const stageName =
        operationData?.attributes?.stage?.information?.name?.toLowerCase();
    if (stageName === 'harvest') {
        return true;
    }

    const operationName = operationData?.information?.name?.toLowerCase();
    return (
        operationName === 'harvestplant' ||
        operationName === 'harvestall' ||
        operationName === 'harvestmature' ||
        operationName === 'harvest50mature' ||
        operationName === 'harvest25mature'
    );
}

function shouldPrintOperationLabel(
    operationData: EntityStandardized | undefined,
) {
    return (
        operationData?.attributes?.printLabel === true ||
        isHarvestOperation(operationData)
    );
}

function getOperationDetailLabel(
    operationData: EntityStandardized | undefined,
) {
    return (
        operationData?.information?.label ??
        operationData?.information?.name ??
        'Radnja'
    );
}

async function buildHarvestFieldLabel(
    operation: FarmOperation,
    raisedBed: FarmRaisedBed,
    field: HarvestLabelField,
    raisedBeds: FarmRaisedBed[],
    plantSortById: Map<number, EntityStandardized>,
    detailLabel: string,
    dateLabel: string,
    createTraceLink: boolean,
): Promise<HarvestPrintLabel | null> {
    const labelScope =
        operation.raisedBedFieldId === null ? 'raisedBed' : 'explicitField';
    if (createTraceLink && !isHarvestLabelEligible(field, labelScope)) {
        return null;
    }

    const sortedPlantCycles = field.plantCycles?.toSorted((left, right) => {
        const startedAtDifference =
            left.startedAt.getTime() - right.startedAt.getTime();
        if (startedAtDifference !== 0) {
            return startedAtDifference;
        }

        return left.plantPlaceEventId - right.plantPlaceEventId;
    });
    const explicitPlantCycle =
        createTraceLink && labelScope === 'explicitField'
            ? findHarvestLabelPlantCycleAtDate(
                  sortedPlantCycles,
                  operation.completedAt ??
                      operation.verifiedAt ??
                      operation.timestamp,
              )
            : undefined;
    const plantSortId =
        createTraceLink && labelScope === 'explicitField'
            ? explicitPlantCycle?.plantSortId
            : field.plantSortId;
    const plantSortName = plantSortId
        ? plantSortById.get(plantSortId)?.information?.name
        : undefined;

    if (!raisedBed.physicalId || !plantSortName) {
        return null;
    }

    const fieldLabel = getFieldPhysicalPositionIndex(
        field,
        raisedBeds,
    ).toString();
    const label: FieldOperationLabelData = {
        raisedBedPhysicalId: raisedBed.physicalId,
        fieldLabel,
        detailLabel,
        plantSortName,
        dateLabel,
    };
    if (!createTraceLink) {
        return label;
    }

    const plantCycle =
        explicitPlantCycle ??
        sortedPlantCycles?.findLast(
            (cycle) =>
                cycle.plantSortId === plantSortId && cycle.active !== false,
        ) ??
        sortedPlantCycles?.at(-1);
    const accountId = operation.accountId ?? raisedBed.accountId;
    const gardenId = operation.gardenId ?? raisedBed.gardenId;

    if (
        !accountId ||
        !gardenId ||
        !plantCycle ||
        typeof plantSortId !== 'number'
    ) {
        return label;
    }

    const traceLink = await createOrGetHarvestTraceLink({
        accountId,
        gardenId,
        raisedBedId: raisedBed.id,
        raisedBedFieldId: field.id,
        fieldPositionIndex: field.positionIndex,
        fieldLabel,
        plantPlaceEventId: plantCycle.plantPlaceEventId,
        plantSortId,
        harvestOperationId: operation.id,
    });

    return {
        ...label,
        traceLinkId: traceLink.id,
        traceStatus: traceLink.status,
        harvestGroup:
            traceLink.status === 'active'
                ? {
                      groupKey: JSON.stringify([
                          accountId,
                          gardenId,
                          raisedBed.farmId,
                          raisedBed.physicalId,
                          operation.entityId,
                          plantSortId,
                          getHarvestDayKey(operation.timestamp),
                      ]),
                      position: Number(fieldLabel),
                  }
                : undefined,
        traceUrl:
            traceLink.status === 'active'
                ? buildHarvestTracePublicUrl(traceLink.publicToken)
                : undefined,
    };
}

async function buildOperationLabels(
    operation: FarmOperation,
    operationData: EntityStandardized | undefined,
    groupedRaisedBeds: FarmRaisedBed[],
    plantSortById: Map<number, EntityStandardized>,
    dateLabel: string,
    allRaisedBeds: FarmRaisedBed[],
) {
    if (
        !shouldPrintOperationLabel(operationData) ||
        operation.raisedBedId === null
    ) {
        return [];
    }

    const raisedBed = groupedRaisedBeds.find(
        (candidate) => candidate.id === operation.raisedBedId,
    );
    if (!raisedBed) {
        return [];
    }

    const detailLabel = getOperationDetailLabel(operationData);
    const createTraceLink = isHarvestOperation(operationData);
    if (operation.plantingId) {
        const planting = raisedBed.plantings.find(
            (candidate) =>
                candidate.id === operation.plantingId &&
                candidate.configurationSource === 'selected' &&
                !candidate.isDeleted,
        );
        if (!planting || !raisedBed.physicalId) return [];
        const memberships = planting.memberships.filter(
            (member) => !member.isDeleted && !member.raisedBedField.isDeleted,
        );
        if (!memberships.length) return [];
        const plantSortName = plantSortById.get(planting.plantSortId)
            ?.information?.name;
        if (!plantSortName) return [];
        const trace = createTraceLink
            ? await createOrGetSelectedPlantingHarvestTraceLink({
                  plantingId: planting.id,
                  harvestOperationId: operation.id,
              })
            : null;
        return [
            {
                raisedBedPhysicalId: raisedBed.physicalId,
                fieldLabel:
                    trace?.fieldLabel ??
                    [
                        ...new Set(
                            memberships.map((member) =>
                                getFieldPhysicalPositionIndex(
                                    member.raisedBedField,
                                    allRaisedBeds.filter(
                                        (bed) =>
                                            bed.physicalId ===
                                                raisedBed.physicalId &&
                                            bed.gardenId ===
                                                raisedBed.gardenId &&
                                            bed.accountId ===
                                                raisedBed.accountId,
                                    ),
                                ),
                            ),
                        ),
                    ]
                        .sort((a, b) => a - b)
                        .join(', '),
                detailLabel,
                plantSortName,
                dateLabel,
                ...(trace
                    ? {
                          traceLinkId: trace.id,
                          traceStatus: trace.status,
                          traceUrl:
                              trace.status === 'active'
                                  ? buildHarvestTracePublicUrl(
                                        trace.publicToken,
                                    )
                                  : undefined,
                      }
                    : {}),
            } satisfies FieldOperationLabelData,
        ];
    }
    if (operation.raisedBedFieldId) {
        const field = raisedBed.fields.find(
            (candidate) => candidate.id === operation.raisedBedFieldId,
        );
        if (!field) {
            return [];
        }

        const label = await buildHarvestFieldLabel(
            operation,
            raisedBed,
            field,
            groupedRaisedBeds,
            plantSortById,
            detailLabel,
            dateLabel,
            createTraceLink,
        );
        return label ? [label] : [];
    }

    if (
        operationData?.attributes?.application !== 'raisedBedFull' ||
        !isHarvestOperation(operationData)
    ) {
        return [];
    }

    const labels = await Promise.all(
        raisedBed.fields.map((field) =>
            buildHarvestFieldLabel(
                operation,
                raisedBed,
                field,
                groupedRaisedBeds,
                plantSortById,
                detailLabel,
                dateLabel,
                createTraceLink,
            ),
        ),
    );

    return labels.filter((label): label is HarvestPrintLabel => label !== null);
}

function compareLabelData(
    left: FieldOperationLabelData,
    right: FieldOperationLabelData,
) {
    const raisedBedComparison = left.raisedBedPhysicalId.localeCompare(
        right.raisedBedPhysicalId,
        undefined,
        { numeric: true },
    );
    if (raisedBedComparison !== 0) {
        return raisedBedComparison;
    }

    const fieldComparison = left.fieldLabel.localeCompare(
        right.fieldLabel,
        undefined,
        { numeric: true },
    );
    if (fieldComparison !== 0) {
        return fieldComparison;
    }

    return left.detailLabel.localeCompare(right.detailLabel, undefined, {
        numeric: true,
    });
}

async function buildHarvestLabels(
    dayData: FarmScheduleDayData,
    plantSortById: Map<number, EntityStandardized>,
    operationDataById: Map<number, EntityStandardized>,
    dateLabel: string,
) {
    const affectedRaisedBedIds = [
        ...new Set(
            dayData.scheduledOperations
                .map((operation) => operation.raisedBedId)
                .filter((id): id is number => id !== null),
        ),
    ];
    const raisedBedGroups = groupRaisedBedsForSchedule(
        dayData.raisedBeds,
        affectedRaisedBedIds,
    );
    const labels: HarvestPrintLabel[] = [];

    for (const operation of dayData.scheduledOperations) {
        const raisedBedGroup = raisedBedGroups.find((group) =>
            group.raisedBeds.some(
                (raisedBed) => raisedBed.id === operation.raisedBedId,
            ),
        );
        if (!raisedBedGroup) {
            continue;
        }

        labels.push(
            ...(
                await buildOperationLabels(
                    operation,
                    operationDataById.get(operation.entityId),
                    raisedBedGroup.raisedBeds,
                    plantSortById,
                    dateLabel,
                    dayData.raisedBeds,
                )
            ).map((label) => ({
                ...label,
                farmId: raisedBedGroup.raisedBeds[0].farmId,
            })),
        );
    }

    const groupedLabels: SchedulePrintLabel[] = labels.filter(
        (label) => !label.harvestGroup,
    );
    const candidates = labels.flatMap((label) =>
        label.harvestGroup ? [{ ...label.harvestGroup, label }] : [],
    );
    for (const group of groupConsecutiveHarvestFields(candidates)) {
        const first = group.at(0)?.label;
        if (!first) continue;
        const { harvestGroup: _harvestGroup, ...label } = first;
        if (group.length === 1) {
            groupedLabels.push(label);
            continue;
        }
        const traceLinkIds = group.flatMap((member) =>
            typeof member.label.traceLinkId === 'number'
                ? [member.label.traceLinkId]
                : [],
        );
        const traceGroup = await createOrGetHarvestTraceGroup(traceLinkIds);
        groupedLabels.push({
            ...label,
            fieldLabel: traceGroup.fieldLabel,
            traceLinkId: undefined,
            traceLinkIds,
            traceUrl: buildHarvestTraceGroupPublicUrl(traceGroup.publicToken),
        });
    }
    return groupedLabels.sort(compareLabelData);
}

export async function buildScheduleLabelPrintData(
    dayData: FarmScheduleDayData,
    plantSorts: EntityStandardized[] | null | undefined,
    operationsData: EntityStandardized[] | null | undefined,
    dateKey: string,
) {
    const plantSortById = getEntityById(plantSorts);
    const operationDataById = getEntityById(operationsData);
    const dateLabel = formatScheduleLabelDate(dateKey);
    const sowingLabels = [
        ...buildSowingLabels(dayData, plantSortById, dateLabel),
        ...buildSelectedSowingLabels(dayData, plantSortById, dateLabel),
    ].sort(compareLabelData);
    const harvestLabels = await buildHarvestLabels(
        dayData,
        plantSortById,
        operationDataById,
        dateLabel,
    );

    return {
        labels: [...sowingLabels, ...harvestLabels],
        sowingLabelCount: sowingLabels.length,
        harvestLabelCount: harvestLabels.length,
        traceLabelCount: harvestLabels.filter((label) => label.traceUrl).length,
    };
}
