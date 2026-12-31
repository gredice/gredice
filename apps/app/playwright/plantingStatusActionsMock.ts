/** Keeps every call on the page, so a spec sees what was saved and when. */
async function record(action: string, args: unknown[]) {
    const { dataset } = document.documentElement;
    if (dataset.plantingActionError)
        throw new Error(dataset.plantingActionError);
    dataset.plantingActions = JSON.stringify([
        ...JSON.parse(dataset.plantingActions ?? '[]'),
        [action, ...args],
    ]);
    return { success: true };
}

export async function raisedBedFieldUpdatePlant(...args: unknown[]) {
    return record('raisedBedFieldUpdatePlant', args);
}

export async function cancelRaisedBedFieldAction(...args: unknown[]) {
    return record('cancelRaisedBedFieldAction', args);
}

export async function acceptRaisedBedFieldAction(...args: unknown[]) {
    return record('acceptRaisedBedFieldAction', args);
}

export async function assignRaisedBedFieldUserAction(...args: unknown[]) {
    return record('assignRaisedBedFieldUserAction', args);
}

export async function raisedBedPlanted(...args: unknown[]) {
    return record('raisedBedPlanted', args);
}

export async function rescheduleRaisedBedFieldAction(...args: unknown[]) {
    return record('rescheduleRaisedBedFieldAction', args);
}

export async function setRaisedBedFieldSowingLocationAction(
    ...args: unknown[]
) {
    return record('setRaisedBedFieldSowingLocationAction', args);
}

export async function verifyRaisedBedPlantingAction(...args: unknown[]) {
    return record('verifyRaisedBedPlantingAction', args);
}

export async function updateGreenhouseSproutedDateAction(...args: unknown[]) {
    return record('updateGreenhouseSproutedDateAction', args);
}

export async function assignSelectedPlantingTaskAction(...args: unknown[]) {
    return record('assignSelectedPlantingTaskAction', args);
}

export async function blockSelectedPlantingTaskAction(...args: unknown[]) {
    return record('blockSelectedPlantingTaskAction', args);
}

export async function cancelSelectedPlantingTaskAction(...args: unknown[]) {
    return record('cancelSelectedPlantingTaskAction', args);
}

export async function completeSelectedPlantingTaskAction(...args: unknown[]) {
    return record('completeSelectedPlantingTaskAction', args);
}

export async function rescheduleSelectedPlantingTaskAction(...args: unknown[]) {
    return record('rescheduleSelectedPlantingTaskAction', args);
}

export async function updateSelectedPlantingLifecycleStatusAction(
    ...args: unknown[]
) {
    return record('updateSelectedPlantingLifecycleStatusAction', args);
}

export async function verifySelectedPlantingTaskAction(...args: unknown[]) {
    return record('verifySelectedPlantingTaskAction', args);
}
