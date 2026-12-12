import {
    ADVANCED_SOWING_BED_COLUMN_COUNT,
    ADVANCED_SOWING_DEFAULT_BED_FIELD_COUNT,
} from '@gredice/js/plants';
import { getFieldPhysicalPositionIndex } from '@gredice/js/raisedBeds';
import type { FarmScheduleRaisedBed } from '../schedule/scheduleData';

export function getRaisedBedPositionIndexesDescending(
    positionIndexes: number[],
) {
    // Missing records still occupy physical spaces in the full raised bed.
    const positionCount =
        Math.ceil(
            Math.max(
                ADVANCED_SOWING_DEFAULT_BED_FIELD_COUNT,
                ...positionIndexes.map((position) => position + 1),
            ) / ADVANCED_SOWING_BED_COLUMN_COUNT,
        ) * ADVANCED_SOWING_BED_COLUMN_COUNT;

    return Array.from(
        { length: positionCount },
        (_, displayIndex) => positionCount - 1 - displayIndex,
    );
}

export function getPlantDetailsPositionIndex(plant: {
    positionIndex: number;
    planting?: { anchorPositionIndex: number } | null;
}) {
    return plant.planting?.anchorPositionIndex ?? plant.positionIndex;
}

type LogicalBlock = Pick<
    FarmScheduleRaisedBed,
    'id' | 'accountId' | 'gardenId' | 'farmId' | 'physicalId'
>;

// Logical blocks keep their own zero-based mutation indices, while farmers
// see the same continuous physical numbering as Today and Schedule.
export function getPhysicalPositionOffset(
    bed: LogicalBlock,
    beds: LogicalBlock[],
) {
    if (!bed.physicalId) return 0;
    const blocks = beds.filter(
        (candidate) =>
            candidate.physicalId === bed.physicalId &&
            candidate.accountId === bed.accountId &&
            candidate.farmId === bed.farmId &&
            candidate.gardenId === bed.gardenId,
    );
    return (
        getFieldPhysicalPositionIndex(
            { positionIndex: 0, raisedBedId: bed.id },
            blocks,
        ) - 1
    );
}
