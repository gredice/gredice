import {
    getActivePlantCycleStatusChanges,
    type PlantCycleStatusHistoryLike,
} from './plantRemovalEligibility';

/** Statuses of a plant that is above ground and alive. */
const livingPlantStatuses = new Set([
    'sprouted',
    'firstFlowers',
    'firstFruitSet',
    'ready',
    'harvested',
]);

export function isLivingPlantStatus(status: string | null | undefined) {
    return typeof status === 'string' && livingPlantStatuses.has(status);
}

/**
 * The last status a plant had alive in its active cycle, when its history
 * tells. A plant that died is drawn at this stage.
 */
export function getLastLivingPlantStatus(
    plantCycles?: readonly PlantCycleStatusHistoryLike[] | null,
) {
    return (
        getActivePlantCycleStatusChanges(plantCycles)?.findLast(({ status }) =>
            isLivingPlantStatus(status),
        )?.status ?? undefined
    );
}
