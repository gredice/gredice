'use client';

import { useProgress } from '@react-three/drei/legacy';
import { type RootState, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { Box3, OrthographicCamera, Vector3 } from 'three';
import { resolveCaptureCameraZoom } from '../controls/orthographicCameraFit';
import {
    gardenPreviewHeight,
    gardenPreviewMaxSizeBytes,
    gardenPreviewPixelRatio,
    gardenPreviewRendererVersion,
    gardenPreviewWidth,
} from '../gardenPreview';
import { useScenePostRenderFlush } from '../scene/SceneTime';
import {
    isWebGpuRenderer,
    readSceneDrawCalls,
    type SceneRenderer,
} from '../scene/sceneRenderer';
import {
    flipCapturePixelRows,
    type PublicGardenCaptureFrame,
    reverseCapturePixelRows,
} from './publicGardenCapturePixels';

const minimumWarmupMs = 1500;
const minimumStableMs = 500;
const minimumStableFrames = 2;
const minimumFallbackFrames = 2;
const fallbackStabilityWaitMs = 5000;
const snapshotTimeoutMs = 45_000;
const encodeTimeoutMs = 30_000;
const maximumCaptureWaitMs = 30_000;
const pixelReadPollIntervalMs = 8;
const webpQuality = 0.9;

export type PublicGardenCaptureOutput = {
    contentType?: 'image/png' | 'image/webp';
    height?: number;
    maxSizeBytes?: number;
    /** Canvas pixels per CSS pixel of the capture box; width/height are in canvas pixels. */
    pixelRatio?: number;
    quality?: number;
    width?: number;
};

/** Optional processing after framebuffer readback. The fallback can re-read transferred pixels. */
export type PublicGardenCaptureProcessor = (
    frame: PublicGardenCaptureFrame,
    encodeScene: (returnedPixels?: Uint8Array<ArrayBuffer>) => Promise<Blob>,
    signal: AbortSignal,
) => Promise<Blob>;

/**
 * Captures at the default preview size render at the shared preview pixel
 * ratio, so the canvas matches those dimensions. Outputs with their own size,
 * such as wallpapers, keep 1 unless they ask otherwise.
 */
export function resolvePublicGardenCapturePixelRatio(
    output: PublicGardenCaptureOutput | undefined,
) {
    if (output?.pixelRatio !== undefined) {
        return output.pixelRatio;
    }
    return output?.width === undefined && output?.height === undefined
        ? gardenPreviewPixelRatio
        : 1;
}

type PublicGardenCaptureProbeProps = {
    enabled: boolean;
    fitSceneObjectName?: string;
    fitScenePadding?: number;
    onCapture: (blob: Blob) => void;
    onError: (error: Error) => void;
    output?: PublicGardenCaptureOutput;
    processPixels?: PublicGardenCaptureProcessor;
    queriesIdle: boolean;
};

type CaptureViewBounds = {
    bottom: number;
    left: number;
    right: number;
    top: number;
};

export { resolveCaptureCameraZoom } from '../controls/orthographicCameraFit';

function viewBoundsSignature(bounds: CaptureViewBounds) {
    return [bounds.bottom, bounds.left, bounds.right, bounds.top]
        .map((value) => value.toFixed(3))
        .join('|');
}

type ResolvedCaptureOutput = {
    contentType: 'image/png' | 'image/webp';
    height: number;
    maxSizeBytes?: number;
    quality: number;
    width: number;
};

function resolveCaptureOutput(
    output: PublicGardenCaptureOutput | undefined,
): ResolvedCaptureOutput {
    return {
        contentType: output?.contentType ?? 'image/webp',
        height: output?.height ?? gardenPreviewHeight,
        maxSizeBytes: output ? output.maxSizeBytes : gardenPreviewMaxSizeBytes,
        quality: output?.quality ?? webpQuality,
        width: output?.width ?? gardenPreviewWidth,
    };
}

function toError(error: unknown) {
    return error instanceof Error ? error : new Error(String(error));
}

function frameSignature({
    calls,
    geometries,
    points,
    textures,
    triangles,
}: {
    calls: number;
    geometries: number;
    points: number;
    textures: number;
    triangles: number;
}) {
    return `${calls}|${triangles}|${points}|${geometries}|${textures}`;
}

export type CaptureStabilityState = {
    eligibleSince: number | null;
    firstNonBlankAt: number | null;
    signature: string | null;
    stableFrames: number;
    stableSince: number | null;
    validFrames: number;
};

export function createCaptureStabilityState(): CaptureStabilityState {
    return {
        eligibleSince: null,
        firstNonBlankAt: null,
        signature: null,
        stableFrames: 0,
        stableSince: null,
        validFrames: 0,
    };
}

export function resetCaptureStabilityState(state: CaptureStabilityState) {
    state.eligibleSince = null;
    state.firstNonBlankAt = null;
    state.signature = null;
    state.stableFrames = 0;
    state.stableSince = null;
    state.validFrames = 0;
}

export function observeCaptureStability(
    state: CaptureStabilityState,
    {
        now,
        signature,
    }: {
        now: number;
        signature: string;
    },
) {
    state.eligibleSince ??= now;
    state.firstNonBlankAt ??= now;
    state.validFrames += 1;

    if (state.signature !== signature) {
        state.signature = signature;
        state.stableFrames = 1;
        state.stableSince = now;
    } else {
        state.stableFrames += 1;
        state.stableSince ??= now;
    }

    const warmupReady = now - state.eligibleSince >= minimumWarmupMs;
    const normalStabilityReady =
        state.stableFrames >= minimumStableFrames &&
        state.stableSince !== null &&
        now - state.stableSince >= minimumStableMs;
    const fallbackStabilityReady =
        state.validFrames >= minimumFallbackFrames &&
        now - state.firstNonBlankAt >= fallbackStabilityWaitMs;

    return warmupReady && (normalStabilityReady || fallbackStabilityReady);
}

export function getNextCaptureStabilityFrameDelay(
    state: CaptureStabilityState,
    now: number,
) {
    if (
        state.eligibleSince === null ||
        state.firstNonBlankAt === null ||
        state.stableSince === null
    ) {
        return 0;
    }

    const normalReadyAt = Math.max(
        state.eligibleSince + minimumWarmupMs,
        state.stableSince + minimumStableMs,
    );
    const fallbackReadyAt = Math.max(
        state.eligibleSince + minimumWarmupMs,
        state.firstNonBlankAt + fallbackStabilityWaitMs,
    );

    return Math.max(0, Math.min(normalReadyAt, fallbackReadyAt) - now);
}

export function createCaptureRootAdvanceScheduler({
    advance,
    cancelFrame,
    flushPostRender,
    isActive,
    requestFrame,
}: {
    advance: RootState['advance'];
    cancelFrame: (handle: number) => void;
    flushPostRender: (timestampMs: number) => boolean;
    isActive: () => boolean;
    requestFrame: (callback: FrameRequestCallback) => number;
}) {
    let firstTimestampMs: number | null = null;
    let generation = 0;
    let pendingFrame: { generation: number; handle: number } | null = null;

    const cancel = () => {
        generation += 1;
        if (pendingFrame !== null) {
            cancelFrame(pendingFrame.handle);
            pendingFrame = null;
        }
    };
    const request = () => {
        if (!isActive() || pendingFrame !== null) {
            return false;
        }

        const requestGeneration = generation + 1;
        generation = requestGeneration;
        const handle = requestFrame((timestampMs) => {
            if (pendingFrame?.generation !== requestGeneration) {
                return;
            }
            pendingFrame = null;
            if (!isActive()) {
                return;
            }

            firstTimestampMs ??= timestampMs;
            // R3F 9.6.1 writes manual advance timestamps directly to the
            // Three.js clock, whose elapsed time and frame deltas use seconds.
            const elapsedSeconds =
                Math.max(0, timestampMs - firstTimestampMs) / 1_000;
            advance(elapsedSeconds, false);
            if (!flushPostRender(timestampMs)) {
                throw new Error(
                    'Garden preview manual frame completed without root-local post-render work.',
                );
            }
        });
        pendingFrame = { generation: requestGeneration, handle };
        return true;
    };

    return { cancel, request };
}

function validateSourceCanvas(
    sourceCanvas: HTMLCanvasElement | OffscreenCanvas,
    output: ResolvedCaptureOutput,
) {
    if (
        sourceCanvas.width !== output.width ||
        sourceCanvas.height !== output.height
    ) {
        throw new Error(
            `Garden capture canvas has invalid dimensions ${sourceCanvas.width.toString()}x${sourceCanvas.height.toString()}; expected ${output.width.toString()}x${output.height.toString()}.`,
        );
    }
}

function validateEncodedBlob(blob: Blob, output: ResolvedCaptureOutput) {
    if (blob.type !== output.contentType) {
        throw new Error(
            `Garden capture encoder returned unsupported content type ${blob.type || 'unknown'} for ${gardenPreviewRendererVersion}.`,
        );
    }
    if (
        blob.size < 1 ||
        (output.maxSizeBytes !== undefined && blob.size > output.maxSizeBytes)
    ) {
        const maximumLabel = output.maxSizeBytes?.toString() ?? 'unlimited';
        throw new Error(
            `Garden capture size is outside the 1-${maximumLabel} byte range.`,
        );
    }
    return blob;
}

function withTimeout<T>(
    operation: (signal: AbortSignal) => Promise<T>,
    timeoutMs: number,
    timeoutMessage: string,
    lifetime?: AbortSignal,
) {
    return new Promise<T>((resolve, reject) => {
        const abortController = new AbortController();
        const cancel = () => {
            cleanup();
            abortController.abort();
            reject(lifetime?.reason);
        };
        const cleanup = () => {
            window.clearTimeout(timeout);
            lifetime?.removeEventListener('abort', cancel);
        };
        const timeout = window.setTimeout(() => {
            cleanup();
            abortController.abort();
            reject(new Error(timeoutMessage));
        }, timeoutMs);
        if (lifetime?.aborted) {
            cancel();
            return;
        }
        lifetime?.addEventListener('abort', cancel, { once: true });

        let promise: Promise<T>;
        try {
            promise = operation(abortController.signal);
        } catch (error) {
            cleanup();
            reject(toError(error));
            return;
        }

        void promise.then(
            (value) => {
                cleanup();
                resolve(value);
            },
            (error: unknown) => {
                cleanup();
                reject(toError(error));
            },
        );
    });
}

export type CaptureFencePollOutcome = 'failed' | 'ready' | 'waiting';

export function resolveCaptureContextUnpremultiplyAlpha(
    attributes: Readonly<{
        premultipliedAlpha?: boolean;
        preserveDrawingBuffer?: boolean;
    }> | null,
) {
    if (attributes?.preserveDrawingBuffer !== true) {
        throw new Error(
            'Garden preview capture requires a preserved WebGL drawing buffer.',
        );
    }
    return attributes.premultipliedAlpha === true;
}

export function resolveCaptureFencePollOutcome({
    alreadySignaled,
    conditionSatisfied,
    status,
    timeoutExpired,
    waitFailed,
}: {
    alreadySignaled: number;
    conditionSatisfied: number;
    status: number;
    timeoutExpired: number;
    waitFailed: number;
}): CaptureFencePollOutcome {
    if (status === waitFailed) {
        return 'failed';
    }
    if (status === timeoutExpired) {
        return 'waiting';
    }
    if (status === alreadySignaled || status === conditionSatisfied) {
        return 'ready';
    }
    return 'failed';
}

export function pollCaptureFence({
    alreadySignaled,
    conditionSatisfied,
    syncFlushCommandsBit,
    timeoutExpired,
    wait,
    waitFailed,
}: {
    alreadySignaled: number;
    conditionSatisfied: number;
    syncFlushCommandsBit: number;
    timeoutExpired: number;
    wait: (flags: number, timeout: number) => number;
    waitFailed: number;
}) {
    return resolveCaptureFencePollOutcome({
        alreadySignaled,
        conditionSatisfied,
        status: wait(syncFlushCommandsBit, 0),
        timeoutExpired,
        waitFailed,
    });
}

function waitForCaptureFence(
    context: WebGL2RenderingContext,
    sync: WebGLSync,
    signal: AbortSignal,
) {
    return new Promise<void>((resolve, reject) => {
        const poll = () => {
            try {
                if (signal.aborted) {
                    reject(
                        new Error('Garden preview pixel read was cancelled.'),
                    );
                    return;
                }
                if (context.isContextLost()) {
                    reject(
                        new Error(
                            'Garden preview WebGL context was lost during capture.',
                        ),
                    );
                    return;
                }

                const outcome = pollCaptureFence({
                    alreadySignaled: context.ALREADY_SIGNALED,
                    conditionSatisfied: context.CONDITION_SATISFIED,
                    syncFlushCommandsBit: context.SYNC_FLUSH_COMMANDS_BIT,
                    timeoutExpired: context.TIMEOUT_EXPIRED,
                    wait: (flags, timeout) =>
                        context.clientWaitSync(sync, flags, timeout),
                    waitFailed: context.WAIT_FAILED,
                });
                if (outcome === 'failed') {
                    reject(new Error('Garden preview pixel read failed.'));
                    return;
                }
                if (outcome === 'ready') {
                    resolve();
                    return;
                }
                window.setTimeout(poll, pixelReadPollIntervalMs);
            } catch (error) {
                reject(toError(error));
            }
        };

        window.setTimeout(poll, pixelReadPollIntervalMs);
    });
}

function isWebGl2CaptureContext(
    context: WebGLRenderingContext | WebGL2RenderingContext,
): context is WebGL2RenderingContext {
    return (
        typeof WebGL2RenderingContext !== 'undefined' &&
        context instanceof WebGL2RenderingContext
    );
}

async function readCapturePixels(
    context: WebGL2RenderingContext,
    width: number,
    height: number,
    signal: AbortSignal,
) {
    const pixels = new Uint8Array(width * height * 4);
    const pixelBuffer = context.createBuffer();
    if (!pixelBuffer) {
        throw new Error('Garden preview pixel buffer is unavailable.');
    }

    const previousPixelBuffer: WebGLBuffer | null = context.getParameter(
        context.PIXEL_PACK_BUFFER_BINDING,
    );
    const previousReadFramebuffer: WebGLFramebuffer | null =
        context.getParameter(context.READ_FRAMEBUFFER_BINDING);
    const previousReadBuffer: number = context.getParameter(
        context.READ_BUFFER,
    );
    let initialStateRestored = false;
    let sync: WebGLSync | null = null;
    const restoreInitialState = () => {
        if (!context.isContextLost()) {
            context.bindBuffer(context.PIXEL_PACK_BUFFER, previousPixelBuffer);
            context.bindFramebuffer(
                context.READ_FRAMEBUFFER,
                previousReadFramebuffer,
            );
            context.readBuffer(previousReadBuffer);
        }
        initialStateRestored = true;
    };
    try {
        if (signal.aborted) {
            throw new Error('Garden preview pixel read was cancelled.');
        }
        context.bindFramebuffer(context.READ_FRAMEBUFFER, null);
        context.readBuffer(context.BACK);
        context.bindBuffer(context.PIXEL_PACK_BUFFER, pixelBuffer);
        context.bufferData(
            context.PIXEL_PACK_BUFFER,
            pixels.byteLength,
            context.STREAM_READ,
        );
        context.readPixels(
            0,
            0,
            width,
            height,
            context.RGBA,
            context.UNSIGNED_BYTE,
            0,
        );
        sync = context.fenceSync(context.SYNC_GPU_COMMANDS_COMPLETE, 0);
        if (!sync) {
            throw new Error('Garden preview pixel fence is unavailable.');
        }
        context.flush();
        restoreInitialState();

        await waitForCaptureFence(context, sync, signal);
        if (context.isContextLost()) {
            throw new Error(
                'Garden preview WebGL context was lost during capture.',
            );
        }
        const pixelBufferBeforeCopy: WebGLBuffer | null = context.getParameter(
            context.PIXEL_PACK_BUFFER_BINDING,
        );
        try {
            context.bindBuffer(context.PIXEL_PACK_BUFFER, pixelBuffer);
            context.getBufferSubData(context.PIXEL_PACK_BUFFER, 0, pixels);
        } finally {
            if (!context.isContextLost()) {
                context.bindBuffer(
                    context.PIXEL_PACK_BUFFER,
                    pixelBufferBeforeCopy,
                );
            }
        }
        return pixels;
    } finally {
        if (!initialStateRestored) {
            restoreInitialState();
        }
        if (sync) {
            context.deleteSync(sync);
        }
        context.deleteBuffer(pixelBuffer);
    }
}

function canvasElementToBlob(
    canvas: HTMLCanvasElement,
    output: ResolvedCaptureOutput,
) {
    return new Promise<Blob>((resolve, reject) => {
        try {
            canvas.toBlob(
                (blob) => {
                    if (blob) {
                        resolve(blob);
                        return;
                    }
                    reject(
                        new Error('Garden capture encoder returned no image.'),
                    );
                },
                output.contentType,
                output.quality,
            );
        } catch (error) {
            reject(toError(error));
        }
    });
}

async function encodeCaptureOnMainThread(
    frame: PublicGardenCaptureFrame,
    output: ResolvedCaptureOutput,
) {
    const { height, pixels, unpremultiplyAlpha, width } = frame;
    const encodingCanvas = document.createElement('canvas');
    encodingCanvas.width = width;
    encodingCanvas.height = height;
    const encodingContext = encodingCanvas.getContext('2d');
    if (!encodingContext) {
        throw new Error('Garden preview encoder is unavailable.');
    }
    encodingContext.putImageData(
        new ImageData(
            flipCapturePixelRows(pixels, width, height, unpremultiplyAlpha),
            width,
            height,
        ),
        0,
        0,
    );
    const blob = await withTimeout(
        () => canvasElementToBlob(encodingCanvas, output),
        encodeTimeoutMs,
        'Garden capture encoding timed out.',
    );
    return validateEncodedBlob(blob, output);
}

async function encodeCapture(
    readPixels: () => Promise<Uint8Array<ArrayBuffer>>,
    unpremultiplyAlpha: boolean,
    output: ResolvedCaptureOutput,
    processPixels: PublicGardenCaptureProcessor | undefined,
    signal: AbortSignal,
) {
    const { height, width } = output;
    const pixels = await readPixels();
    signal.throwIfAborted();
    const frame = { height, pixels, unpremultiplyAlpha, width };
    const encodeScene = async (returnedPixels?: Uint8Array<ArrayBuffer>) => {
        signal.throwIfAborted();
        return encodeCaptureOnMainThread(
            {
                ...frame,
                pixels:
                    returnedPixels ??
                    (pixels.byteLength === 0 ? await readPixels() : pixels),
            },
            output,
        );
    };
    return processPixels
        ? validateEncodedBlob(
              await processPixels(frame, encodeScene, signal),
              output,
          )
        : encodeScene();
}

async function encodeWebGpuCapture(
    source: HTMLCanvasElement | OffscreenCanvas,
    output: ResolvedCaptureOutput,
    processPixels: PublicGardenCaptureProcessor | undefined,
    signal: AbortSignal,
) {
    validateSourceCanvas(source, output);
    // Capture the submitted frame before the browser presents and recycles the
    // WebGPU swapchain texture. Keep the immutable copy for encoder fallback.
    const snapshot = createImageBitmap(source);
    let bitmap: ImageBitmap;
    try {
        bitmap = await withTimeout(
            () => snapshot,
            snapshotTimeoutMs,
            'Garden preview snapshot timed out.',
            signal,
        );
    } catch (error) {
        void snapshot.then(
            (image) => image.close(),
            () => undefined,
        );
        throw error;
    }
    try {
        const canvas = document.createElement('canvas');
        canvas.width = output.width;
        canvas.height = output.height;
        const context = canvas.getContext('2d', { willReadFrequently: true });
        if (!context)
            throw new Error('Garden preview pixel reader is unavailable.');
        context.drawImage(bitmap, 0, 0);
        return await encodeCapture(
            async () => {
                signal.throwIfAborted();
                const { data } = context.getImageData(
                    0,
                    0,
                    output.width,
                    output.height,
                );
                return reverseCapturePixelRows(
                    data,
                    output.width,
                    output.height,
                );
            },
            false,
            output,
            processPixels,
            signal,
        );
    } finally {
        bitmap.close();
    }
}

async function encodeWebGlCapture(
    renderer: Exclude<SceneRenderer, { isWebGPURenderer: boolean }>,
    output: ResolvedCaptureOutput,
    processPixels: PublicGardenCaptureProcessor | undefined,
    signal: AbortSignal,
) {
    validateSourceCanvas(renderer.domElement, output);
    const context = renderer.getContext();
    if (!isWebGl2CaptureContext(context)) {
        throw new Error(
            'Garden preview capture requires WebGL 2 asynchronous readback.',
        );
    }
    return encodeCapture(
        () =>
            withTimeout(
                (timeoutSignal) =>
                    readCapturePixels(
                        context,
                        output.width,
                        output.height,
                        timeoutSignal,
                    ),
                snapshotTimeoutMs,
                'Garden preview snapshot timed out.',
                signal,
            ),
        resolveCaptureContextUnpremultiplyAlpha(context.getContextAttributes()),
        output,
        processPixels,
        signal,
    );
}

export function PublicGardenCaptureProbe({
    enabled,
    fitSceneObjectName,
    fitScenePadding = 0.56,
    onCapture,
    onError,
    output,
    processPixels,
    queriesIdle,
}: PublicGardenCaptureProbeProps) {
    const attemptedRef = useRef(false);
    const captureAdvanceEnabledRef = useRef(enabled && queriesIdle);
    const firstFrameRef = useRef<number | null>(null);
    const stabilityTimerRef = useRef<number | null>(null);
    const mountedRef = useRef(false);
    const nextStabilityFrameAtRef = useRef<number | null>(null);
    const secondFrameRef = useRef<number | null>(null);
    const processingRef = useRef<AbortController | null>(null);
    const stabilityRef = useRef(createCaptureStabilityState());
    const fitBoundsSignatureRef = useRef<string | null>(null);
    const fitBoxRef = useRef(new Box3());
    const fitPointRef = useRef(new Vector3());
    const onCaptureRef = useRef(onCapture);
    const onErrorRef = useRef(onError);
    const resolvedOutput = resolveCaptureOutput(output);
    const advance = useThree((state) => state.advance);
    const native = useThree((state) => isWebGpuRenderer(state.renderer));
    const flushPostRender = useScenePostRenderFlush();
    captureAdvanceEnabledRef.current = enabled && queriesIdle;
    const captureRootAdvanceScheduler = useMemo(
        () =>
            createCaptureRootAdvanceScheduler({
                advance,
                cancelFrame: (handle) => window.cancelAnimationFrame(handle),
                flushPostRender,
                isActive: () =>
                    mountedRef.current &&
                    captureAdvanceEnabledRef.current &&
                    !attemptedRef.current,
                requestFrame: (callback) =>
                    window.requestAnimationFrame(callback),
            }),
        [advance, flushPostRender],
    );

    useEffect(() => {
        onCaptureRef.current = onCapture;
        onErrorRef.current = onError;
    }, [onCapture, onError]);

    useEffect(() => {
        mountedRef.current = true;
        const timeout = window.setTimeout(() => {
            if (!attemptedRef.current && mountedRef.current) {
                attemptedRef.current = true;
                captureRootAdvanceScheduler.cancel();
                onErrorRef.current(
                    new Error('Garden preview scene did not become ready.'),
                );
            }
        }, maximumCaptureWaitMs);
        return () => {
            mountedRef.current = false;
            processingRef.current?.abort();
            window.clearTimeout(timeout);
            captureRootAdvanceScheduler.cancel();
            if (firstFrameRef.current !== null) {
                window.cancelAnimationFrame(firstFrameRef.current);
            }
            if (secondFrameRef.current !== null) {
                window.cancelAnimationFrame(secondFrameRef.current);
            }
            if (stabilityTimerRef.current !== null) {
                window.clearTimeout(stabilityTimerRef.current);
            }
        };
    }, [captureRootAdvanceScheduler]);

    useEffect(() => {
        if (enabled && queriesIdle) {
            captureRootAdvanceScheduler.request();
            return;
        }

        captureRootAdvanceScheduler.cancel();
        if (stabilityTimerRef.current !== null) {
            window.clearTimeout(stabilityTimerRef.current);
            stabilityTimerRef.current = null;
        }
        nextStabilityFrameAtRef.current = null;
        resetCaptureStabilityState(stabilityRef.current);
    }, [captureRootAdvanceScheduler, enabled, queriesIdle]);

    const renderer = useThree<SceneRenderer>((state) => state.renderer);
    useFrame(
        ({ camera, scene }) => {
            if (attemptedRef.current) {
                return;
            }

            const assetsLoading = useProgress.getState().active;
            const now = performance.now();
            const resetStability = () => {
                if (stabilityTimerRef.current !== null) {
                    window.clearTimeout(stabilityTimerRef.current);
                    stabilityTimerRef.current = null;
                }
                nextStabilityFrameAtRef.current = null;
                resetCaptureStabilityState(stabilityRef.current);
            };
            const keepHardGateFrameTrainAlive = () => {
                resetStability();
                captureRootAdvanceScheduler.request();
            };
            if (!enabled || !queriesIdle) {
                resetStability();
                return;
            }

            // Capture roots never join R3F's global demand loop. Queue only this
            // root's manual frames while hard gates settle, then wait until the
            // next readiness deadline so readback has less queued GPU work.
            if (assetsLoading) {
                keepHardGateFrameTrainAlive();
                return;
            }

            if (fitSceneObjectName && camera instanceof OrthographicCamera) {
                const target = scene.getObjectByName(fitSceneObjectName);
                if (!target) {
                    keepHardGateFrameTrainAlive();
                    return;
                }

                const box = fitBoxRef.current.setFromObject(target, true);
                if (box.isEmpty()) {
                    keepHardGateFrameTrainAlive();
                    return;
                }

                camera.updateMatrixWorld(true);
                const viewBounds = {
                    bottom: Number.POSITIVE_INFINITY,
                    left: Number.POSITIVE_INFINITY,
                    right: Number.NEGATIVE_INFINITY,
                    top: Number.NEGATIVE_INFINITY,
                };
                const point = fitPointRef.current;
                for (const x of [box.min.x, box.max.x]) {
                    for (const y of [box.min.y, box.max.y]) {
                        for (const z of [box.min.z, box.max.z]) {
                            point
                                .set(x, y, z)
                                .applyMatrix4(camera.matrixWorldInverse);
                            viewBounds.left = Math.min(
                                viewBounds.left,
                                point.x,
                            );
                            viewBounds.right = Math.max(
                                viewBounds.right,
                                point.x,
                            );
                            viewBounds.bottom = Math.min(
                                viewBounds.bottom,
                                point.y,
                            );
                            viewBounds.top = Math.max(viewBounds.top, point.y);
                        }
                    }
                }

                const fitSignature = viewBoundsSignature(viewBounds);
                if (fitBoundsSignatureRef.current !== fitSignature) {
                    fitBoundsSignatureRef.current = fitSignature;
                    const zoom = resolveCaptureCameraZoom({
                        bounds: viewBounds,
                        cameraHeight: camera.top - camera.bottom,
                        cameraWidth: camera.right - camera.left,
                        padding: fitScenePadding,
                    });
                    if (zoom !== null) {
                        camera.zoom = Math.max(24, Math.min(500, zoom));
                        camera.updateProjectionMatrix();
                    }
                    keepHardGateFrameTrainAlive();
                    return;
                }
            }

            if (
                readSceneDrawCalls(renderer) < 1 ||
                renderer.info.render.triangles < 1 ||
                renderer.info.memory.geometries < 1
            ) {
                keepHardGateFrameTrainAlive();
                return;
            }
            const signature = frameSignature({
                calls: readSceneDrawCalls(renderer),
                geometries: renderer.info.memory.geometries,
                points: renderer.info.render.points,
                textures: renderer.info.memory.textures,
                triangles: renderer.info.render.triangles,
            });
            const signatureChanged =
                stabilityRef.current.signature !== null &&
                stabilityRef.current.signature !== signature;
            if (
                nextStabilityFrameAtRef.current !== null &&
                now < nextStabilityFrameAtRef.current &&
                !signatureChanged
            ) {
                return;
            }
            nextStabilityFrameAtRef.current = null;
            if (
                !observeCaptureStability(stabilityRef.current, {
                    now,
                    signature,
                })
            ) {
                if (stabilityTimerRef.current !== null) {
                    window.clearTimeout(stabilityTimerRef.current);
                }
                const nextFrameDelay = getNextCaptureStabilityFrameDelay(
                    stabilityRef.current,
                    now,
                );
                stabilityTimerRef.current = window.setTimeout(() => {
                    stabilityTimerRef.current = null;
                    if (mountedRef.current && !attemptedRef.current) {
                        captureRootAdvanceScheduler.request();
                    }
                }, nextFrameDelay);
                nextStabilityFrameAtRef.current = now + nextFrameDelay;
                return;
            }

            if (stabilityTimerRef.current !== null) {
                window.clearTimeout(stabilityTimerRef.current);
                stabilityTimerRef.current = null;
            }
            attemptedRef.current = true;
            captureRootAdvanceScheduler.cancel();
            const startCapture = () => {
                if (!mountedRef.current) return;
                const processing = new AbortController();
                processingRef.current = processing;
                const capture = isWebGpuRenderer(renderer)
                    ? encodeWebGpuCapture(
                          renderer.domElement,
                          resolvedOutput,
                          processPixels,
                          processing.signal,
                      )
                    : encodeWebGlCapture(
                          renderer,
                          resolvedOutput,
                          processPixels,
                          processing.signal,
                      );
                void capture
                    .then((blob) => {
                        if (mountedRef.current) onCaptureRef.current(blob);
                    })
                    .catch((error) => {
                        if (mountedRef.current)
                            onErrorRef.current(toError(error));
                    });
            };
            if (native) {
                startCapture();
            } else {
                firstFrameRef.current = window.requestAnimationFrame(() => {
                    firstFrameRef.current = null;
                    if (!mountedRef.current) return;
                    secondFrameRef.current = window.requestAnimationFrame(
                        () => {
                            secondFrameRef.current = null;
                            startCapture();
                        },
                    );
                });
            }
        },
        native ? { phase: 'finish' } : undefined,
    );

    return null;
}
