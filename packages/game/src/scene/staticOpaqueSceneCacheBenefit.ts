/*
 * Runtime benefit gate for the layered static opaque cache.
 *
 * The cache only stays enabled while it saves more GPU work than it spends on
 * captures and composition. Measured GPU time decides when timer queries are
 * available. Submitted work remains a diagnostic: it never establishes a GPU
 * saving, and only names the reason of a loss without GPU evidence. Missing
 * measured evidence ends the probe and releases its targets for a cooldown that
 * doubles every time until a window pays again.
 *
 * A window spans camera moves, edits and the light's minute step. Each of them
 * costs a new capture, and the window asks whether the hits between them paid.
 *
 * One window can lose by accident: the garden still loads, the clock of the GPU
 * changes between a probe and its hits, or a timer result is dropped. Only two
 * losing windows in a row turn the cache off. A window without any result is no
 * accident: another owner holds the timer, and the next window would get none.
 */

// Hits and captures needed before a window is judged.
export const staticOpaqueSceneCacheBenefitWindowFrames = 60;
// Admitted windows must collect three spaced probes without restarting a burst.
export const staticOpaqueSceneCacheBenefitEnabledWindowFrames = 120;
// Captures that end a window early, so capture churn is caught quickly. An
// admitted window first waits for its spaced samples.
export const staticOpaqueSceneCacheBenefitWindowCaptures = 8;
// GPU samples needed per kind before caching can be admitted.
export const staticOpaqueSceneCacheBenefitMinimumGpuSamples = 3;
// Sub-millisecond fields need a useful margin before retaining large GPU targets.
export const staticOpaqueSceneCacheBenefitMinimumGpuSavingsMs = 0.1;
export const staticOpaqueSceneCacheBenefitMinimumGpuSavingsRatio = 0.05;
// A live probe frame is rendered after this many hits and captures.
export const staticOpaqueSceneCacheBenefitProbeInterval = 30;
// Frames before the first probes, so the first live samples arrive early.
export const staticOpaqueSceneCacheBenefitInitialProbeInterval = 4;
// Hits right before a probe that it is compared with. A live frame or a capture
// is heavy enough to raise the clock of the GPU for the next few frames, while
// most of a window runs at the resting clock.
const pairedSampleFrames = 2;
export const staticOpaqueSceneCacheBenefitCooldownMs = 30_000;
export const staticOpaqueSceneCacheBenefitMaximumCooldownMs = 300_000;

/** When the gate measures, and how much it wants to see before it decides. */
export type StaticOpaqueSceneCacheBenefitCadence = {
    enabledWindowFrames: number;
    initialProbeInterval: number;
    minimumGpuSamples: number;
    probeInterval: number;
    /** What a capture without a result costs on top of a live frame, in live frames. */
    unmeasuredCaptureCost: number;
    windowCaptures: number;
    windowFrames: number;
};

// Timer queries cost nothing and count nanoseconds.
export const staticOpaqueSceneCacheQueryCadence: StaticOpaqueSceneCacheBenefitCadence =
    {
        enabledWindowFrames: staticOpaqueSceneCacheBenefitEnabledWindowFrames,
        initialProbeInterval: staticOpaqueSceneCacheBenefitInitialProbeInterval,
        minimumGpuSamples: staticOpaqueSceneCacheBenefitMinimumGpuSamples,
        probeInterval: staticOpaqueSceneCacheBenefitProbeInterval,
        // Its result comes too late for the last frames of a window. Assume the
        // most: both passes draw as much as a live frame.
        unmeasuredCaptureCost: 2,
        windowCaptures: staticOpaqueSceneCacheBenefitWindowCaptures,
        windowFrames: staticOpaqueSceneCacheBenefitWindowFrames,
    };

// Without them the page stands still for each sample, and its clock counts
// whole milliseconds. So the gate measures less often and compares more
// samples. Both windows have room for them wherever the captures fall.
export const staticOpaqueSceneCacheWaitCadence: StaticOpaqueSceneCacheBenefitCadence =
    {
        enabledWindowFrames: 840,
        initialProbeInterval: 10,
        minimumGpuSamples: 6,
        probeInterval: 120,
        // No capture is timed. In seven of eight gardens measured in Chromium
        // it cost 0.75 to 1.5 live frames.
        unmeasuredCaptureCost: 1.5,
        // A probe needs two hits before it. So this only ends a trial early
        // while the camera stops for less than that.
        windowCaptures: 30,
        windowFrames: 90,
    };
// Work model: triangles that cost about as much as one submission, and the
// cost of shading every pixel once, in submissions.
const trianglesPerSubmission = 10_000;
const fullScreenPassSubmissions = 2;
// The replay is one submission plus one cheap full-screen texel-fetch pass.
const compositeSubmissions = 1 + fullScreenPassSubmissions / 2;

export type StaticOpaqueSceneCacheBenefitStatus =
    | 'disabled'
    | 'enabled'
    | 'probing';

export type StaticOpaqueSceneCacheBenefitReason =
    | 'gpu-cost'
    | 'gpu-savings'
    | 'gpu-unavailable'
    | 'warming-up'
    | 'work-cost';

export type StaticOpaqueSceneCacheBenefitSampleKind =
    | 'capture'
    | 'hit'
    | 'live';

export type StaticOpaqueSceneCacheBenefitFrame = {
    action: 'capture' | 'hit';
    /** Static scene renders in this capture: 2 when cloud response is captured. */
    capturePasses?: number;
    staticSubmissions: number;
    staticTriangles: number;
};

type StaticOpaqueSceneCacheBenefitWindow = {
    captureGpuMs: number[];
    captures: number;
    gpuCaptures: number;
    gpuHits: number;
    /** The last hits since a capture. They wait for a probe to compare. */
    hitGpuMs: number[];
    hits: number;
    liveGpuMs: number[];
    /** How much longer each probe took than the hits right before it. */
    savedGpuMs: number[];
    workUnits: number;
};

export type StaticOpaqueSceneCacheBenefitState = {
    cadence: StaticOpaqueSceneCacheBenefitCadence;
    consecutiveLosses: number;
    disabledUntilMs: number;
    /** The last window lost, so another one turns the cache off. */
    doubted: boolean;
    evaluations: number;
    framesSinceProbe: number;
    lastNetGpuMsPerFrame: number | null;
    lastNetWorkPerFrame: number | null;
    reason: StaticOpaqueSceneCacheBenefitReason;
    status: StaticOpaqueSceneCacheBenefitStatus;
    window: StaticOpaqueSceneCacheBenefitWindow;
    windowId: number;
};

function createWindow(): StaticOpaqueSceneCacheBenefitWindow {
    return {
        captureGpuMs: [],
        captures: 0,
        gpuCaptures: 0,
        gpuHits: 0,
        hitGpuMs: [],
        hits: 0,
        liveGpuMs: [],
        savedGpuMs: [],
        workUnits: 0,
    };
}

export function createStaticOpaqueSceneCacheBenefitState(
    cadence = staticOpaqueSceneCacheQueryCadence,
): StaticOpaqueSceneCacheBenefitState {
    return {
        cadence,
        consecutiveLosses: 0,
        disabledUntilMs: 0,
        doubted: false,
        evaluations: 0,
        framesSinceProbe: 0,
        lastNetGpuMsPerFrame: null,
        lastNetWorkPerFrame: null,
        reason: 'warming-up',
        status: 'probing',
        window: createWindow(),
        windowId: 0,
    };
}

/** Preference changes start a fresh probe without reusing a pending query's ID. */
export function restartStaticOpaqueSceneCacheBenefit(
    state: StaticOpaqueSceneCacheBenefitState,
): StaticOpaqueSceneCacheBenefitState {
    return {
        ...createStaticOpaqueSceneCacheBenefitState(state.cadence),
        windowId: state.windowId + 1,
    };
}

function finiteNonNegative(value: number | undefined) {
    return typeof value === 'number' && Number.isFinite(value)
        ? Math.max(0, value)
        : 0;
}

function average(values: readonly number[]) {
    let total = 0;
    for (const value of values) {
        total += value;
    }
    return values.length > 0 ? total / values.length : 0;
}

/** The average of the middle half. For three to six values it is the median. */
function middleAverage(values: readonly number[]) {
    const sorted = [...values].sort((left, right) => left - right);
    const outer = Math.ceil(sorted.length / 4);
    return average(sorted.slice(outer, -outer));
}

/** Static work one live render would submit, in submission units. */
export function estimateStaticOpaqueSceneCacheWork({
    staticSubmissions,
    staticTriangles,
}: Pick<
    StaticOpaqueSceneCacheBenefitFrame,
    'staticSubmissions' | 'staticTriangles'
>) {
    return (
        finiteNonNegative(staticSubmissions) +
        finiteNonNegative(staticTriangles) / trianglesPerSubmission +
        fullScreenPassSubmissions
    );
}

/**
 * Net work a frame saves compared with rendering the static layers live.
 * A hit replaces the static render with the composite. A capture renders the
 * static layers once per capture pass and then composites.
 */
export function estimateStaticOpaqueSceneCacheFrameWorkSavings(
    frame: StaticOpaqueSceneCacheBenefitFrame,
) {
    const staticWork = estimateStaticOpaqueSceneCacheWork(frame);
    if (frame.action === 'hit') {
        return staticWork - compositeSubmissions;
    }
    const capturePasses = Math.max(
        1,
        Math.floor(finiteNonNegative(frame.capturePasses ?? 1)),
    );
    return -(staticWork * (capturePasses - 1) + compositeSubmissions);
}

export function isStaticOpaqueSceneCacheBenefitAllowed(
    state: StaticOpaqueSceneCacheBenefitState,
    nowMs: number,
) {
    return state.status !== 'disabled' || nowMs >= state.disabledUntilMs;
}

/** Returns a probing state once a disabled state's cooldown has elapsed. */
export function resumeStaticOpaqueSceneCacheBenefit(
    state: StaticOpaqueSceneCacheBenefitState,
    nowMs: number,
): StaticOpaqueSceneCacheBenefitState {
    if (state.status !== 'disabled' || nowMs < state.disabledUntilMs) {
        return state;
    }
    return {
        ...state,
        framesSinceProbe: 0,
        reason: 'warming-up',
        status: 'probing',
        window: createWindow(),
        windowId: state.windowId + 1,
    };
}

function getProbeInterval({
    cadence,
    status,
    window,
}: StaticOpaqueSceneCacheBenefitState) {
    return status === 'probing' &&
        window.savedGpuMs.length < cadence.minimumGpuSamples
        ? cadence.initialProbeInterval
        : cadence.probeInterval;
}

function getWindowFrames({
    cadence,
    status,
}: StaticOpaqueSceneCacheBenefitState) {
    return status === 'enabled'
        ? cadence.enabledWindowFrames
        : cadence.windowFrames;
}

function getFramesUntilProbe(state: StaticOpaqueSceneCacheBenefitState) {
    return getProbeInterval(state) - state.framesSinceProbe;
}

/** True when this hit frame should render live to sample the live GPU cost. */
export function shouldProbeStaticOpaqueSceneCacheLive(
    state: StaticOpaqueSceneCacheBenefitState,
    gpuTimingAvailable: boolean,
) {
    return (
        gpuTimingAvailable &&
        state.status !== 'disabled' &&
        getFramesUntilProbe(state) <= 0
    );
}

/**
 * True for the last hits before a probe. They are timed even when another
 * owner times every frame, so each live sample gets cached ones beside it; the
 * owner keeps the frames in between.
 */
export function isStaticOpaqueSceneCacheHitSampleDue(
    state: StaticOpaqueSceneCacheBenefitState,
) {
    return (
        state.status !== 'disabled' &&
        getFramesUntilProbe(state) <= pairedSampleFrames
    );
}

export function recordStaticOpaqueSceneCacheLiveProbe(
    state: StaticOpaqueSceneCacheBenefitState,
): StaticOpaqueSceneCacheBenefitState {
    return { ...state, framesSinceProbe: 0 };
}

export function recordStaticOpaqueSceneCacheBenefitGpuSample(
    state: StaticOpaqueSceneCacheBenefitState,
    kind: StaticOpaqueSceneCacheBenefitSampleKind,
    elapsedMs: number,
    windowId = state.windowId,
): StaticOpaqueSceneCacheBenefitState {
    if (
        state.status === 'disabled' ||
        windowId !== state.windowId ||
        !Number.isFinite(elapsedMs) ||
        elapsedMs < 0
    ) {
        return state;
    }
    const append = (values: readonly number[], value: number) =>
        [...values, value].slice(-getWindowFrames(state));
    const window = { ...state.window };
    // Results arrive in the order of their frames.
    if (kind === 'capture') {
        window.captureGpuMs = append(window.captureGpuMs, elapsedMs);
        window.hitGpuMs = [];
    } else if (kind === 'hit') {
        window.hitGpuMs = [...window.hitGpuMs, elapsedMs].slice(
            -pairedSampleFrames,
        );
    } else {
        window.liveGpuMs = append(window.liveGpuMs, elapsedMs);
        if (window.hitGpuMs.length > 0) {
            window.savedGpuMs = append(
                window.savedGpuMs,
                elapsedMs - average(window.hitGpuMs),
            );
        }
    }
    return { ...state, window };
}

/** Drop query evidence after disjoint/context changes without extending the probe. */
export function invalidateStaticOpaqueSceneCacheBenefitGpuSamples(
    state: StaticOpaqueSceneCacheBenefitState,
): StaticOpaqueSceneCacheBenefitState {
    if (state.status === 'disabled') {
        return state;
    }
    return {
        ...state,
        lastNetGpuMsPerFrame: null,
        reason: 'warming-up',
        status: 'probing',
        window: {
            ...state.window,
            captureGpuMs: [],
            gpuCaptures: 0,
            gpuHits: 0,
            hitGpuMs: [],
            liveGpuMs: [],
            savedGpuMs: [],
        },
        windowId: state.windowId + 1,
    };
}

/** What a capture costs on top of a live frame. */
function resolveCaptureCostMs(
    { captureGpuMs, liveGpuMs }: StaticOpaqueSceneCacheBenefitWindow,
    unmeasuredCaptureCost: number,
) {
    const liveMs = average(liveGpuMs);
    if (captureGpuMs.length === 0) return unmeasuredCaptureCost * liveMs;
    // A capture never draws less than a live frame. It only looks cheaper when
    // a moving camera has raised the clock of the GPU before it.
    return Math.max(0, average(captureGpuMs) - liveMs);
}

function resolveNetGpuMs(
    window: StaticOpaqueSceneCacheBenefitWindow,
    {
        minimumGpuSamples,
        unmeasuredCaptureCost,
    }: StaticOpaqueSceneCacheBenefitCadence,
) {
    if (window.savedGpuMs.length < minimumGpuSamples) {
        return null;
    }
    // One slow frame beside a probe must not outweigh the other probes.
    return (
        window.gpuHits * middleAverage(window.savedGpuMs) -
        window.gpuCaptures * resolveCaptureCostMs(window, unmeasuredCaptureCost)
    );
}

export function recordStaticOpaqueSceneCacheBenefitFrame(
    state: StaticOpaqueSceneCacheBenefitState,
    frame: StaticOpaqueSceneCacheBenefitFrame,
    nowMs: number,
): StaticOpaqueSceneCacheBenefitState {
    if (state.status === 'disabled') {
        return state;
    }

    const window: StaticOpaqueSceneCacheBenefitWindow = {
        ...state.window,
        captures: state.window.captures + (frame.action === 'capture' ? 1 : 0),
        hits: state.window.hits + (frame.action === 'hit' ? 1 : 0),
        gpuCaptures:
            state.window.gpuCaptures + (frame.action === 'capture' ? 1 : 0),
        gpuHits: state.window.gpuHits + (frame.action === 'hit' ? 1 : 0),
        workUnits:
            state.window.workUnits +
            estimateStaticOpaqueSceneCacheFrameWorkSavings(frame),
    };
    const framesSinceProbe = state.framesSinceProbe + 1;
    const next: StaticOpaqueSceneCacheBenefitState = {
        ...state,
        framesSinceProbe:
            frame.action === 'capture'
                ? // The probe waits for hits of the new picture.
                  Math.min(
                      framesSinceProbe,
                      getProbeInterval(state) - pairedSampleFrames,
                  )
                : framesSinceProbe,
        window,
    };
    const frames = window.hits + window.captures;
    const netGpuMs = resolveNetGpuMs(window, state.cadence);
    const captureLimitReached =
        window.captures >= state.cadence.windowCaptures &&
        (state.status === 'probing' || netGpuMs !== null);
    if (frames < getWindowFrames(state) && !captureLimitReached) {
        return next;
    }

    const gpuFrames = Math.max(1, window.gpuCaptures + window.gpuHits);
    const minimumNetGpuMs =
        Math.max(
            staticOpaqueSceneCacheBenefitMinimumGpuSavingsMs,
            average(window.liveGpuMs) *
                staticOpaqueSceneCacheBenefitMinimumGpuSavingsRatio,
        ) * gpuFrames;
    const profitable = netGpuMs !== null && netGpuMs >= minimumNetGpuMs;
    const evaluated = {
        ...next,
        evaluations: state.evaluations + 1,
        lastNetGpuMsPerFrame: netGpuMs === null ? null : netGpuMs / gpuFrames,
        lastNetWorkPerFrame: window.workUnits / frames,
        window: createWindow(),
        windowId: state.windowId + 1,
    };
    if (profitable) {
        return {
            ...evaluated,
            consecutiveLosses: 0,
            doubted: false,
            reason: 'gpu-savings',
            status: 'enabled',
        };
    }
    // A break of the timer leaves no result either, but it takes the frames
    // before it out of the GPU counts.
    const timerIsTaken =
        gpuFrames === frames &&
        window.captureGpuMs.length === 0 &&
        window.hitGpuMs.length === 0 &&
        window.liveGpuMs.length === 0;
    if (!state.doubted && !timerIsTaken) {
        return { ...evaluated, doubted: true };
    }

    const consecutiveLosses = state.consecutiveLosses + 1;
    return {
        ...evaluated,
        consecutiveLosses,
        doubted: false,
        disabledUntilMs:
            nowMs +
            Math.min(
                staticOpaqueSceneCacheBenefitMaximumCooldownMs,
                staticOpaqueSceneCacheBenefitCooldownMs *
                    2 ** (consecutiveLosses - 1),
            ),
        framesSinceProbe: 0,
        reason:
            netGpuMs !== null
                ? 'gpu-cost'
                : window.workUnits <= 0
                  ? 'work-cost'
                  : 'gpu-unavailable',
        status: 'disabled',
    };
}
