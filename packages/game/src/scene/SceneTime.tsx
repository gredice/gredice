'use client';

import { useStore, useThree } from '@react-three/fiber';
import {
    createContext,
    type PropsWithChildren,
    useCallback,
    useContext,
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
    useSyncExternalStore,
} from 'react';
import type { IUniform } from 'three';
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion';
import {
    type GameRuntimeDeadline,
    type GameRuntimeFixedStep,
    type GameRuntimeFixedStepLeaseOptions,
    GameRuntimeScheduler,
} from './GameRuntimeScheduler';
import type { RuntimeFrameLoopProfileTelemetry } from './gameProfileMetadata';
import { bindRuntimeFrameLoopProfileTelemetry } from './gameProfileMetadata';
import { SceneFrameProvider } from './SceneFrameProvider';
import { SceneSpringAnimationContext } from './SceneSpringContext';
import { createSceneElapsedTimeReaders } from './sceneElapsedTime';
import {
    createScenePostRenderDispatcher,
    type ScenePostRenderListener,
} from './scenePostRenderDispatcher';
import {
    isWebGpuRenderer,
    readSceneRenderCount,
    type SceneRenderer,
} from './sceneRenderer';
import { getSceneRootRuntime } from './sceneRootRuntime';
import { registerGameSceneRuntimeActivity } from './sceneRuntimeActivity';
import { useSceneFrameJob } from './useSceneFrameJob';

export const sceneFrameRates = {
    ambient: 30,
    interactive: 60,
} as const;

const sceneTimeFramePriority = 1_000;

type SceneTimeContextValue = {
    acquireContinuousRender: (
        owner: string,
        framesPerSecond?: number,
    ) => () => void;
    acquireFixedStepWork: (
        owner: string,
        options: GameRuntimeFixedStepLeaseOptions,
    ) => () => void;
    continuousRenderLeasesEnabled: boolean;
    fixedTimeSeconds: number | undefined;
    requestRender: (reason: string, frames?: number) => boolean;
    scheduleDeadline: (
        owner: string,
        absoluteTimeMs: number,
        callback: (deadline: GameRuntimeDeadline) => void,
    ) => () => void;
    scheduleDeadlineAfter: (
        owner: string,
        delayMs: number,
        callback: (deadline: GameRuntimeDeadline) => void,
    ) => () => void;
    getRuntimeVisible: () => boolean;
    readContinuousRender: () => boolean;
    skipFrameRateSample: () => void;
    subscribeRuntimeVisibility: (
        listener: (visible: boolean) => void,
    ) => () => void;
    subscribeSceneAfterRender: (
        listener: ScenePostRenderListener,
    ) => () => void;
    subscribeSceneFrameReceipt: (
        listener: ScenePostRenderListener,
    ) => () => void;
    subscribeSceneResume: (listener: () => void) => () => void;
    flushScenePostRender: (timestampMs: number) => boolean;
    flushSubmittedFrame: (timestampMs: number) => boolean;
    timeUniform: IUniform<number>;
    readElapsedTimeSeconds: () => number;
    readFrameElapsedSeconds: () => number;
    readWallClockSeconds: () => number;
};

const SceneTimeContext = createContext<SceneTimeContextValue | null>(null);

function readRendererContextAvailable(gl: SceneRenderer) {
    return isWebGpuRenderer(gl) || !gl.getContext().isContextLost();
}

function readCanvasViewportVisible(canvas: HTMLCanvasElement) {
    const bounds = canvas.getBoundingClientRect();
    return (
        bounds.width > 0 &&
        bounds.height > 0 &&
        bounds.bottom > 0 &&
        bounds.right > 0 &&
        bounds.top < window.innerHeight &&
        bounds.left < window.innerWidth
    );
}

export function SceneTimeProvider({
    adaptiveAmbientEnabled = false,
    ambientFramesPerSecond,
    animateSprings = true,
    baseFramesPerSecond = 0,
    children,
    continuousRenderLeasesEnabled = true,
    fixedTimeSeconds,
    gpuFramePacing = false,
    manualFrameloop = false,
    runtimeFrameLoop,
    suspendWhenOffscreen = true,
}: PropsWithChildren<{
    adaptiveAmbientEnabled?: boolean;
    ambientFramesPerSecond?: number;
    animateSprings?: boolean;
    baseFramesPerSecond?: number;
    continuousRenderLeasesEnabled?: boolean;
    fixedTimeSeconds?: number;
    /** Holds each frame until the GPU has finished the previous one. */
    gpuFramePacing?: boolean;
    manualFrameloop?: boolean;
    runtimeFrameLoop?: RuntimeFrameLoopProfileTelemetry;
    suspendWhenOffscreen?: boolean;
}>) {
    const resolvedAmbientFramesPerSecond =
        ambientFramesPerSecond ?? baseFramesPerSecond;
    const reducedMotion = usePrefersReducedMotion();
    const fixedTime = Number.isFinite(fixedTimeSeconds)
        ? Math.max(0, fixedTimeSeconds ?? 0)
        : undefined;
    const timeUniform = useMemo<IUniform<number>>(
        () => ({ value: fixedTime ?? 0 }),
        [fixedTime],
    );
    const fixedTimeRef = useRef(fixedTime);
    fixedTimeRef.current = fixedTime;
    const [elapsedTimeReaders] = useState(() =>
        createSceneElapsedTimeReaders(
            () => globalThis.performance.now(),
            () => fixedTimeRef.current,
        ),
    );
    const rootStore = useStore();
    const rootRuntime = getSceneRootRuntime(rootStore);
    const gl = useThree((state): SceneRenderer => state.renderer);
    const visibilityReadyRef = useRef(false);
    const frameStartRef = useRef<number | null>(null);
    const frameElapsedRef = useRef(0);
    const readFrameElapsedSeconds = useCallback(
        () => frameElapsedRef.current,
        [],
    );
    // Dedicated diagnostics install the observer before this root mounts.
    // Normal profiling and production retain no callback or event history.
    const unexpectedWakeupObserver: unknown = runtimeFrameLoop
        ? Reflect.get(
              globalThis,
              '__grediceGameRuntimeUnexpectedWakeupObserver',
          )
        : undefined;
    const [scheduler] = useState(
        () =>
            new GameRuntimeScheduler({
                ambientFramesPerSecond: resolvedAmbientFramesPerSecond,
                baseFramesPerSecond,
                cancelFrame: (handle) => {
                    if (typeof handle === 'number') {
                        window.cancelAnimationFrame(handle);
                    }
                },
                clearTimeout: (handle) => {
                    if (typeof handle === 'number') {
                        window.clearTimeout(handle);
                    }
                },
                initialVisibility: {
                    canvasVisible: false,
                    contextAvailable: false,
                    documentVisible: false,
                    requireCanvasVisible: suspendWhenOffscreen,
                },
                invalidate: rootRuntime.requestFrame,
                now: () => globalThis.performance.now(),
                onUnexpectedWakeup:
                    typeof unexpectedWakeupObserver === 'function'
                        ? (event) => unexpectedWakeupObserver(event)
                        : undefined,
                requestFrame: (callback) =>
                    window.requestAnimationFrame(callback),
                setTimeout: (callback, delayMs) =>
                    window.setTimeout(callback, delayMs),
            }),
    );
    const [postRenderDispatcher] = useState(() =>
        createScenePostRenderDispatcher({
            recordFrameReceipt: (timestampMs) => {
                if (!visibilityReadyRef.current) {
                    return false;
                }
                scheduler.recordFrameCallback(timestampMs);
                return true;
            },
        }),
    );
    const lifecycleGenerationRef = useRef(0);
    useLayoutEffect(() => {
        const disconnect = rootRuntime.connect((frames) => {
            if (!manualFrameloop) {
                scheduler.requestCoalescedRender('r3f-root-update', frames);
            }
        });
        const unsubscribe = scheduler.subscribeVisibility(
            rootRuntime.setVisible,
        );
        return () => {
            unsubscribe();
            rootRuntime.setVisible(false);
            disconnect();
        };
    }, [manualFrameloop, rootRuntime, scheduler]);

    useLayoutEffect(() => {
        rootRuntime.setGpuFramePacing(gpuFramePacing);
        return () => rootRuntime.setGpuFramePacing(false);
    }, [gpuFramePacing, rootRuntime]);

    useEffect(() => {
        scheduler.setBaseFramesPerSecond(baseFramesPerSecond);
        scheduler.setAmbientFramesPerSecond(resolvedAmbientFramesPerSecond);
        scheduler.setAdaptiveAmbientEnabled(
            adaptiveAmbientEnabled &&
                !reducedMotion &&
                !manualFrameloop &&
                fixedTime === undefined &&
                baseFramesPerSecond === 0 &&
                resolvedAmbientFramesPerSecond === sceneFrameRates.ambient,
        );
    }, [
        adaptiveAmbientEnabled,
        baseFramesPerSecond,
        fixedTime,
        manualFrameloop,
        reducedMotion,
        resolvedAmbientFramesPerSecond,
        scheduler,
    ]);

    useEffect(() => {
        if (!runtimeFrameLoop) {
            return;
        }

        return bindRuntimeFrameLoopProfileTelemetry(
            runtimeFrameLoop,
            () => ({
                ...scheduler.getSnapshot(),
                sceneTimeSeconds: timeUniform.value,
            }),
            undefined,
            () => scheduler.getFrequentProfileSnapshot(),
        );
    }, [runtimeFrameLoop, scheduler, timeUniform]);

    useEffect(() => {
        const generation = lifecycleGenerationRef.current + 1;
        lifecycleGenerationRef.current = generation;

        return () => {
            const suspensionGeneration = lifecycleGenerationRef.current + 1;
            lifecycleGenerationRef.current = suspensionGeneration;
            // Next.js keeps the page a player leaves and only runs its
            // cleanups. When the player goes back, the same scheduler has to
            // run again, so this suspends it like a hidden tab instead of
            // disposing it. That also cancels its pending callback, which is
            // all a real unmount needs. React StrictMode sets the effect up
            // again at once, before the microtask, and nothing is suspended.
            globalThis.queueMicrotask(() => {
                if (lifecycleGenerationRef.current === suspensionGeneration) {
                    scheduler.setDocumentVisible(false);
                }
            });
        };
    }, [scheduler]);

    useEffect(() => {
        const registration = registerGameSceneRuntimeActivity(
            scheduler.getEffectiveVisibility(),
        );
        const unsubscribe = scheduler.subscribeVisibility(
            registration.setActive,
        );
        return () => {
            unsubscribe();
            registration.unregister();
        };
    }, [scheduler]);

    useEffect(() => {
        let active = true;
        visibilityReadyRef.current = false;
        const canvas = gl.domElement;
        const updateVisibility = (
            visibility: Parameters<typeof scheduler.setVisibility>[0],
        ) => {
            if (active) {
                scheduler.setVisibility(visibility);
            }
        };
        const handleDocumentVisibility = () => {
            updateVisibility({ documentVisible: !document.hidden });
        };
        const handlePageHide = () => {
            updateVisibility({ documentVisible: false });
        };
        const handlePageShow = () => {
            updateVisibility({ documentVisible: !document.hidden });
        };
        const handleContextLost = () => {
            updateVisibility({ contextAvailable: false });
        };
        const webGpu = isWebGpuRenderer(gl) ? gl : null;
        const previousDeviceLoss = webGpu?.onDeviceLost;
        if (webGpu && previousDeviceLoss) {
            webGpu.onDeviceLost = (info) => {
                previousDeviceLoss.call(webGpu, info);
                handleContextLost();
            };
        }
        const handleContextRestored = () => {
            updateVisibility({
                contextAvailable: readRendererContextAvailable(gl),
            });
        };
        const canObserveCanvas =
            suspendWhenOffscreen && typeof IntersectionObserver !== 'undefined';
        const observer = canObserveCanvas
            ? new IntersectionObserver(([entry]) => {
                  updateVisibility({
                      canvasVisible: Boolean(
                          entry?.isIntersecting &&
                              entry.intersectionRect.width > 0 &&
                              entry.intersectionRect.height > 0,
                      ),
                  });
              })
            : null;

        document.addEventListener('visibilitychange', handleDocumentVisibility);
        window.addEventListener('pagehide', handlePageHide);
        window.addEventListener('pageshow', handlePageShow);
        canvas.addEventListener('webglcontextlost', handleContextLost);
        canvas.addEventListener('webglcontextrestored', handleContextRestored);
        observer?.observe(canvas);
        updateVisibility({
            canvasVisible:
                !canObserveCanvas || readCanvasViewportVisible(canvas),
            contextAvailable: readRendererContextAvailable(gl),
            documentVisible: !document.hidden,
            requireCanvasVisible: suspendWhenOffscreen,
        });
        visibilityReadyRef.current = true;

        return () => {
            active = false;
            visibilityReadyRef.current = false;
            if (webGpu && previousDeviceLoss)
                webGpu.onDeviceLost = previousDeviceLoss;
            observer?.disconnect();
            document.removeEventListener(
                'visibilitychange',
                handleDocumentVisibility,
            );
            window.removeEventListener('pagehide', handlePageHide);
            window.removeEventListener('pageshow', handlePageShow);
            canvas.removeEventListener('webglcontextlost', handleContextLost);
            canvas.removeEventListener(
                'webglcontextrestored',
                handleContextRestored,
            );
        };
    }, [gl, scheduler, suspendWhenOffscreen]);

    useSceneFrameJob(
        ({ elapsed }) => {
            frameElapsedRef.current = elapsed;
            frameStartRef.current = readSceneRenderCount(gl);
            timeUniform.value = fixedTime ?? elapsed;
            postRenderDispatcher.markRenderedFrame();
        },
        { priority: sceneTimeFramePriority },
    );

    // Consume this frame's requests before child finish callbacks can ask
    // for the next one. Otherwise a frozen, demand-driven scene can stall.
    useSceneFrameJob(
        () => {
            if (
                !manualFrameloop &&
                frameStartRef.current !== null &&
                readSceneRenderCount(gl) > frameStartRef.current
            ) {
                postRenderDispatcher.flushRenderedFrame(performance.now());
            }
        },
        { phase: 'finish', priority: sceneTimeFramePriority },
    );

    const contextValue = useMemo<SceneTimeContextValue>(
        () => ({
            acquireContinuousRender: (owner, framesPerSecond) =>
                scheduler.acquireSharedRenderLease(owner, framesPerSecond),
            acquireFixedStepWork: (owner, options) =>
                scheduler.acquireFixedStepLease(owner, options),
            continuousRenderLeasesEnabled,
            fixedTimeSeconds: fixedTime,
            flushScenePostRender: (timestampMs) => {
                if (
                    frameStartRef.current === null ||
                    readSceneRenderCount(gl) <= frameStartRef.current ||
                    !postRenderDispatcher.hasRenderedFramePending()
                ) {
                    return false;
                }
                rootRuntime.flushAfterFrame();
                // A nonmanual root may have delivered its receipt via the
                // root callback above. Manual captures deliver it here.
                if (postRenderDispatcher.hasRenderedFramePending()) {
                    postRenderDispatcher.flushRenderedFrame(timestampMs);
                }
                return true;
            },
            flushSubmittedFrame: postRenderDispatcher.flushRenderedFrame,
            getRuntimeVisible: () => scheduler.getEffectiveVisibility(),
            readContinuousRender: () => scheduler.isRenderingContinuously(),
            readFrameElapsedSeconds,
            requestRender: (reason, frames) =>
                scheduler.requestRender(reason, frames),
            scheduleDeadline: (owner, absoluteTimeMs, callback) =>
                scheduler.scheduleDeadline(owner, absoluteTimeMs, callback),
            scheduleDeadlineAfter: (owner, delayMs, callback) =>
                scheduler.scheduleDeadlineAfter(owner, delayMs, callback),
            skipFrameRateSample: () => scheduler.skipFrameRateSample(),
            subscribeSceneResume: (listener) =>
                scheduler.subscribeResume(listener),
            subscribeSceneAfterRender:
                postRenderDispatcher.subscribeAfterRender,
            subscribeSceneFrameReceipt:
                postRenderDispatcher.subscribeFrameReceipt,
            subscribeRuntimeVisibility: (listener) =>
                scheduler.subscribeVisibility(listener),
            timeUniform,
            ...elapsedTimeReaders,
        }),
        [
            continuousRenderLeasesEnabled,
            fixedTime,
            gl,
            postRenderDispatcher,
            readFrameElapsedSeconds,
            rootRuntime,
            scheduler,
            timeUniform,
            elapsedTimeReaders,
        ],
    );

    return (
        <SceneTimeContext.Provider value={contextValue}>
            <SceneSpringAnimationContext.Provider
                value={animateSprings && !manualFrameloop}
            >
                <SceneFrameProvider>{children}</SceneFrameProvider>
            </SceneSpringAnimationContext.Provider>
        </SceneTimeContext.Provider>
    );
}

function useSceneTimeContext() {
    const sceneTime = useContext(SceneTimeContext);
    if (!sceneTime) {
        throw new Error('Missing SceneTimeProvider in the scene tree');
    }
    return sceneTime;
}

export function useSceneTimeUniform() {
    return useSceneTimeContext().timeUniform;
}

/** Rare semantic events share provider lifetime time, including idle/hidden elapsed periods. */
export function useSceneElapsedTimeReader() {
    return useSceneTimeContext().readElapsedTimeSeconds;
}

/** Reads the last Fiber frame time from outside a frame callback. */
export function useSceneFrameElapsedTimeReader() {
    return useSceneTimeContext().readFrameElapsedSeconds;
}

/** Monotonic time since the scene provider mounted, including in frozen scenes. */
export function useSceneWallClockTimeReader() {
    return useSceneTimeContext().readWallClockSeconds;
}

export function useSceneFixedTimeSeconds() {
    return useSceneTimeContext().fixedTimeSeconds;
}

export function useSceneRuntimeVisibility() {
    const { getRuntimeVisible, subscribeRuntimeVisibility } =
        useSceneTimeContext();
    return { getRuntimeVisible, subscribeRuntimeVisibility };
}

export function useSceneRuntimeVisible() {
    const { getRuntimeVisible, subscribeRuntimeVisibility } =
        useSceneRuntimeVisibility();
    return useSyncExternalStore(
        subscribeRuntimeVisibility,
        getRuntimeVisible,
        () => false,
    );
}

/**
 * Reads, at frame time, whether the scene renders at a steady rate (another
 * lease or a base frame rate), so an ambient effect can animate on those
 * frames without holding a lease of its own and hold still otherwise.
 */
export function useSceneContinuousRenderReader() {
    return useSceneTimeContext().readContinuousRender;
}

/** For a frame that is late because it waits to time the GPU. */
export function useSceneFrameRateSampleSkip() {
    return useContext(SceneTimeContext)?.skipFrameRateSample;
}

export function useSceneTimeInvalidation(
    owner: string,
    enabled = true,
    framesPerSecond?: number,
) {
    const sceneTime = useSceneTimeContext();

    useEffect(() => {
        if (!enabled || !sceneTime.continuousRenderLeasesEnabled) {
            return;
        }

        return sceneTime.acquireContinuousRender(owner, framesPerSecond);
    }, [enabled, framesPerSecond, owner, sceneTime]);
}

export function useSceneFixedStepWork({
    callback,
    enabled = true,
    maxDeltaMs,
    owner,
    stepsPerSecond,
}: {
    callback: (step: GameRuntimeFixedStep) => void;
    enabled?: boolean;
    maxDeltaMs?: number;
    owner: string;
    stepsPerSecond: number;
}) {
    const sceneTime = useSceneTimeContext();
    const callbackRef = useRef(callback);
    callbackRef.current = callback;

    useEffect(() => {
        if (!enabled) {
            return;
        }

        return sceneTime.acquireFixedStepWork(owner, {
            callback: (step) => callbackRef.current(step),
            maxDeltaMs,
            stepsPerSecond,
        });
    }, [enabled, maxDeltaMs, owner, sceneTime, stepsPerSecond]);
}

export function useSceneDeadline({
    callback,
    deadlineMs,
    enabled = true,
    owner,
}: {
    callback: (deadline: GameRuntimeDeadline) => void;
    deadlineMs: number | null;
    enabled?: boolean;
    owner: string;
}) {
    const sceneTime = useSceneTimeContext();
    const callbackRef = useRef(callback);
    callbackRef.current = callback;

    useEffect(() => {
        if (!enabled || deadlineMs === null) {
            return;
        }

        return sceneTime.scheduleDeadline(owner, deadlineMs, (deadline) =>
            callbackRef.current(deadline),
        );
    }, [deadlineMs, enabled, owner, sceneTime]);
}

export function useSceneScheduleDeadlineAfter() {
    return useContext(SceneTimeContext)?.scheduleDeadlineAfter;
}

export function useSceneRenderRequest() {
    const sceneTime = useContext(SceneTimeContext);
    const invalidate = useThree((state) => state.invalidate);
    return useCallback(
        (reason: string, frames?: number) => {
            if (sceneTime) return sceneTime.requestRender(reason, frames);
            invalidate(frames);
            return true;
        },
        [invalidate, sceneTime],
    );
}

export function useScenePostRenderFlush() {
    return useSceneTimeContext().flushScenePostRender;
}

export function useSceneSubmittedFrameFlush() {
    return useSceneTimeContext().flushSubmittedFrame;
}

export function useSceneAfterRenderSubscription() {
    return useSceneTimeContext().subscribeSceneAfterRender;
}

export function useSceneFrameReceiptSubscription() {
    return useSceneTimeContext().subscribeSceneFrameReceipt;
}

export function useSceneResume(listener: () => void) {
    const sceneTime = useContext(SceneTimeContext);

    useEffect(
        () => sceneTime?.subscribeSceneResume(listener),
        [listener, sceneTime],
    );
}
