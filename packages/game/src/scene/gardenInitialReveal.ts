export type GardenInitialRevealOutcome = 'ready' | 'degraded';

type RevealFrame = {
    prerequisitesReady: boolean;
    rendered: boolean;
};

/** One attempt per displayed garden. Renderer and asset cache outlive it. */
export class GardenInitialReveal {
    private pending = 0;
    private requiredModelsSettled = false;
    private requiredModelFailed = false;
    private modelProgress = 0;
    private readonly loadingProgressListeners = new Set<() => void>();
    private requestSettledFrame?: () => void;
    private hadError = false;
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
            if (this.assetsReadyForConfirmation) this.requestSettledFrame?.();
        };
    }

    onAssetsSettled(requestFrame: () => void) {
        this.requestSettledFrame = requestFrame;
        return () => {
            this.requestSettledFrame = undefined;
        };
    }

    getModelProgress = () => this.modelProgress;

    subscribeToLoadingProgress = (listener: () => void) => {
        this.loadingProgressListeners.add(listener);
        return () => {
            this.loadingProgressListeners.delete(listener);
        };
    };

    setRequiredModels(
        { resident, total }: { resident: number; total: number },
        failed: number,
    ) {
        if (this.outcome) return;
        const previouslySettled = this.requiredModelsSettled;
        const settled = resident + failed;
        this.requiredModelsSettled = settled === total;
        this.requiredModelFailed = failed > 0;
        if (!this.requiredModelsSettled) this.invalidateConfirmation();
        if (!previouslySettled && this.assetsReadyForConfirmation)
            this.requestSettledFrame?.();
        const modelProgress = total ? settled / total : 1;
        if (this.modelProgress >= modelProgress) return;
        this.modelProgress = modelProgress;
        for (const listener of this.loadingProgressListeners) listener();
    }

    assetUnavailable() {
        this.hadError = true;
    }

    maskShaderFrame() {
        this.maskedFrame = true;
    }

    /** The loading cover still hides every frame of this garden. */
    get covered() {
        return !this.outcome;
    }

    get needsFullFrame() {
        return !this.outcome && this.confirming;
    }

    get requiresCurrentShadows() {
        return this.needsFullFrame;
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
        // A terminal error can leave the scene with no drawable objects.
        // The renderer must still submit and confirm its settled fallback.
        const degraded = this.requiredModelFailed || this.hadError;
        if (
            !rendered ||
            // The mask can hold back every object.
            (!nonempty && !masked && !degraded) ||
            !this.canConfirm(prerequisitesReady)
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
        if (!this.confirming) {
            this.confirming = true;
            return 'confirm';
        }

        if (masked || !shadowsCurrent) return 'confirm';

        this.outcome = degraded ? 'degraded' : 'ready';
        return this.outcome;
    }

    get assetsReadyForConfirmation() {
        return (
            !this.outcome && this.requiredModelsSettled && this.pending === 0
        );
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
