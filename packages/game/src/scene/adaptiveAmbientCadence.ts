// Observe submissions the scene already needs. No timer or render lease is
// created to measure an idle, hidden or offscreen garden.
const sampleWindowMs = 1_000;
const retryDelayMs = 30_000;
const minimumTrialFps = 28;
const minimumSustainedFps = 54;

export class AdaptiveAmbientCadence {
    private windowStartMs: number | undefined;
    private intervalCount = 0;
    private lastFrameMs = 0;
    private retryAtMs = 0;
    private skippedIntervals = 0;
    boosted = false;

    /** A camera lease pauses sampling. A suspended scene starts cold. */
    resetWindow(suspended = false) {
        this.windowStartMs = undefined;
        this.intervalCount = 0;
        if (suspended) {
            this.boosted = false;
        }
    }

    /**
     * This frame waited for the GPU to time it. That delays it and the next
     * one, which says nothing about the device.
     */
    skipFrame() {
        this.skippedIntervals = 2;
    }

    recordFrame(nowMs: number) {
        const intervalMs = nowMs - this.lastFrameMs;
        const skipped = this.skippedIntervals > 0;
        this.lastFrameMs = nowMs;
        if (skipped) this.skippedIntervals -= 1;
        if (nowMs < this.retryAtMs) return;
        if (this.windowStartMs === undefined) {
            this.windowStartMs = nowMs;
            return;
        }
        if (skipped) {
            this.windowStartMs += intervalMs;
            return;
        }

        const elapsedMs = nowMs - this.windowStartMs;
        this.intervalCount += 1;
        if (elapsedMs < sampleWindowMs) return;
        const fps = (1_000 * this.intervalCount) / elapsedMs;
        this.windowStartMs = nowMs;
        this.intervalCount = 0;

        // A healthy 30 FPS window earns a trial. Keep checking actual
        // delivery at 60 FPS so slower GPUs and displays can back off.
        if (!this.boosted) {
            this.boosted = fps >= minimumTrialFps;
        } else if (fps < minimumSustainedFps) {
            this.boosted = false;
            this.retryAtMs = nowMs + retryDelayMs;
        }
    }
}
