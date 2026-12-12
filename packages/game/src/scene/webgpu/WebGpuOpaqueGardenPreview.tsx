import { useFrame, useStore, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import {
    type Camera,
    Color,
    Light,
    LinearSRGBColorSpace,
    NoToneMapping,
    SRGBColorSpace,
    Vector2,
    type WebGLRenderer,
    WebGPUCoordinateSystem,
} from 'three';
import type { WebGPURenderer } from 'three/webgpu';
import { gameToneMapping } from '../gameArtStyle';
import {
    useSceneRenderRequest,
    useSceneSubmittedFrameFlush,
} from '../SceneTime';
import { getSceneRootRuntime } from '../sceneRootRuntime';
import { createOpaquePreviewScene } from './opaquePreviewScene';
import type { createStaticPacketPreviewConfig } from './staticPacketPreviewContext';

type OpaquePreviewTarget =
    | { backend: 'webgl'; renderer: WebGLRenderer }
    | {
          backend: 'webgpu';
          renderer: WebGPURenderer;
          canvas: HTMLCanvasElement;
      };

type OpaquePreviewSession = OpaquePreviewTarget & {
    projection?: ReturnType<typeof createOpaquePreviewScene>;
    topology: number;
    geometry: number;
    revision: number;
    sourceCamera?: Camera;
    camera?: Camera;
    activate: () => void;
    waitForProjection: () => void;
    fallback: (reason: string) => void;
};

/** The normal Garden canvas keeps input, scheduling, and WebGL fallback.
 * The preview draws the same Garden projection with either Three renderer. */
export default function WebGpuOpaqueGardenPreview({
    config,
}: {
    config: ReturnType<typeof createStaticPacketPreviewConfig>;
}) {
    const gl = useThree((state) => state.gl);
    const runtime = getSceneRootRuntime(useStore());
    const requestRender = useSceneRenderRequest();
    const flushSubmittedFrame = useSceneSubmittedFrameFlush();
    const submitted = useRef(false);
    const session = useRef<OpaquePreviewSession | null>(null);
    const size = useRef(new Vector2());
    const clearColor = useRef(new Color());

    useEffect(
        () =>
            runtime.subscribeAfterFrame(() => {
                if (!submitted.current) return;
                submitted.current = false;
                flushSubmittedFrame(performance.now());
            }),
        [flushSubmittedFrame, runtime],
    );

    useEffect(() => {
        const original = gl.domElement;
        const parent = original.parentElement;
        if (!parent) return;
        const useWebGpu = config.mode === 'webgpu-opaque';
        const overlay = useWebGpu ? document.createElement('canvas') : null;
        if (overlay) {
            overlay.setAttribute('aria-hidden', 'true');
            overlay.style.cssText =
                'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;display:none';
            parent.append(overlay);
        }
        const badge = document.createElement('span');
        badge.setAttribute('role', 'status');
        badge.style.cssText =
            'position:absolute;top:12px;left:12px;padding:4px 8px;border-radius:4px;background:#102527;color:white;font:12px system-ui;pointer-events:none';
        parent.append(badge);
        const status = (backend: string, label: string) => {
            original.dataset.gardenOpaqueRenderer = backend;
            badge.textContent = label;
        };
        const clearProjectionStatus = () => {
            delete original.dataset.gardenOpaqueMeshes;
            delete original.dataset.gardenOpaqueRevision;
            delete original.dataset.gardenOpaqueCensus;
            delete original.dataset.gardenOpaqueLights;
            delete original.dataset.gardenOpaqueShadowLights;
        };
        const targetCanvas = overlay ?? original;
        const waitForProjection = () => {
            delete targetCanvas.dataset.gardenOpaquePreview;
            if (overlay) overlay.style.display = 'none';
            clearProjectionStatus();
            status('starting', 'Preparing Garden preview…');
        };
        const activate = () => {
            if (targetCanvas.dataset.gardenOpaquePreview !== undefined) return;
            targetCanvas.dataset.gardenOpaquePreview = '';
            if (overlay) overlay.style.display = 'block';
            status(
                useWebGpu ? 'webgpu' : 'webgl',
                useWebGpu ? 'WebGPU Garden preview' : 'WebGL 2 Garden preview',
            );
        };
        let stopped = false;
        let initialization: Promise<void> | undefined;
        let device: GPUDevice | undefined;
        let previewRenderer: WebGPURenderer | undefined;
        const stop = () => {
            if (stopped) return;
            stopped = true;
            submitted.current = false;
            session.current?.projection?.dispose();
            session.current = null;
            delete targetCanvas.dataset.gardenOpaquePreview;
            clearProjectionStatus();
            overlay?.remove();
            if (initialization) {
                // The device or renderer can still be initializing when the
                // profile route unmounts. Release it once initialization settles.
                void initialization.then(async () => {
                    try {
                        await previewRenderer?.dispose();
                    } catch {
                        // The owned device may already be lost.
                    } finally {
                        device?.destroy();
                    }
                });
            }
        };
        const fallback = (reason: string) => {
            if (stopped) return;
            stop();
            original.dataset.gardenOpaqueFallback = reason;
            status(
                'webgl-fallback',
                'WebGL 2 fallback · Garden preview unavailable',
            );
            gl.shadowMap.needsUpdate = true;
            requestRender('opaque-garden-preview-fallback');
        };
        const begin = (target: OpaquePreviewTarget) => {
            session.current = {
                ...target,
                topology: -1,
                geometry: -1,
                revision: 0,
                activate,
                waitForProjection,
                fallback,
            };
            requestRender('opaque-garden-preview-ready');
        };

        waitForProjection();
        if (overlay) {
            const initialize = async () => {
                const adapter = await navigator.gpu?.requestAdapter({
                    powerPreference: 'high-performance',
                });
                if (stopped) return;
                if (!adapter || adapter.info.isFallbackAdapter) {
                    fallback('unavailable');
                    return;
                }
                device = await adapter.requestDevice({
                    requiredFeatures: adapter.features.has('timestamp-query')
                        ? ['timestamp-query']
                        : [],
                });
                if (stopped) return;
                void device.lost.then(() => fallback('device-lost'));
                const { WebGPURenderer } = await import('three/webgpu');
                if (stopped) return;
                const attributes = gl.getContext().getContextAttributes();
                const renderer = new WebGPURenderer({
                    alpha: attributes?.alpha ?? true,
                    antialias: attributes?.antialias ?? false,
                    canvas: overlay,
                    device,
                });
                previewRenderer = renderer;
                renderer.onDeviceLost = () => fallback('device-lost');
                renderer.onError = () => fallback('device-error');
                await renderer.init();
                if (stopped) return;
                if (renderer.coordinateSystem !== WebGPUCoordinateSystem) {
                    fallback('non-webgpu-backend');
                    return;
                }
                renderer.toneMapping = gl.toneMapping;
                renderer.toneMappingExposure = gl.toneMappingExposure;
                renderer.outputColorSpace = gl.outputColorSpace;
                renderer.setClearColor(
                    gl.getClearColor(clearColor.current),
                    gl.getClearAlpha(),
                );
                begin({ backend: 'webgpu', renderer, canvas: overlay });
            };
            initialization = initialize().catch(() =>
                fallback('initialization'),
            );
        } else {
            begin({ backend: 'webgl', renderer: gl });
        }
        return () => {
            stop();
            badge.remove();
            delete original.dataset.gardenOpaqueRenderer;
            delete original.dataset.gardenOpaqueFallback;
        };
    }, [config, gl, requestRender]);

    useFrame(
        ({ camera, scene }) => {
            const active = session.current;
            if (active) {
                try {
                    const topology = config.readTopologyRevision();
                    const geometry = runtime.geometryUpdates.revision;
                    // Draw to the sRGB canvas in display values, as WebGL does.
                    // Texture backgrounds use Three's normal linear composition.
                    const displayOutput =
                        active.backend === 'webgpu' &&
                        gl.toneMapping === gameToneMapping &&
                        gl.outputColorSpace === SRGBColorSpace &&
                        (scene.background === null ||
                            scene.background instanceof Color);
                    if (
                        active.topology !== topology ||
                        active.geometry !== geometry ||
                        active.projection?.displayOutput !== displayOutput
                    ) {
                        if (active.projection) {
                            active.projection.dispose();
                            active.projection = undefined;
                            active.waitForProjection();
                        }
                        if (runtime.geometryUpdates.pendingCount === 0) {
                            const projection = createOpaquePreviewScene(
                                scene,
                                active.backend,
                                displayOutput,
                            );
                            if (projection.meshCount > 0) {
                                active.topology = topology;
                                active.geometry = geometry;
                                active.revision++;
                                active.projection = projection;
                                let lights = 0;
                                let shadowLights = 0;
                                projection.scene.traverse((object) => {
                                    if (!(object instanceof Light)) return;
                                    lights++;
                                    if (object.castShadow) shadowLights++;
                                });
                                const dataset = gl.domElement.dataset;
                                dataset.gardenOpaqueMeshes = String(
                                    projection.meshCount,
                                );
                                dataset.gardenOpaqueRevision = String(
                                    active.revision,
                                );
                                dataset.gardenOpaqueCensus = JSON.stringify(
                                    projection.stats,
                                );
                                dataset.gardenOpaqueLights = String(lights);
                                dataset.gardenOpaqueShadowLights =
                                    String(shadowLights);
                            } else {
                                projection.dispose();
                            }
                        }
                    }
                    if (active.projection) {
                        const { x, y } = gl.getDrawingBufferSize(size.current);
                        if (x > 0 && y > 0) {
                            // Picking still uses the live R3F scene, which would
                            // normally have its world matrices updated by WebGL.
                            scene.updateMatrixWorld();
                            camera.updateWorldMatrix(true, false);
                            if (
                                !active.camera ||
                                active.sourceCamera !== camera
                            ) {
                                active.sourceCamera = camera;
                                active.camera = camera.clone();
                                active.camera.clear();
                            }
                            // WebGPURenderer changes the clip-space convention on its
                            // camera. Keep the live camera on WebGL for CPU raycasts.
                            const renderCamera = active.camera.copy(
                                camera,
                                false,
                            );
                            renderCamera.matrixAutoUpdate = false;
                            renderCamera.matrix.copy(camera.matrixWorld);
                            renderCamera.matrixWorldNeedsUpdate = true;
                            active.projection.update();
                            if (active.backend === 'webgpu') {
                                const { canvas, renderer } = active;
                                renderer.outputColorSpace = displayOutput
                                    ? LinearSRGBColorSpace
                                    : gl.outputColorSpace;
                                renderer.toneMapping = displayOutput
                                    ? NoToneMapping
                                    : gl.toneMapping;
                                renderer.toneMappingExposure =
                                    gl.toneMappingExposure;
                                if (!scene.background) {
                                    gl.getClearColor(clearColor.current);
                                    if (displayOutput)
                                        clearColor.current.convertLinearToSRGB();
                                    renderer.setClearColor(
                                        clearColor.current,
                                        gl.getClearAlpha(),
                                    );
                                }
                                if (canvas.width !== x || canvas.height !== y)
                                    renderer.setSize(x, y, false);
                                renderer.shadowMap.enabled =
                                    gl.shadowMap.enabled;
                                renderer.shadowMap.type = gl.shadowMap.type;
                                renderer.render(
                                    active.projection.scene,
                                    renderCamera,
                                );
                                if (session.current === active)
                                    submitted.current = true;
                            } else {
                                const autoUpdate = gl.shadowMap.autoUpdate;
                                try {
                                    // The projection's lights decide when to refresh
                                    // without changing the source scene's shadow policy.
                                    gl.shadowMap.autoUpdate = true;
                                    gl.render(
                                        active.projection.scene,
                                        renderCamera,
                                    );
                                } finally {
                                    gl.shadowMap.autoUpdate = autoUpdate;
                                }
                            }
                            if (session.current === active) {
                                active.activate();
                                return;
                            }
                        }
                    }
                } catch {
                    active.fallback('draw');
                }
            }
            gl.render(scene, camera);
        },
        { phase: 'render', priority: -1 },
    );

    return null;
}
