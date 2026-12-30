const day = new Date('2026-12-28T00:00:00Z');
const saved = { createdAt: day, updatedAt: day, isDeleted: false };

function sowing(id: number, raisedBedId: number) {
    return {
        ...saved,
        id,
        raisedBedId,
        positionIndex: 0,
        plantStatus: 'new',
        plantSortId: 14,
        plantScheduledDate: day,
        plantCycles: [
            { active: true, plantPlaceEventId: 13, endedEventId: 15 },
        ],
    };
}

function task(id: number, owner: object) {
    return {
        ...saved,
        id,
        raisedBedId: null,
        entityId: 5,
        entityTypeName: 'operation',
        taskVersionEventId: 40,
        status: 'planned',
        scheduledDate: day,
        timestamp: day,
        isAccepted: true,
        ...owner,
    };
}

/**
 * Bed 1 belongs to a customer, the account of bed 2 was deleted. Each has a
 * sowing and a task, and the farm itself has a task.
 */
export const getScheduleDayData = async () => ({
    dateKey: '2026-12-28',
    timeZone: 'Europe/Zagreb',
    raisedBeds: [
        { id: 50, physicalId: '1', accountId: 'account-test', fields: [] },
        { id: 51, physicalId: '2', accountId: null, fields: [] },
    ],
    scheduledFields: [sowing(60, 50), sowing(61, 51)],
    scheduledSelectedPlantings: [],
    scheduledOperations: [
        task(1, { raisedBedId: 50, accountId: 'account-test' }),
        task(2, { farmId: 3, accountId: null }),
        task(3, { raisedBedId: 51, accountId: null }),
    ],
});
export const getSchedulePlantSorts = async () =>
    new Map([[14, { name: 'Rajčica' }]]);
export const getScheduleOperationsData = async () => [
    { id: 5, information: { label: 'Zalijevanje' } },
];
export const getFarms = async () => [{ id: 3, name: 'Test' }];
export const getAssignableFarmUsersByOperationIds = async () => ({});
export const getAssignableFarmUsersByRaisedBedFieldIds = async () => ({});
export const RAISED_BED_PHOTO_OPERATION_NAME = 'raisedBedPhoto';
