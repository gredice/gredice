/** Semantic deadlines follow monotonic elapsed time, independently of capped animation deltas. */
export function createSceneElapsedTimeReaders(
    now: () => number,
    readFixedTime: () => number | undefined,
) {
    const origin = now();
    const readWallClockSeconds = () => Math.max(0, (now() - origin) / 1000);
    return {
        readElapsedTimeSeconds: () => readFixedTime() ?? readWallClockSeconds(),
        readWallClockSeconds,
    };
}
