export function raisedBedSensorsQueryKey(
    gardenId: number,
    raisedBedId: number,
) {
    return ['raisedBeds', raisedBedId, 'sensors', gardenId];
}

export function raisedBedSensorHistoryQueryKey(
    gardenId: number,
    raisedBedId: number,
    sensorId: number | null | undefined,
    type: string,
    duration: number,
) {
    return [
        ...raisedBedSensorsQueryKey(gardenId, raisedBedId),
        sensorId,
        type,
        { duration },
    ];
}
