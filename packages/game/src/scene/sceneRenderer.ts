import type { WebGLRenderer } from 'three';
import type { WebGPURenderer } from 'three/webgpu';

export type SceneRenderer = WebGLRenderer | WebGPURenderer;

export function isWebGpuRenderer(
    renderer: SceneRenderer,
): renderer is WebGPURenderer {
    return 'isWebGPURenderer' in renderer && renderer.isWebGPURenderer === true;
}

export function readSceneRenderCount(renderer: SceneRenderer) {
    return isWebGpuRenderer(renderer)
        ? renderer.info.render.calls
        : renderer.info.render.frame;
}

export function readSceneDrawCalls(renderer: SceneRenderer) {
    return isWebGpuRenderer(renderer)
        ? renderer.info.render.drawCalls
        : renderer.info.render.calls;
}
