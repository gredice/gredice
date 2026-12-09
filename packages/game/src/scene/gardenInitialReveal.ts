export type GardenInitialRevealOutcome = 'ready' | 'degraded';

/** One attempt per displayed garden. Renderer and asset cache outlive it. */
export class GardenInitialReveal {
    private pending = 0;
    private requiredAssetsReady = false;
    private modelProgress = 0;
    private readonly loadingProgressListeners = new Set<() => void>();
    private hadError = false;
    private expired = false;
    private maskedFrame = false;
    private confirming = false;
    private outcome: GardenInitialRevealOutcome | null = null;

    addPending() {
        this.pending++;
        this.confirming = false;
        return () => {
            this.pending--;
        };
    }

    getModelProgress = () => this.modelProgress;

    subscribeToLoadingProgress = (listener: () => void) => {
        this.loadingProgressListeners.add(listener);
        return () => {
            this.loadingProgressListeners.delete(listener);
        };
    };

    setRequiredAssetsReady(ready: boolean, modelProgress = Number(ready)) {
        this.requiredAssetsReady = ready;
        if (!ready) this.confirming = false;
        if (this.outcome || this.modelProgress >= modelProgress) return;
        this.modelProgress = modelProgress;
        for (const listener of this.loadingProgressListeners) listener();
    }

    assetUnavailable() {
        this.hadError = true;
    }

    maskShaderFrame() {
        this.maskedFrame = true;
    }

    expire() {
        this.expired = true;
    }

    get needsFullFrame() {
        return !this.outcome && (this.confirming || this.expired);
    }

    frame({
        prerequisitesReady,
        rendered,
    }: {
        prerequisitesReady: boolean;
        rendered: boolean;
    }): GardenInitialRevealOutcome | 'confirm' | null {
        if (this.outcome) return null;
        const masked = this.maskedFrame;
        this.maskedFrame = false;
        if (
            !rendered ||
            (!this.expired &&
                (!prerequisitesReady ||
                    !this.requiredAssetsReady ||
                    this.pending > 0))
        ) {
            this.confirming = false;
            return null;
        }
        // Give initial frame callbacks and layout effects a chance to commit
        // camera, instance and uniform updates before the final live draw.
        if (!this.confirming && !this.expired) {
            this.confirming = true;
            return 'confirm';
        }

        if (masked) return 'confirm';

        this.outcome = this.expired || this.hadError ? 'degraded' : 'ready';
        return this.outcome;
    }
}
