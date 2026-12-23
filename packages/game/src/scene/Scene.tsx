'use client';

import { ErrorBoundary, Canvas as WebGpuCanvas } from '@react-three/fiber';
import {
    type Dpr,
    type Vector3 as FiberVector3,
    type Frameloop,
    useStore,
    useThree,
    Canvas as WebGlCanvas,
} from '@react-three/fiber/legacy';
import {
    type HTMLAttributes,
    type PropsWithChildren,
    useCallback,
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
} from 'react';
import {
    Material,
    type Object3D,
    PCFShadowMap,
    type WebGLRendererParameters,
} from 'three';
import { ActorGroundingShadowProvider } from '../entities/animals/ActorGroundingShadows';
import { FaunaRuntimeProvider } from '../entities/animals/FaunaRuntimeProvider';
import { BlockFaceNeighborsProvider } from '../entities/GreedyBlockMesh';
import { createGrassPatchFieldPainter } from '../entities/helpers/grassPatchFields';
import {
    HoverOutlineEffect,
    HoverOutlineProvider,
} from '../entities/helpers/HoverOutline';
import { SnowFootprintProvider } from '../snow/SnowFootprints';
import { GroundSnowMinCoverageContext } from '../snow/useGroundSnowSurface';
import { useOptionalGameState } from '../useGameState';
import { WarmPropSourcesProvider } from '../warmProps/WarmPropSources';
import { AdaptiveHighQualityController } from './AdaptiveHighQualityController';
import { AutumnPartsProvider } from './AutumnParts';
import { AutumnPropWindProvider } from './AutumnPropWindProvider';
import { AutumnSourcesProvider } from './AutumnSources';
import {
    type AdaptiveHighQualityLevelProfile,
    adaptiveHighQualityLevels,
} from './adaptiveHighQuality';
import { BreathSourcesProvider } from './cold/BreathSources';
import { deferContextLoss } from './deferContextLoss';
import { GardenLightProvider } from './GardenLightProvider';
import { gameToneMapping } from './gameArtStyle';
import {
    createRuntimeFrameLoopProfileTelemetry,
    readGameProfileMetadata,
    updateGameProfileMetadata,
} from './gameProfileMetadata';
import {
    type GameQualityProfile,
    resolveGameQualityProfile,
} from './gameQuality';
import { GardenPacketMaterialRoot } from './gardenPacketMaterialLifetime';
import { ModelLodProvider } from './modelLod/ModelLodProvider';
import { subscribeToRendererContextLoss } from './RendererContextLossReporter';
import { RendererProgramRetention } from './rendererPrograms';
import { createRendererStatsPublisher } from './rendererStats';
import { useSceneFrame } from './SceneFrameProvider';
import {
    SceneTimeProvider,
    sceneFrameRates,
    useSceneRenderRequest,
    useSceneTimeInvalidation,
} from './SceneTime';
import { StaticOpaqueSceneCacheProvider } from './StaticOpaqueSceneCache';
import { SteamSourcesProvider } from './SteamSources';
import { getSceneRootRuntime } from './sceneRootRuntime';
import { installSkyRimShaderChunk } from './skyRimShaderChunk';
import { WeatherSurfaceUniformProvider } from './WeatherSurfaceUniformProvider';
import { NativeWebGpuSceneAudit } from './webgpu/NativeWebGpuSceneAudit';
import { loadNativeGarden } from './webgpu/nativeGarden';

// Shared shader chunks must change before any garden material compiles.
installSkyRimShaderChunk();

export type SceneProps = HTMLAttributes<HTMLDivElement> &
    PropsWithChildren<{
        adaptiveAmbientEnabled?: boolean;
        adaptiveHighEnabled?: boolean;
        adaptiveHighInteractionActive?: boolean;
        adaptiveHighProfile?: AdaptiveHighQualityLevelProfile;
        adaptiveHighProfileControlEnabled?: boolean;
        baseFramesPerSecond?: number;
        continuousRenderLeasesEnabled?: boolean;
        animateSprings?: boolean;
        debugStats?: boolean;
        fixedTimeSeconds?: number;
        frameloop?: Frameloop;
        /**
         * Keeps a slow GPU from blocking the page's main thread: each frame
         * waits until the GPU has finished the previous one (see
         * `GpuFramePacer`), and the WebGL context is lost only once the GPU
         * has finished the scene's work (see `deferContextLoss`).
         */
        gpuFramePacing?: boolean;
        onAdaptiveHighProfileChange?: (
            profile: AdaptiveHighQualityLevelProfile,
        ) => void;
        nativeWebGpu?: boolean;
        onContextLost?: () => void;
        pixelRatio?: number;
        position: FiberVector3;
        profileStats?: boolean;
        quality?: GameQualityProfile;
        rendererOptions?: WebGLRendererParameters;
        staticOpaqueCacheEnabled?: boolean;
        suspendWhenOffscreen?: boolean;
        zoom: number;
    }>;

const rendererStatsUpdateMs = 500;
const wireframeOverrideRefreshMs = 250;

type WireframeMaterial = Material & { wireframe: boolean };
type WireframeMaterialState = {
    material: WireframeMaterial;
    wireframe: boolean;
};

function isMaterial(value: unknown): value is Material {
    return value instanceof Material;
}

function isWireframeMaterial(
    material: Material,
): material is WireframeMaterial {
    return 'wireframe' in material && typeof material.wireframe === 'boolean';
}

function getObjectMaterials(object: Object3D) {
    if (!('material' in object)) {
        return [];
    }

    const { material } = object;
    if (Array.isArray(material)) {
        return material.filter(isMaterial);
    }

    return isMaterial(material) ? [material] : [];
}

function applyWireframeOverride(
    scene: Object3D,
    previousStates: Map<string, WireframeMaterialState>,
) {
    scene.traverse((object) => {
        for (const material of getObjectMaterials(object)) {
            if (!isWireframeMaterial(material)) {
                continue;
            }

            if (!previousStates.has(material.uuid)) {
                previousStates.set(material.uuid, {
                    material,
                    wireframe: material.wireframe,
                });
            }

            if (!material.wireframe) {
                material.wireframe = true;
                material.needsUpdate = true;
            }
        }
    });
}

function restoreWireframeOverride(
    previousStates: Map<string, WireframeMaterialState>,
) {
    for (const { material, wireframe } of previousStates.values()) {
        if (material.wireframe !== wireframe) {
            material.wireframe = wireframe;
            material.needsUpdate = true;
        }
    }

    previousStates.clear();
}

function RendererStatsReporter() {
    const runtime = getSceneRootRuntime(useStore());
    const requestRender = useSceneRenderRequest();
    const lastUpdateRef = useRef(0);
    const receiptRequestedRef = useRef(false);
    const frameProbeActiveRef = useRef(false);
    const publisherRef = useRef<ReturnType<
        typeof createRendererStatsPublisher
    > | null>(null);

    useEffect(() => {
        const publisher = createRendererStatsPublisher({
            publish: (metadata) => {
                updateGameProfileMetadata(metadata);
                // Observe natural frames only; the probe never requests rendering.
                if (frameProbeActiveRef.current)
                    window.dispatchEvent(
                        new CustomEvent('gredice:game-profile-frame-receipt', {
                            detail: readGameProfileMetadata(),
                        }),
                    );
            },
            readFrameEpoch: runtime.frameEpoch.read,
            readCurrentReceipt: () =>
                readGameProfileMetadata()?.rendererStatsReceiptCount,
            readSceneAnimations: runtime.readAnimationActivity,
            readSceneGeometryActivity: () => ({
                pending: runtime.geometryUpdates.pendingCount,
                revision: runtime.geometryUpdates.revision,
            }),
        });
        publisherRef.current = publisher;
        const setFrameProbe = (event: Event) => {
            if (
                event instanceof CustomEvent &&
                typeof event.detail === 'boolean'
            )
                frameProbeActiveRef.current = event.detail;
        };
        window.addEventListener(
            'gredice:game-profile-frame-probe',
            setFrameProbe,
        );
        const requestReceipt = () => {
            receiptRequestedRef.current = true;
            requestRender('profile-render-receipt', 1);
        };
        window.addEventListener(
            'gredice:game-profile-render-receipt-request',
            requestReceipt,
        );
        return () => {
            window.removeEventListener(
                'gredice:game-profile-frame-probe',
                setFrameProbe,
            );
            window.removeEventListener(
                'gredice:game-profile-render-receipt-request',
                requestReceipt,
            );
            publisher.dispose();
            if (publisherRef.current === publisher) {
                publisherRef.current = null;
            }
        };
    }, [requestRender, runtime]);

    useSceneFrame(({ renderer }) => {
        const now = performance.now();
        if (
            !receiptRequestedRef.current &&
            !frameProbeActiveRef.current &&
            now - lastUpdateRef.current < rendererStatsUpdateMs
        ) {
            return;
        }

        receiptRequestedRef.current = false;
        lastUpdateRef.current = now;
        publisherRef.current?.schedule(renderer);
    });

    return null;
}

function SceneWireframeMode({ enabled }: { enabled: boolean }) {
    const scene = useThree((state) => state.scene);
    const previousStatesRef = useRef(new Map<string, WireframeMaterialState>());
    const lastApplyRef = useRef(0);
    const requestRender = useSceneRenderRequest();
    useSceneTimeInvalidation(
        'wireframe-debug',
        enabled,
        1_000 / wireframeOverrideRefreshMs,
    );

    const applyOverride = useCallback(() => {
        applyWireframeOverride(scene, previousStatesRef.current);
    }, [scene]);

    useEffect(() => {
        const previousStates = previousStatesRef.current;

        if (!enabled) {
            const hadOverrides = previousStates.size > 0;
            restoreWireframeOverride(previousStates);
            if (hadOverrides) {
                requestRender('wireframe-debug-disabled');
            }
            return;
        }

        applyOverride();
        requestRender('wireframe-debug-enabled');
        return () => {
            restoreWireframeOverride(previousStates);
            requestRender('wireframe-debug-disabled');
        };
    }, [applyOverride, enabled, requestRender]);

    useSceneFrame(() => {
        if (enabled) {
            const now = performance.now();
            if (now - lastApplyRef.current < wireframeOverrideRefreshMs) {
                return;
            }

            lastApplyRef.current = now;
            applyOverride();
        }
    });

    return null;
}

/** Draws the lawn's pattern once, instead of for every pixel of each frame. */
function GrassPatchFields() {
    const gl = useThree((state) => state.gl);
    const painterRef = useRef<ReturnType<
        typeof createGrassPatchFieldPainter
    > | null>(null);

    useLayoutEffect(() => {
        const painter = createGrassPatchFieldPainter(gl);
        painterRef.current = painter;
        const canvas = gl.domElement;
        // The texture dies with its context. Later frames draw it again.
        canvas.addEventListener('webglcontextlost', painter.reset);
        return () => {
            canvas.removeEventListener('webglcontextlost', painter.reset);
            painterRef.current = null;
            painter.reset();
        };
    }, [gl]);

    useSceneFrame(() => painterRef.current?.update());

    return null;
}

function DeferredContextLoss() {
    const gl = useThree((state) => state.gl);

    // R3F's teardown calls forceContextLoss after this component unmounts,
    // so the renderer keeps the deferred version for its whole lifetime.
    useLayoutEffect(() => {
        deferContextLoss(gl);
    }, [gl]);

    return null;
}

function SceneDebugName() {
    const scene = useThree((state) => state.scene);

    useEffect(() => {
        scene.name = 'GrediceGameScene';
    }, [scene]);

    return null;
}

export function Scene({
    adaptiveAmbientEnabled,
    adaptiveHighEnabled = false,
    adaptiveHighInteractionActive = false,
    adaptiveHighProfile = adaptiveHighQualityLevels.L0,
    adaptiveHighProfileControlEnabled = false,
    baseFramesPerSecond,
    animateSprings,
    children,
    continuousRenderLeasesEnabled,
    debugStats,
    fixedTimeSeconds,
    frameloop = 'demand',
    gpuFramePacing,
    onAdaptiveHighProfileChange,
    nativeWebGpu: requestWebGpu = false,
    onContextLost,
    pixelRatio,
    position,
    profileStats = false,
    quality,
    rendererOptions,
    staticOpaqueCacheEnabled = false,
    suspendWhenOffscreen,
    zoom,
    ...rest
}: SceneProps) {
    const [webGpuStatus, setWebGpuStatus] = useState<
        'pending' | 'ready' | 'failed'
    >('pending');
    const nativeWebGpu =
        requestWebGpu &&
        webGpuStatus !== 'failed' &&
        Boolean(globalThis.navigator?.gpu);
    const contextLossCallbackRef = useRef(onContextLost);
    const contextLossCleanupRef = useRef<(() => void) | null>(null);
    const handleCanvasRef = useCallback((canvas: HTMLCanvasElement | null) => {
        contextLossCleanupRef.current?.();
        contextLossCleanupRef.current = null;
        if (!canvas || !contextLossCallbackRef.current) {
            return;
        }
        contextLossCleanupRef.current = subscribeToRendererContextLoss({
            eventTarget: canvas,
            onContextLost: () => contextLossCallbackRef.current?.(),
        });
    }, []);

    useEffect(
        () => () => {
            contextLossCleanupRef.current?.();
            contextLossCleanupRef.current = null;
        },
        [],
    );

    useEffect(() => {
        contextLossCallbackRef.current = onContextLost;
    }, [onContextLost]);

    const qualityProfile = quality ?? resolveGameQualityProfile();
    const glProps = useMemo(
        () => ({
            ...rendererOptions,
            toneMapping: gameToneMapping,
            shadows: qualityProfile.shadows
                ? { type: PCFShadowMap, enabled: true }
                : false,
        }),
        [qualityProfile.shadows, rendererOptions],
    );
    const adaptiveHighActive =
        adaptiveHighEnabled && qualityProfile.tier === 'high';
    const effectiveDprCap = adaptiveHighActive
        ? adaptiveHighProfile.dpr
        : qualityProfile.dpr;
    const modelDetailScale =
        qualityProfile.modelDetailScale *
        (adaptiveHighActive ? adaptiveHighProfile.factor : 1);
    const ambientFramesPerSecond =
        baseFramesPerSecond ??
        (adaptiveHighActive
            ? adaptiveHighProfile.ambientFramesPerSecond
            : sceneFrameRates.ambient);
    const runtimeFrameLoop = useMemo(
        () =>
            profileStats || debugStats
                ? createRuntimeFrameLoopProfileTelemetry()
                : undefined,
        [profileStats, debugStats],
    );
    const wireframeDebugVisible = useOptionalGameState(
        (state) => state.wireframeDebugVisible,
        false,
    );
    const modelLodDebugVisible = useOptionalGameState(
        (state) => Boolean(debugStats && state.modelLodDebugVisible),
        false,
    );
    const staticOpaqueCacheQualityKey = [
        qualityProfile.cloudShadowMode,
        qualityProfile.dpr,
        modelDetailScale,
        qualityProfile.shadowMapSize,
        qualityProfile.shadows ? 1 : 0,
        qualityProfile.tier,
    ].join('|');

    useEffect(() => {
        updateGameProfileMetadata({
            dprCap: effectiveDprCap,
            groundDecorationDensity: qualityProfile.groundDecorationDensity,
            qualityTier: qualityProfile.tier,
            modelDetailScale,
            shadowMapSize: qualityProfile.shadowMapSize,
            shadowsEnabled: qualityProfile.shadows,
            snowOverlayMinCoverage: qualityProfile.snowOverlayMinCoverage,
        });
    }, [effectiveDprCap, modelDetailScale, qualityProfile]);

    useEffect(() => {
        if (!runtimeFrameLoop) {
            return;
        }

        updateGameProfileMetadata({ runtimeFrameLoop });
        return () => {
            if (
                readGameProfileMetadata()?.runtimeFrameLoop === runtimeFrameLoop
            ) {
                updateGameProfileMetadata({ runtimeFrameLoop: undefined });
            }
        };
    }, [runtimeFrameLoop]);

    const canvasProps = {
        orthographic: true,
        dpr: (pixelRatio ?? [1, effectiveDprCap]) satisfies Dpr,
        camera: { position, zoom, far: 10000, near: 0.01 },
        ...rest,
        ref: handleCanvasRef,
    };
    const content = (
        <SceneTimeProvider
            adaptiveAmbientEnabled={adaptiveAmbientEnabled}
            animateSprings={animateSprings}
            ambientFramesPerSecond={ambientFramesPerSecond}
            // An explicit override retains the compatibility heartbeat for
            // isolated consumers. Normal scenes are semantic-owner only.
            baseFramesPerSecond={baseFramesPerSecond ?? 0}
            continuousRenderLeasesEnabled={continuousRenderLeasesEnabled}
            fixedTimeSeconds={fixedTimeSeconds}
            gpuFramePacing={gpuFramePacing && !nativeWebGpu}
            manualFrameloop={frameloop === 'never'}
            runtimeFrameLoop={runtimeFrameLoop}
            suspendWhenOffscreen={suspendWhenOffscreen}
        >
            <RendererProgramRetention />
            <GardenPacketMaterialRoot />
            {nativeWebGpu ? null : <GrassPatchFields />}
            <GardenLightProvider qualityTier={qualityProfile.tier}>
                <AdaptiveHighQualityController
                    effectiveDprCeiling={qualityProfile.dpr}
                    enabled={adaptiveHighActive}
                    interactionActive={adaptiveHighInteractionActive}
                    onProfileChange={
                        onAdaptiveHighProfileChange ?? (() => undefined)
                    }
                    profileControlEnabled={
                        adaptiveHighActive && adaptiveHighProfileControlEnabled
                    }
                />
                <WeatherSurfaceUniformProvider>
                    {/* Capability, device memory, and measured benefit gate
                            the cache at runtime for every quality tier. */}
                    <StaticOpaqueSceneCacheProvider
                        enabled={
                            !nativeWebGpu &&
                            staticOpaqueCacheEnabled &&
                            !modelLodDebugVisible
                        }
                        interactionActive={adaptiveHighInteractionActive}
                        qualityKey={staticOpaqueCacheQualityKey}
                        wireframe={Boolean(debugStats && wireframeDebugVisible)}
                    >
                        {/* Contact blobs ground animals on every tier,
                                including the one without shadow maps. */}
                        <ActorGroundingShadowProvider enabled>
                            <FaunaRuntimeProvider>
                                <HoverOutlineProvider>
                                    <SceneDebugName />
                                    {gpuFramePacing && !nativeWebGpu ? (
                                        <DeferredContextLoss />
                                    ) : null}
                                    {(debugStats || profileStats) && (
                                        <RendererStatsReporter />
                                    )}
                                    <SceneWireframeMode
                                        enabled={Boolean(
                                            debugStats && wireframeDebugVisible,
                                        )}
                                    />
                                    <AutumnSourcesProvider>
                                        <AutumnPartsProvider>
                                            <AutumnPropWindProvider
                                                tier={qualityProfile.tier}
                                            >
                                                <BreathSourcesProvider>
                                                    <SteamSourcesProvider>
                                                        <WarmPropSourcesProvider>
                                                            <ModelLodProvider
                                                                debugVisible={
                                                                    modelLodDebugVisible
                                                                }
                                                                configuredDetailScale={
                                                                    qualityProfile.modelDetailScale
                                                                }
                                                                detailScale={
                                                                    modelDetailScale
                                                                }
                                                            >
                                                                <SnowFootprintProvider>
                                                                    <GroundSnowMinCoverageContext
                                                                        value={
                                                                            qualityProfile.snowOverlayMinCoverage
                                                                        }
                                                                    >
                                                                        <BlockFaceNeighborsProvider>
                                                                            {
                                                                                children
                                                                            }
                                                                        </BlockFaceNeighborsProvider>
                                                                    </GroundSnowMinCoverageContext>
                                                                </SnowFootprintProvider>
                                                            </ModelLodProvider>
                                                        </WarmPropSourcesProvider>
                                                    </SteamSourcesProvider>
                                                </BreathSourcesProvider>
                                            </AutumnPropWindProvider>
                                        </AutumnPartsProvider>
                                    </AutumnSourcesProvider>
                                    <HoverOutlineEffect />
                                    {nativeWebGpu && <NativeWebGpuSceneAudit />}
                                </HoverOutlineProvider>
                            </FaunaRuntimeProvider>
                        </ActorGroundingShadowProvider>
                    </StaticOpaqueSceneCacheProvider>
                </WeatherSurfaceUniformProvider>
            </GardenLightProvider>
        </SceneTimeProvider>
    );
    if (nativeWebGpu) {
        return (
            <ErrorBoundary set={() => setWebGpuStatus('failed')}>
                <WebGpuCanvas
                    {...canvasProps}
                    frameloop="never"
                    onCreated={({ renderer, scene }) => {
                        // Three can initialize a WebGL backend inside its WebGPU
                        // renderer. It cannot compile our WGSL, so mount the
                        // legacy canvas before any native materials are created.
                        if (
                            !('isWebGPUBackend' in renderer.backend) ||
                            !renderer.backend.isWebGPUBackend
                        ) {
                            setWebGpuStatus('failed');
                            return;
                        }
                        const onDeviceLost = renderer.onDeviceLost;
                        renderer.onDeviceLost = (info) => {
                            onDeviceLost.call(renderer, info);
                            setWebGpuStatus('failed');
                        };
                        loadNativeGarden()
                            .then((native) => {
                                native.configureNativeGardenToneMapping(
                                    renderer,
                                );
                                native.configureNativeGardenLighting(
                                    renderer,
                                    scene,
                                );
                                // The device may be gone by now.
                                setWebGpuStatus((status) =>
                                    status === 'failed' ? status : 'ready',
                                );
                            })
                            .catch(() => setWebGpuStatus('failed'));
                    }}
                    renderer={{
                        alpha: rendererOptions?.alpha,
                        antialias: rendererOptions?.antialias,
                        shadows: qualityProfile.shadows,
                    }}
                >
                    {webGpuStatus === 'ready' && content}
                </WebGpuCanvas>
            </ErrorBoundary>
        );
    }
    return (
        <WebGlCanvas
            {...canvasProps}
            frameloop="never"
            gl={glProps}
            onCreated={({ renderer }) => {
                renderer.domElement.dataset.gardenNativeRenderer = requestWebGpu
                    ? 'webgl-fallback'
                    : 'webgl2';
            }}
        >
            {content}
        </WebGlCanvas>
    );
}
