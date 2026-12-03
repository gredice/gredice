const staleThresholdMs = 48 * 60 * 60 * 1000;

export function isRaisedBedSensorDataStale(updatedAt?: string | null) {
    const updatedTime = updatedAt ? new Date(updatedAt).getTime() : NaN;
    return (
        !Number.isFinite(updatedTime) ||
        Date.now() - updatedTime > staleThresholdMs
    );
}
