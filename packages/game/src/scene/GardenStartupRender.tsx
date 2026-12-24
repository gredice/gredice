'use client';

import { useThree } from '@react-three/fiber';
import {
    createContext,
    useContext,
    useLayoutEffect,
    useMemo,
    useRef,
} from 'react';
import type { Camera } from 'three';
import { createCoveredShaderGate } from './coveredShaderGate';
import { GardenInitialRevealContext } from './GardenInitialRevealContext';
import { createGardenStartupShaderPrewarm } from './gardenStartupShaderPrewarm';
import { EntityGridStreamContext } from './resources/EntityGridStreamContext';
import { useSceneRenderRequest } from './SceneTime';
import { isWebGpuRenderer, type SceneRenderer } from './sceneRenderer';
import { useSceneFrameJob } from './useSceneFrameJob';

// The R3F Canvas bridges this context from the surrounding Garden root.
export const GardenStartupShaderPrewarmContext = createContext(false);

type StartupShaders = {
    /** Leaves objects out of one draw while the driver links their programs. */
    prepareFrame: (camera: Camera, now: number) => (() => () => void) | null;
    stop: () => void;
};

export function useGardenStartupShaderPrewarm(enabled: boolean) {
    const gl = useThree((state): SceneRenderer => state.renderer);
    const scene = useThree((state) => state.scene);
    const camera = useThree((state) => state.camera);
    const requestRender = useSceneRenderRequest();
    const initialReveal = useContext(GardenInitialRevealContext);
    const grid = useContext(EntityGridStreamContext);
    const shadersRef = useRef<StartupShaders | null>(null);
    const startup = useMemo(
        () => ({ grid, initialReveal }),
        [grid, initialReveal],
    );
    const shownStartupRef = useRef<typeof startup | null>(null);

    useLayoutEffect(() => {
        if (
            !enabled ||
            isWebGpuRenderer(gl) ||
            !gl.extensions.has('KHR_parallel_shader_compile') ||
            // The page was hidden and is shown again. Its programs are still
            // linked, so nothing has to stay out of a draw.
            shownStartupRef.current === startup
        )
            return;
        // A preview can open inside a garden that is already revealed.
        const shaders: StartupShaders = initialReveal?.covered
            ? createCoveredShaderGate({
                  isCovered: () => initialReveal.covered,
                  renderer: gl,
                  requestRender: () => requestRender('garden-startup-shaders'),
                  scene,
              })
            : createGardenStartupShaderPrewarm({
                  // A grid streams hundreds of materials across many frames.
                  // Avoid forcing the backlog to compile synchronously at the
                  // normal cutoff.
                  startupWindowMs: grid ? 5_000 : undefined,
                  variantsPerBatch: grid ? 24 : undefined,
                  compile: (batch, batchCamera, targetScene) =>
                      gl.compileAsync(batch, batchCamera, targetScene),
                  linkPrograms: (batch, batchCamera, targetScene) => {
                      gl.compile(batch, batchCamera, targetScene);
                  },
                  requestRender: () =>
                      requestRender('garden-startup-shaders-ready'),
                  scene,
                  shadowMap: gl.shadowMap,
              });
        shadersRef.current = shaders;
        gl.domElement.addEventListener('webglcontextlost', shaders.stop);
        return () => {
            gl.domElement.removeEventListener('webglcontextlost', shaders.stop);
            shaders.stop();
            shadersRef.current = null;
        };
    }, [enabled, gl, grid, initialReveal, requestRender, scene, startup]);

    return (now: number) => {
        if (
            isWebGpuRenderer(gl) ||
            gl.xr.isPresenting ||
            scene.overrideMaterial !== null ||
            gl.getRenderTarget() !== null
        )
            return null;
        if (grid?.initialModelsReady) {
            shadersRef.current?.stop();
            return null;
        }
        if (!initialReveal?.covered) shownStartupRef.current = startup;
        const maskObjects = shadersRef.current?.prepareFrame(camera, now);
        // The reveal waits for a frame that draws every object.
        if (maskObjects) initialReveal?.maskShaderFrame();
        return maskObjects ?? null;
    };
}

export function GardenStartupShaderLiveRenderer() {
    const prepare = useGardenStartupShaderPrewarm(true);
    useSceneFrameJob(
        ({ camera, renderer, scene }) => {
            const restore = prepare(performance.now())?.();
            try {
                renderer.render(scene, camera);
            } finally {
                restore?.();
            }
        },
        { phase: 'render', priority: -1 },
    );
    return null;
}
