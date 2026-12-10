'use client';

import { useFrame, useStore, useThree } from '@react-three/fiber';
import { createContext, useContext, useLayoutEffect, useRef } from 'react';
import { GardenInitialRevealContext } from './GardenInitialRevealContext';
import { createGardenStartupShaderPrewarm } from './gardenStartupShaderPrewarm';
import { useSceneRenderRequest } from './SceneTime';
import { getSceneRootRuntime } from './sceneRootRuntime';

// The R3F Canvas bridges this context from the surrounding Garden root.
export const GardenStartupShaderPrewarmContext = createContext(false);

export function useGardenStartupShaderPrewarm(enabled: boolean) {
    const gl = useThree((state) => state.gl);
    const scene = useThree((state) => state.scene);
    const camera = useThree((state) => state.camera);
    const requestRender = useSceneRenderRequest();
    const runtime = getSceneRootRuntime(useStore());
    const initialReveal = useContext(GardenInitialRevealContext);
    const stagerRef = useRef<ReturnType<
        typeof createGardenStartupShaderPrewarm
    > | null>(null);

    useLayoutEffect(() => {
        if (!enabled || !gl.extensions.has('KHR_parallel_shader_compile'))
            return;
        const stager = createGardenStartupShaderPrewarm({
            compile: (batch, batchCamera, targetScene) =>
                gl.compileAsync(batch, batchCamera, targetScene),
            linkPrograms: (batch, batchCamera, targetScene) => {
                gl.compile(batch, batchCamera, targetScene);
            },
            requestRender: () => requestRender('garden-startup-shaders-ready'),
            scene,
            shadowMap: gl.shadowMap,
        });
        stagerRef.current = stager;
        const stop = () => stager.stop();
        gl.domElement.addEventListener('webglcontextlost', stop);
        return () => {
            gl.domElement.removeEventListener('webglcontextlost', stop);
            stop();
            stagerRef.current = null;
        };
    }, [enabled, gl, requestRender, scene]);

    return (now: number) => {
        if (
            gl.xr.isPresenting ||
            scene.overrideMaterial !== null ||
            gl.getRenderTarget() !== null
        )
            return null;
        // Three compiles any last variants on this live draw, under the
        // loading cover. Never leave staged holes on the reveal frame.
        if (initialReveal?.needsFullFrame) {
            stagerRef.current?.stop();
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
    useFrame(({ camera, gl, scene }) => {
        const restore = prepare(performance.now())?.();
        try {
            gl.render(scene, camera);
        } finally {
            restore?.();
        }
    }, 1);
    return null;
}
