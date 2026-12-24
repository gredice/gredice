import {
    type StaticOpaqueSceneCacheBenefitSampleKind,
    staticOpaqueSceneCacheWaitCadence,
} from './staticOpaqueSceneCacheBenefit';
import {
    hasExternalGpuTimer,
    type StaticOpaqueSceneCacheGpuSample,
} from './staticOpaqueSceneCacheGpuTimer';

type WaitContext = Pick<
    WebGL2RenderingContext,
    | 'bindFramebuffer'
    | 'getParameter'
    | 'READ_FRAMEBUFFER'
    | 'READ_FRAMEBUFFER_BINDING'
    | 'readPixels'
    | 'RGBA'
    | 'UNSIGNED_BYTE'
>;

/**
 * Times cache frames where the browser has no timer queries: in Safari, in
 * Firefox and on many phones. It waits until the GPU has finished everything
 * before a frame, and then until it has finished the frame.
 *
 * The page stands still while it waits. So this only times the frames the
 * benefit gate cannot do without: a live probe and the hits right before it. A
 * capture mostly follows a camera move, where a wait would show. The gate has a
 * fixed cost for it.
 */
export class StaticOpaqueSceneCacheWaitTimer {
    private active:
        | (Omit<StaticOpaqueSceneCacheGpuSample, 'elapsedMs'> & {
              idleSinceMs: number;
          })
        | null = null;
    private context: WaitContext | null = null;
    private contextLost = false;
    private readonly pixel = new Uint8Array(4);
    private samples: StaticOpaqueSceneCacheGpuSample[] = [];
    readonly cadence = staticOpaqueSceneCacheWaitCadence;
    supported: boolean | null = null;
    evidenceEpoch = 0;

    /** `onWait` is told of every frame that may be late because of a wait. */
    constructor(
        private readonly onWait?: () => void,
        private readonly readNow = () => performance.now(),
    ) {}

    attach(context: WaitContext | null) {
        if (this.context === context) {
            return;
        }
        this.dispose();
        this.context = context;
        this.contextLost = false;
        this.supported = context !== null;
    }

    /** `isNeeded` marks the samples that are worth a wait. */
    isAvailable(_nowMs: number, isNeeded = false) {
        return Boolean(
            isNeeded &&
                this.context &&
                !this.contextLost &&
                !this.active &&
                !hasExternalGpuTimer(),
        );
    }

    begin(
        kind: StaticOpaqueSceneCacheBenefitSampleKind,
        nowMs: number,
        windowId = 0,
        isNeeded = false,
    ) {
        const { context } = this;
        if (
            !context ||
            kind === 'capture' ||
            !this.isAvailable(nowMs, isNeeded)
        ) {
            return false;
        }
        this.onWait?.();
        this.waitForGpu(context);
        this.active = {
            idleSinceMs: this.readNow(),
            kind,
            startedAtMs: nowMs,
            windowId,
        };
        return true;
    }

    end() {
        const { active, context } = this;
        this.active = null;
        if (!active || !context || this.contextLost) {
            return;
        }
        this.waitForGpu(context);
        const { idleSinceMs, ...sample } = active;
        this.samples.push({
            ...sample,
            elapsedMs: this.readNow() - idleSinceMs,
        });
    }

    poll(_nowMs: number) {
        const { samples } = this;
        this.samples = [];
        return samples;
    }

    /** The profiler reads timer queries. Waiting would change what it sees. */
    isProfileObserved() {
        return false;
    }

    markContextLost() {
        this.evidenceEpoch += 1;
        this.contextLost = true;
        this.active = null;
        this.samples = [];
    }

    dispose() {
        this.active = null;
        this.context = null;
        this.samples = [];
        this.supported = null;
    }

    /** Only reading back waits. Browsers answer `finish` at once. */
    private waitForGpu(context: WaitContext) {
        // Three.js keeps track of this binding, so leave it as it was.
        const framebuffer = context.getParameter(
            context.READ_FRAMEBUFFER_BINDING,
        );
        if (framebuffer) {
            context.bindFramebuffer(context.READ_FRAMEBUFFER, null);
        }
        context.readPixels(
            0,
            0,
            1,
            1,
            context.RGBA,
            context.UNSIGNED_BYTE,
            this.pixel,
        );
        if (framebuffer) {
            context.bindFramebuffer(context.READ_FRAMEBUFFER, framebuffer);
        }
    }
}
