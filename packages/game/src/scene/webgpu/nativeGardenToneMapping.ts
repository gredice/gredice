import { LinearSRGBColorSpace, NoToneMapping } from 'three';
import { context, renderOutput } from 'three/tsl';
import type { Node, NodeBuilder, WebGPURenderer } from 'three/webgpu';
import { gameToneMapping } from '../gameArtStyle';
import { applyNativeGroundMist } from './nativeGroundMist';

/**
 * Garden tone maps lit materials while the sky and weather write their
 * authored colors. Keep the final color-space conversion on the canvas but
 * apply the tone curve only to participating materials before blending.
 */
export function configureNativeGardenToneMapping(renderer: WebGPURenderer) {
    renderer.toneMapping = NoToneMapping;
    renderer.contextNode = context(renderer.contextNode, {
        getOutput: (color: Node, builder: NodeBuilder) => {
            const target = renderer.getRenderTarget();
            if (
                !builder.material.toneMapped ||
                (target !== null && !('isPostProcessingRenderTarget' in target))
            ) {
                return color;
            }
            const lit =
                'lights' in builder.material &&
                builder.material.lights === true;
            const mapped = renderOutput(
                color,
                gameToneMapping,
                LinearSRGBColorSpace,
            );
            // The curve works on the surface's own colour. Read as already
            // multiplied by its alpha, a see-through surface blends in at the
            // square of its alpha and darkens what is behind it.
            mapped.premultipliedAlpha =
                builder.material.premultipliedAlpha === true;
            return lit ? applyNativeGroundMist(renderer, mapped) : mapped;
        },
    });
}
