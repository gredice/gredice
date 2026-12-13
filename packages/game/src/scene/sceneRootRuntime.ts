import type { RootState, RootStore } from '@react-three/fiber';
import { type GpuFrameFenceContext, GpuFramePacer } from './gpuFramePacer';
import { createRendererFrameEpoch } from './rendererStats';
import { SceneGeometryUpdates } from './sceneGeometryUpdates';

type SceneAnimation = {
    readonly idle: boolean;
    advance: (deltaMs: number) => void;
};

const roots = new WeakMap<RootStore, SceneRootRuntime>();
const firstFrameDeltaMs = 1000 / 60;
const maximumFrameDeltaMs = 64;

function readFenceContext(gl: RootState['gl']): GpuFrameFenceContext | null {
    const context = gl.getContext();
    return 'fenceSync' in context ? context : null;
}

/** Owns demand work independently of R3F's module-global loop. */
export class SceneRootRuntime {
    readonly geometryUpdates = new SceneGeometryUpdates();
    readonly frameEpoch = createRendererFrameEpoch();
    hasRevealedGarden = false;
    lastFrameWorkMs = 0;
    private visible = false;
    private connected = false;
    private rendering = false;
    private requestDemand: ((frames: number) => void) | undefined;
    private frame: number | null = null;
    private lastTimestamp: number | null = null;
    private frameTimeMs = 0;
    private animations = new Set<SceneAnimation>();
    private afterFrame = new Set<() => void>();
    private animationEvents: (() => void)[] = [];
    private gpuFramePacer: GpuFramePacer | null = null;

    constructor(private readonly store: RootStore) {}

    isVisible = () => this.visible;

    readAnimationActivity = () => {
        let active = 0;
        for (const animation of this.animations) {
            if (!animation.idle) active++;
        }
        return { active, pendingEvents: this.animationEvents.length };
    };

    invalidate = (frames = 1) => {
        if (!Number.isFinite(frames) || frames <= 0 || this.rendering) return;
        if (!this.connected || !this.visible) return;
        if (this.requestDemand) this.requestDemand(frames);
        else this.requestFrame();
    };

    /** Called only after the semantic scheduler admits an owned frame. */
    requestFrame = () => {
        if (!this.connected || !this.visible || this.frame !== null) return;
        this.frame = requestAnimationFrame(this.render);
    };

    private render = (timestamp: number) => {
        this.frame = null;
        if (!this.connected || !this.visible) return;
        const state = this.store.getState();
        if (!state.internal.active) return;
        if (this.gpuFramePacer?.isGpuBusy()) {
            // Check again next frame. The pending frame keeps later requests
            // coalesced, and the main thread stays free while the GPU works.
            this.frame = requestAnimationFrame(this.render);
            return;
        }
        const deltaMs =
            this.lastTimestamp === null
                ? firstFrameDeltaMs
                : Math.min(
                      maximumFrameDeltaMs,
                      Math.max(0, timestamp - this.lastTimestamp),
                  );
        this.lastTimestamp = timestamp;
        const startedAt = performance.now();
        this.rendering = true;
        let continuing = false;
        try {
            for (const animation of this.animations) {
                if (!animation.idle) animation.advance(deltaMs);
                if (animation.idle) this.animations.delete(animation);
            }
            const events = this.animationEvents;
            this.animationEvents = [];
            for (const event of events) event();
            // The Fiber scheduler uses milliseconds. Keep the root's timeline
            // continuous across pauses and cap a resumed frame's delta.
            if (state.internal.rootId) {
                // Keep a spring's demand alive across this frame's receipt.
                // Releasing the last request and reacquiring it after drawing
                // resets the cadence and runs at the display rate on fast screens.
                if (this.animations.size && this.requestDemand) {
                    this.requestDemand(2);
                    continuing = true;
                }
                this.frameTimeMs += deltaMs;
                state.advance(this.frameTimeMs);
            }
            this.flushAfterFrame();
            this.gpuFramePacer?.recordFrame(readFenceContext(state.gl));
        } finally {
            this.rendering = false;
            this.lastFrameWorkMs = performance.now() - startedAt;
        }
        if (
            !continuing &&
            (this.animations.size > 0 || this.animationEvents.length > 0)
        )
            this.invalidate();
    };

    startAnimation = (animation: SceneAnimation) => {
        this.animations.add(animation);
        this.invalidate();
    };

    removeAnimation = (animation: SceneAnimation) => {
        this.animations.delete(animation);
    };

    queueAnimationEvent = (event: () => void) => {
        this.animationEvents.push(event);
        this.invalidate();
    };

    flushAfterFrame = () => {
        for (const listener of this.afterFrame) listener();
    };

    subscribeAfterFrame = (listener: () => void) => {
        this.afterFrame.add(listener);
        return () => {
            this.afterFrame.delete(listener);
        };
    };

    /**
     * Waits for the GPU to finish each frame before the next one starts (see
     * `GpuFramePacer`), for a scene whose responsiveness matters more than its
     * frame rate.
     */
    setGpuFramePacing = (enabled: boolean) => {
        if (enabled === (this.gpuFramePacer !== null)) return;
        this.gpuFramePacer?.release();
        this.gpuFramePacer = enabled ? new GpuFramePacer() : null;
    };

    setVisible = (visible: boolean) => {
        if (this.visible === visible) return;
        this.visible = visible;
        this.lastTimestamp = null;
        if (visible) this.invalidate();
        else this.cancelFrame();
    };

    private cancelFrame() {
        if (this.frame !== null) cancelAnimationFrame(this.frame);
        this.frame = null;
    }

    connect = (requestDemand?: (frames: number) => void) => {
        this.requestDemand = requestDemand;
        const originalInvalidate = this.store.getState().invalidate;
        this.connected = true;
        const protectRoot = () => {
            const state = this.store.getState();
            // Store subscriptions inside R3F bypass state.invalidate. Keep the
            // root out of that loop even after resize/configuration changes.
            if (state.frameloop !== 'never') state.setFrameloop('never');
            if (state.invalidate !== this.invalidate) {
                this.store.setState({ invalidate: this.invalidate });
            }
            this.invalidate();
        };
        const unsubscribe = this.store.subscribe(protectRoot);
        protectRoot();
        return () => {
            this.connected = false;
            this.requestDemand = undefined;
            this.cancelFrame();
            this.gpuFramePacer?.release();
            this.lastTimestamp = null;
            unsubscribe();
            this.store.setState({ invalidate: originalInvalidate });
        };
    };
}

export function getSceneRootRuntime(store: RootStore) {
    let runtime = roots.get(store);
    if (!runtime) {
        runtime = new SceneRootRuntime(store);
        roots.set(store, runtime);
    }
    return runtime;
}
