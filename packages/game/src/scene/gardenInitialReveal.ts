export type GardenInitialRevealOutcome = 'ready' | 'degraded';

type RevealFrame = {
    prerequisitesReady: boolean;
    rendered: boolean;
};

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
    private preArmed = false;
    private hasCoveredFrame = false;
    private shadowFrameRevision: number | undefined;
    private outcome: GardenInitialRevealOutcome | null = null;

    addPending() {
        this.pending++;
        this.invalidateConfirmation();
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
        if (!ready) this.invalidateConfirmation();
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

    get requiresCurrentShadows() {
        return this.preArmed && !this.expired && !this.outcome;
    }

    /**
     * A reused canvas may turn the next already-scheduled frame into the
     * confirmation draw once this garden has supplied a covered frame.
     */
    prepareConfirmationFrame({ prerequisitesReady, rendered }: RevealFrame) {
        this.shadowFrameRevision = undefined;
        if (
            !rendered ||
            !this.hasCoveredFrame ||
            this.confirming ||
            this.expired ||
            this.outcome ||
            !this.canConfirm(prerequisitesReady)
        )
            return false;

        this.confirming = true;
        this.preArmed = true;
        return true;
    }

    recordShadowFrame(revision: number) {
        this.shadowFrameRevision = revision;
    }

    hasCurrentShadowFrame(revision: number) {
        return this.shadowFrameRevision === revision;
    }

    frame({
        prerequisitesReady,
        rendered,
        nonempty = prerequisitesReady,
        shadowsCurrent = false,
    }: RevealFrame & { nonempty?: boolean; shadowsCurrent?: boolean }) {
        if (this.outcome) return null;
        const masked = this.maskedFrame;
        this.maskedFrame = false;
        if (
            !rendered ||
            (!this.expired &&
                (!nonempty || !this.canConfirm(prerequisitesReady)))
        ) {
            if (this.preArmed || !rendered) {
                this.invalidateConfirmation();
            } else {
                this.confirming = false;
                if (nonempty && !masked) this.hasCoveredFrame = true;
            }
            return null;
        }
        // Give initial frame callbacks and layout effects a chance to commit
        // camera, instance and uniform updates before the final live draw.
        if (!this.confirming && !this.expired) {
            this.confirming = true;
            return 'confirm';
        }

        if (masked || (this.requiresCurrentShadows && !shadowsCurrent))
            return 'confirm';

        this.outcome = this.expired || this.hadError ? 'degraded' : 'ready';
        return this.outcome;
    }

    get assetsReadyForConfirmation() {
        return !this.outcome && this.requiredAssetsReady && this.pending === 0;
    }

    private canConfirm(prerequisitesReady: boolean) {
        return prerequisitesReady && this.assetsReadyForConfirmation;
    }

    private invalidateConfirmation() {
        this.confirming = false;
        this.preArmed = false;
        this.hasCoveredFrame = false;
        this.shadowFrameRevision = undefined;
    }
}
