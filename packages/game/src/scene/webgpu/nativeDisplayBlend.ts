import { sRGBTransferEOTF, sRGBTransferOETF, vec4 } from 'three/tsl';
import { ConvertNode, type Node, type ViewportTextureNode } from 'three/webgpu';

// WebGL blends these effects after encoding to sRGB. Three's native target
// blends before encoding. Solve for the source RGB that gives the same
// displayed mix while leaving coverage and destination alpha to the GPU.
export function displayBlend(
    backdrop: ViewportTextureNode,
    tint: Node,
    alpha: Node<'float'>,
    mode: 'normal' | 'additive' = 'normal',
) {
    const dst = backdrop.rgb;
    const background = new ConvertNode<'vec3'>(sRGBTransferOETF(dst), 'vec3');
    const foreground = new ConvertNode<'vec3'>(sRGBTransferOETF(tint), 'vec3');
    const retained = mode === 'additive' ? 1 : alpha.oneMinus();
    const displayed = background.mul(retained).add(foreground.mul(alpha));
    const linear = new ConvertNode<'vec3'>(
        sRGBTransferEOTF(displayed.clamp()),
        'vec3',
    );
    const source = linear.sub(dst.mul(retained)).div(alpha.max(0.00001));
    return vec4(source, alpha);
}
