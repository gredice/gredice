export const cameraInteractionSampleRate = 0.05;
export const cameraInteractionWindowMs = 2_000;
const minimumCameraInteractionMs = 250;
const minimumFrameIntervals = 3;
const slowFrameThresholdMs = 50;

export type CameraInteractionKind = 'pan' | 'pinch';
export type CameraInteractionInput = 'pointer' | 'touch';

export function createCameraInteractionFrameSample(startedAtMs: number) {
    let firstFrameAtMs: number | undefined;
    let previousFrameAtMs: number | undefined;
    const intervals: number[] = [];

    return {
        recordFrame(timestampMs: number) {
            if (
                timestampMs < startedAtMs ||
                timestampMs > startedAtMs + cameraInteractionWindowMs ||
                (previousFrameAtMs !== undefined &&
                    timestampMs <= previousFrameAtMs)
            ) {
                return;
            }

            firstFrameAtMs ??= timestampMs;
            if (previousFrameAtMs !== undefined) {
                intervals.push(timestampMs - previousFrameAtMs);
            }
            previousFrameAtMs = timestampMs;
        },
        summarize(endedAtMs: number) {
            const durationMs = Math.min(
                endedAtMs - startedAtMs,
                cameraInteractionWindowMs,
            );
            if (durationMs < minimumCameraInteractionMs) return null;

            const count = intervals.length;
            const enoughFrames = count >= minimumFrameIntervals;
            const p95Index = Math.ceil(count * 0.95) - 1;
            const sorted = enoughFrames
                ? [...intervals].sort((left, right) => left - right)
                : [];
            return {
                outcome: enoughFrames ? 'measured' : 'insufficient_frames',
                duration_ms: Math.round(durationMs),
                first_frame_delay_ms:
                    firstFrameAtMs === undefined
                        ? null
                        : Math.round(firstFrameAtMs - startedAtMs),
                rendered_frame_count:
                    count + (firstFrameAtMs === undefined ? 0 : 1),
                frame_interval_p95_ms: enoughFrames
                    ? Math.round(sorted[p95Index])
                    : null,
                slow_frame_share: enoughFrames
                    ? intervals.filter((value) => value > slowFrameThresholdMs)
                          .length / count
                    : null,
                slow_frame_threshold_ms: slowFrameThresholdMs,
            };
        },
    };
}
