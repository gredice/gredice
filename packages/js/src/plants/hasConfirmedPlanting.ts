const confirmedPlantingStatuses = new Set([
    'sowed',
    'sprouted',
    'notSprouted',
    'firstFlowers',
    'firstFruitSet',
    'ready',
    'harvested',
    'died',
]);

export function hasConfirmedPlanting(status: string | null | undefined) {
    return typeof status === 'string' && confirmedPlantingStatuses.has(status);
}
