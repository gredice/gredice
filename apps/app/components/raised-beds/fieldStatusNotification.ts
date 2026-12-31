/** Statuses that raisedBedFieldUpdatePlant itself tells the customer about. */
const notifiedStatuses = new Set([
    'planned',
    'sowed',
    'sprouted',
    'firstFlowers',
    'firstFruitSet',
    'died',
    'ready',
    'harvested',
    'removed',
]);

/** „Nije proklijala” is not here: NotSproutedConsequences covers it. */
export function fieldStatusChangeNotifiesCustomer(
    status: string | null | undefined,
    nextStatus: string,
) {
    return status !== nextStatus && notifiedStatuses.has(nextStatus);
}
