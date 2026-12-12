'use client';

import { useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import { Material } from 'three';
import { readSceneDrawCalls, readSceneRenderCount } from '../sceneRenderer';

/** Records the actual backend and materials used by the live scene. */
export function NativeWebGpuSceneAudit() {
    const renderer = useThree((state) => state.renderer);
    const scene = useThree((state) => state.scene);
    useEffect(() => {
        const canvas = renderer.domElement;
        if (!(canvas instanceof HTMLCanvasElement)) return;
        canvas.dataset.gardenNativeRenderer =
            'isWebGPUBackend' in renderer.backend &&
            renderer.backend.isWebGPUBackend
                ? 'webgpu'
                : 'webgl-fallback';
        function capture() {
            const unsupported = new Map<string, number>();
            scene.traverseVisible((object) => {
                if (!('material' in object)) return;
                const materials = Array.isArray(object.material)
                    ? object.material
                    : [object.material];
                for (const material of materials) {
                    if (!(material instanceof Material) || !material.visible)
                        continue;
                    if (
                        !('isShaderMaterial' in material) &&
                        material.onBeforeCompile ===
                            Material.prototype.onBeforeCompile
                    )
                        continue;
                    const name = material.name || object.name || material.type;
                    const kind =
                        'isShaderMaterial' in material
                            ? 'GLSL'
                            : 'onBeforeCompile';
                    const key = `${kind}: ${name}`;
                    unsupported.set(key, (unsupported.get(key) ?? 0) + 1);
                }
            });
            canvas?.dispatchEvent(
                new CustomEvent('gredice:game-profile-webgpu-audit-result', {
                    detail: {
                        drawCalls: readSceneDrawCalls(renderer),
                        frames: readSceneRenderCount(renderer),
                        triangles: renderer.info.render.triangles,
                        unsupported: Object.fromEntries(unsupported),
                    },
                }),
            );
        }
        canvas.addEventListener('gredice:game-profile-webgpu-audit', capture);
        return () => {
            delete canvas.dataset.gardenNativeRenderer;
            canvas.removeEventListener(
                'gredice:game-profile-webgpu-audit',
                capture,
            );
        };
    }, [renderer, scene]);
    return null;
}
