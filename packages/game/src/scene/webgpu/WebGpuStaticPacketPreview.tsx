import { useFrame, useStore, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { DirectionalLight, Vector2 } from 'three';
import {
    useSceneRenderRequest,
    useSceneSubmittedFrameFlush,
} from '../SceneTime';
import { getSceneRootRuntime } from '../sceneRootRuntime';
import { sceneKeyLightName } from '../weather/sky/sceneKeyLight';
import { createStaticPacketPreview } from './createStaticPacketPreview';
import type { createStaticPacketPreviewConfig } from './staticPacketPreviewContext';
import { buildStaticPacketSnapshot } from './staticPacketSnapshot';

type Preview = Awaited<ReturnType<typeof createStaticPacketPreview>>;
type Upload = Awaited<ReturnType<Preview['upload']>>;
type Session = {
    canvas: HTMLCanvasElement;
    renderer: Preview;
    snapshot: Upload | undefined;
    topology: number;
    geometry: number;
    uploadPending: boolean;
    light?: DirectionalLight;
    showWebGpu: () => void;
    showWebGl: () => void;
    fallback: (reason: string) => void;
};

/** Lives only on the opt-in profile route and shares its demand loop and CPU scene. */
export default function WebGpuStaticPacketPreview({
    config,
}: {
    config: ReturnType<typeof createStaticPacketPreviewConfig>;
}) {
    const gl = useThree((state) => state.gl);
    const runtime = getSceneRootRuntime(useStore());
    const requestRender = useSceneRenderRequest();
    const flushSubmittedFrame = useSceneSubmittedFrameFlush();
    const submitted = useRef(false);
    const session = useRef<Session | null>(null);
    const size = useRef(new Vector2());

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
        const { shadowSize } = config;
        const original = gl.domElement;
        const parent = original.parentElement;
        if (!parent) return;
        const canvas = document.createElement('canvas');
        canvas.setAttribute('aria-hidden', 'true');
        canvas.style.cssText =
            'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;display:none';
        const badge = document.createElement('span');
        badge.setAttribute('role', 'status');
        badge.style.cssText =
            'position:absolute;top:12px;left:12px;padding:4px 8px;border-radius:4px;background:#102527;color:white;font:12px system-ui;pointer-events:none';
        parent.append(canvas, badge);
        const status = (backend: string, label: string) => {
            original.dataset.gardenPreviewRenderer = backend;
            badge.textContent = label;
        };
        status('starting', 'Starting WebGPU static packet preview…');
        let cancelled = false;
        let device: GPUDevice | undefined;
        let renderer: Preview | undefined;
        const stop = () => {
            cancelled = true;
            session.current?.snapshot?.destroy();
            session.current = null;
            renderer?.destroy();
            device?.destroy();
            canvas.remove();
            delete original.dataset.gardenPreviewPackets;
            delete original.dataset.gardenPreviewMultiSource;
        };
        const fallback = (reason: string) => {
            if (cancelled) return;
            stop();
            original.dataset.gardenPreviewFallback = reason;
            status('webgl', 'WebGL 2 fallback · WebGPU preview unavailable');
            requestRender('webgpu-static-packets-fallback');
        };
        async function initialize() {
            const gpu = navigator.gpu;
            const adapter = await gpu?.requestAdapter({
                powerPreference: 'high-performance',
            });
            if (cancelled) return;
            if (!gpu || !adapter || adapter.info.isFallbackAdapter) {
                fallback('unavailable');
                return;
            }
            const result = await adapter.requestDevice();
            if (cancelled) {
                result.destroy();
                return;
            }
            device = result;
            const context = canvas.getContext('webgpu');
            if (!context) {
                fallback('canvas-context');
                return;
            }
            const format = gpu.getPreferredCanvasFormat();
            context.configure({ device, format, alphaMode: 'opaque' });
            device.addEventListener(
                'uncapturederror',
                () => fallback('device-error'),
                { once: true },
            );
            void device.lost.then(() => fallback('device-lost'));
            const next = await createStaticPacketPreview(
                device,
                context,
                format,
                Math.min(
                    Math.max(shadowSize, 1),
                    device.limits.maxTextureDimension2D,
                ),
            );
            if (cancelled) {
                next.destroy();
                return;
            }
            renderer = next;
            session.current = {
                canvas,
                renderer,
                topology: -1,
                geometry: -1,
                uploadPending: false,
                snapshot: undefined,
                showWebGpu: () => {
                    canvas.style.display = 'block';
                    status('webgpu', 'WebGPU static packet preview');
                },
                showWebGl: () => {
                    canvas.style.display = 'none';
                    status('starting', 'Preparing WebGPU static packets…');
                },
                fallback,
            };
            requestRender('webgpu-static-packets-ready');
        }
        void initialize().catch(() => fallback('initialization'));

        return () => {
            stop();
            badge.remove();
            delete original.dataset.gardenPreviewRenderer;
            delete original.dataset.gardenPreviewFallback;
        };
    }, [config, gl, requestRender]);

    useFrame(
        ({ camera, scene }) => {
            const active = session.current;
            if (active) {
                try {
                    scene.updateMatrixWorld();
                    camera.updateWorldMatrix(true, false);
                    const topology = config.readTopologyRevision();
                    const geometry = runtime.geometryUpdates.revision;
                    if (
                        active.topology !== topology ||
                        active.geometry !== geometry
                    ) {
                        active.snapshot?.destroy();
                        active.snapshot = undefined;
                        if (active.canvas.style.display !== 'none')
                            active.showWebGl();
                        if (
                            !active.uploadPending &&
                            runtime.geometryUpdates.pendingCount === 0
                        ) {
                            const data = buildStaticPacketSnapshot(
                                scene,
                                camera,
                            );
                            active.topology = topology;
                            active.geometry = geometry;
                            if (data) {
                                active.uploadPending = true;
                                void active.renderer
                                    .upload(data)
                                    .then((snapshot) => {
                                        if (session.current !== active) {
                                            snapshot.destroy();
                                            return;
                                        }
                                        active.snapshot = snapshot;
                                        active.uploadPending = false;
                                        gl.domElement.dataset.gardenPreviewPackets =
                                            String(data.packets.length / 8);
                                        gl.domElement.dataset.gardenPreviewMultiSource =
                                            String(data.multiSourcePackets);
                                        requestRender(
                                            'webgpu-static-packets-uploaded',
                                        );
                                    })
                                    .catch(() =>
                                        active.fallback('packet-upload'),
                                    );
                            }
                        }
                    }
                    if (active.snapshot) {
                        const { x, y } = gl.getDrawingBufferSize(size.current);
                        if (x > 0 && y > 0) {
                            if (active.canvas.width !== x)
                                active.canvas.width = x;
                            if (active.canvas.height !== y)
                                active.canvas.height = y;
                            if (!active.light?.parent) {
                                const light =
                                    scene.getObjectByName(sceneKeyLightName);
                                active.light =
                                    light instanceof DirectionalLight
                                        ? light
                                        : undefined;
                            }
                            active.light?.target.updateWorldMatrix(true, false);
                            if (active.snapshot.draw(camera, active.light)) {
                                submitted.current = true;
                                if (active.canvas.style.display === 'none')
                                    active.showWebGpu();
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
