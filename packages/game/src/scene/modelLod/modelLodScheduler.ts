import type { Object3D } from 'three';
import type { CameraFrame } from '../../spatial/cameraFrame';
import type { ModelLodFadeLinks } from './modelLodFadeLinks';

// Leave room for input and for the React commits, uploads and extra draws
// caused by a fade. Their cost isn't visible in the listener's own duration.
const quietMs = 120;
const sustainedMotionMs = 1200;
const actorIntervalMs = 125;

type FadeOptions = {
    /** Nobody sees a fade under the loading cover. Set the level instead. */
    covered?: boolean;
    /** Links a prepared fade before it starts. */
    link?: ModelLodFadeLinks['add'];
};

export type ModelLodPass = FadeOptions & {
    advancing: boolean;
    admit: () => boolean;
};

type Job = {
    kind: 'model' | 'instances';
    update: (
        camera: CameraFrame,
        delta: number,
        matrices: Set<Object3D>,
        pass: ModelLodPass,
    ) => boolean;
};

/** A scene owns one queue. Jobs never capture a camera version or a target tier. */
export class ModelLodScheduler {
    private readonly jobs = new Set<Job>();
    private readonly pending = new Set<Job>();
    private readonly fading = new Set<Job>();
    private camera?: CameraFrame;
    private version = -1;
    private settleAt = 0;
    private sampleAt = 0;
    private nextActors = 0;
    private lastPropChange = -Infinity;

    constructor(
        private readonly now = () => performance.now(),
        private readonly onCasterChange?: () => void,
    ) {}

    // Direct draws bypass the prop packet compiler. Let their completed
    // swaps share its settling window and the same bounded shadow refresh.
    commitShadowCaster = () => {
        this.lastPropChange = this.now();
        this.onCasterChange?.();
    };

    subscribe = (job: Job) => {
        this.jobs.add(job);
        this.pending.add(job);
        return {
            request: () => {
                if (this.jobs.has(job)) this.pending.add(job);
            },
            dispose: () => {
                this.jobs.delete(job);
                this.pending.delete(job);
                this.fading.delete(job);
            },
        };
    };

    invalidate() {
        for (const job of this.jobs) this.pending.add(job);
    }

    /** A bed approach ends before the queued views and fades catch up. */
    get settling() {
        return (
            this.jobs.size > 0 &&
            (this.settleAt > 0 || this.pending.size > 0 || this.fading.size > 0)
        );
    }

    /** Include late packet commits, but never let repeated fades starve shadows. */
    batchingProps(now: number, waitingSince: number) {
        return now - this.lastPropChange < 70 && now - waitingSince < 450;
    }

    /** Return the delay before more work. Zero needs another frame. */
    update(
        camera: CameraFrame,
        delta: number,
        focusingBed: boolean,
        lastCostMs: number,
        fades?: FadeOptions,
    ) {
        if (!this.jobs.size) return;
        const now = this.now();
        if (
            this.camera &&
            (this.camera !== camera || this.version !== camera.version)
        ) {
            if (!this.settleAt || now >= this.settleAt)
                this.sampleAt = now + sustainedMotionMs;
            this.settleAt = now + quietMs;
        }
        this.camera = camera;
        this.version = camera.version;

        const moving = this.settleAt > now;
        const sample = moving && now >= this.sampleAt;
        const measure = !focusingBed && (!moving || sample);
        if (measure) {
            if (sample) {
                // Continuous avatar movement still gets occasional small
                // slices. Resume the queue in order instead of restarting it.
                this.sampleAt = now + actorIntervalMs;
                if (!this.pending.size) this.invalidate();
            } else if (this.settleAt) {
                this.settleAt = 0;
                this.invalidate();
            } else if (!this.pending.size && now >= this.nextActors) {
                // A placed model may move or change scale at a fixed camera.
                for (const job of this.jobs)
                    if (job.kind === 'model') this.pending.add(job);
            }
            if (this.pending.size) this.nextActors = now + actorIntervalMs;
        }
        if (this.fading.size || (measure && this.pending.size)) {
            this.run(camera, delta, measure, sample, lastCostMs, now, fades);
        }
        if (this.fading.size) return 0;
        // The bed rig invalidates when focus completes, even on a frozen root.
        if (focusingBed) return;
        if (moving) return this.settleAt - now;
        if (this.pending.size) return 0;
    }

    private run(
        camera: CameraFrame,
        delta: number,
        measure: boolean,
        sample: boolean,
        lastCostMs: number,
        now: number,
        fades?: FadeOptions,
    ) {
        // Fresh per slice. The same camera can outlive animated world matrices.
        const matrices = new Set<Object3D>();
        const advancing = { ...fades, advancing: true, admit: () => false };
        for (const job of this.fading) {
            if (job.kind === 'instances') this.lastPropChange = now;
            if (!job.update(camera, delta, matrices, advancing)) {
                this.fading.delete(job);
                this.pending.add(job);
            }
        }
        if (!measure) return;

        const constrained = sample || lastCostMs > 1000 / 60;
        const deadline = now + (constrained ? 0.75 : 2);
        let instances = constrained ? 1 : 4;
        let models = constrained ? 4 : 12;
        let deferred = false;
        const instancePass = {
            ...fades,
            advancing: false,
            admit: () => {
                if (instances > 0) {
                    this.lastPropChange = now;
                    instances--;
                    return true;
                }
                deferred = true;
                return false;
            },
        };
        const modelPass = {
            ...fades,
            advancing: false,
            admit: () => {
                if (models > 0) {
                    models--;
                    return true;
                }
                deferred = true;
                return false;
            },
        };
        // One job always makes progress, including on slow devices. Set
        // membership coalesces camera changes and geometry-ready callbacks.
        for (const job of this.pending) {
            if (this.fading.has(job)) continue;
            const pass = job.kind === 'instances' ? instancePass : modelPass;
            deferred = false;
            const fading = job.update(camera, delta, matrices, pass);
            if (fading) this.fading.add(job);
            if (!deferred || fading) this.pending.delete(job);
            if (deferred || this.now() >= deadline) break;
        }
    }
}
