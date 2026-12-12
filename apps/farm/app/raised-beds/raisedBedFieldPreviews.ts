import {
    type ApprovalRequest,
    type EntityStandardized,
    type getFarmUserRaisedBeds,
    getRaisedBedPlantOccupancy,
    isRaisedBedPlantInGreenhouse,
} from '@gredice/storage';
import { getPendingPlantStateRequestStatus } from './[raisedBedId]/plantStatusRequests';
import { getPlantPreview } from './plantPresentation';
import { isPlannedSowing } from './plantTasks';
import { getRaisedBedPositionIndexesDescending } from './raisedBedPositionOrder';

type FarmRaisedBed = Awaited<ReturnType<typeof getFarmUserRaisedBeds>>[number];

export function getFieldPreviews(
    raisedBed: FarmRaisedBed,
    sorts: Map<number, EntityStandardized>,
    requests: ApprovalRequest[],
    operationCount: number,
    offset: number,
) {
    const occupancy = getRaisedBedPlantOccupancy(raisedBed);
    const plants = occupancy.map((plant) => ({
        ...getPlantPreview(
            plant,
            sorts.get(plant.plantSortId),
            isRaisedBedPlantInGreenhouse(plant),
            offset,
        ),
        requestedStatus: getPendingPlantStateRequestStatus(
            requests,
            raisedBed.id,
            plant,
        ),
    }));
    const recorded = new Set(
        raisedBed.fields.map((field) => field.positionIndex + offset),
    );
    const positions = getRaisedBedPositionIndexesDescending([
        ...recorded,
        ...plants.flatMap((plant) =>
            plant.positionNumbers.map((position) => position - 1),
        ),
    ]);
    const fields = positions.map((index) => {
        const occupants = plants.filter((plant) =>
            plant.positionNumbers.includes(index + 1),
        );
        return {
            position: index + 1,
            missing: !recorded.has(index) && occupants.length === 0,
            plants: occupants,
        };
    });
    return {
        fields,
        taskCount: operationCount + occupancy.filter(isPlannedSowing).length,
    };
}
