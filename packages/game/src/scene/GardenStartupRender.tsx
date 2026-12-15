'use client';

import { useStore, useThree } from '@react-three/fiber';
import { createContext, useContext, useLayoutEffect, useRef } from 'react';
import { GardenInitialRevealContext } from './GardenInitialRevealContext';
import {
    createGardenStartupShaderPrewarm,
    registerGardenTerrainShaderLinks,
} from './gardenStartupShaderPrewarm';
import { EntityGridStreamContext } from './resources/EntityGridStreamContext';
import { useSceneRenderRequest } from './SceneTime';
import { isWebGpuRenderer, type SceneRenderer } from './sceneRenderer';
import { getSceneRootRuntime } from './sceneRootRuntime';
import { useSceneFrameJob } from './useSceneFrameJob';

// The R3F Canvas bridges this context from the surrounding Garden root.
export const GardenStartupShaderPrewarmContext = createContext(false);

export function useGardenStartupShaderPrewarm(enabled: boolean) {
    const gl = useThree((state): SceneRenderer => state.renderer);
    const scene = useThree((state) => state.scene);
    const camera = useThree((state) => state.camera);
    const requestRender = useSceneRenderRequest();
    const store = useStore();
    const runtime = getSceneRootRuntime(store);
    const initialReveal = useContext(GardenInitialRevealContext);
    const grid = useContext(EntityGridStreamContext);
    const displayedReveal = useRef(initialReveal);
    displayedReveal.current = initialReveal;
    const stagerRef = useRef<ReturnType<
        typeof createGardenStartupShaderPrewarm
    > | null>(null);

    useLayoutEffect(() => {
        if (
            !enabled ||
            isWebGpuRenderer(gl) ||
            !gl.extensions.has('KHR_parallel_shader_compile')
        )
            return;
        let startupReveal = displayedReveal.current;
        const stager = createGardenStartupShaderPrewarm({
            // A grid streams hundreds of materials across many frames. Avoid
            // forcing the backlog to compile synchronously at the normal cutoff.
            startupWindowMs: grid ? 5_000 : undefined,
            variantsPerBatch: grid ? 24 : undefined,
            compile: (batch, batchCamera, targetScene) =>
                gl.compileAsync(batch, batchCamera, targetScene),
            linkPrograms: (batch, batchCamera, targetScene) => {
                gl.compile(batch, batchCamera, targetScene);
            },
            requestRender: () => requestRender('garden-startup-shaders-ready'),
            scene,
            shadowMap: gl.shadowMap,
            terrainCamera: () => {
                startupReveal ??= displayedReveal.current;
                return startupReveal &&
                    startupReveal === displayedReveal.current &&
                    !runtime.hasRevealedGarden &&
                    !gl.xr.isPresenting &&
                    scene.overrideMaterial === null &&
                    gl.getRenderTarget() === null
                    ? store.getState().camera
                    : null;
            },
        });
        const unregister = registerGardenTerrainShaderLinks(
            scene,
            stager.queueTerrainMesh,
        );
        stagerRef.current = stager;
        const stop = () => stager.stop();
        gl.domElement.addEventListener('webglcontextlost', stop);
        return () => {
            gl.domElement.removeEventListener('webglcontextlost', stop);
            unregister();
            stop();
            stagerRef.current = null;
        };
    }, [enabled, gl, grid, requestRender, runtime, scene, store]);

    return (now: number) => {
        if (
            isWebGpuRenderer(gl) ||
            gl.xr.isPresenting ||
            scene.overrideMaterial !== null ||
            gl.getRenderTarget() !== null
        )
            return null;
        // Three compiles any last variants on this live draw, under the
        // loading cover. Never leave staged holes on the reveal frame.
        if (initialReveal?.needsFullFrame || grid?.initialModelsReady) {
            stagerRef.current?.finishStaging();
            return null;
        }
        const stageMeshes =
            stagerRef.current?.prepareFrame(
                camera,
                now,
                !runtime.hasRevealedGarden &&
                    initialReveal?.assetsReadyForConfirmation,
            ) ?? null;
        if (stageMeshes) initialReveal?.maskShaderFrame();
        return stageMeshes;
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
