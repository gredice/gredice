import {
    Fn,
    float,
    If,
    mix,
    positionWorld,
    uniform,
    uniformArray,
    vec2,
    vec3,
} from 'three/tsl';
import {
    ConvertNode,
    Node,
    type NodeBuilder,
    type WebGPURenderer,
} from 'three/webgpu';
import {
    cloudShadowEllipseCapacity,
    createCloudShadowMaterialUniforms,
} from '../cloudShadowAttenuation';

const uniformsByRenderer = new WeakMap<
    WebGPURenderer,
    ReturnType<typeof createCloudShadowMaterialUniforms>
>();

export function getNativeCloudShadowUniforms(renderer: WebGPURenderer) {
    const existing = uniformsByRenderer.get(renderer);
    if (existing) return existing;
    const uniforms = createCloudShadowMaterialUniforms();
    uniformsByRenderer.set(renderer, uniforms);
    return uniforms;
}

function nativeCloudAttenuation(renderer: WebGPURenderer) {
    const uniforms = getNativeCloudShadowUniforms(renderer);
    const strength = uniform(uniforms.strength.value).onRenderUpdate(
        () => uniforms.strength.value,
    );
    const ellipses = uniformArray<'vec4'>(uniforms.ellipses.value, 'vec4');
    const amounts = uniformArray<'float'>(uniforms.amounts.value, 'float');
    const axis = uniform(uniforms.axis.value);
    const projection = uniform(uniforms.projection.value);
    const tint = uniform(uniforms.tint.value);

    return Fn(() => {
        const attenuation = vec3(1).toVar();
        If(strength.greaterThan(0.001), () => {
            const ground = positionWorld.xz.sub(
                projection.mul(positionWorld.y),
            );
            const across = vec2(axis.y.negate(), axis.x);
            const share = float(0).toVar();
            for (
                let index = 0;
                index < cloudShadowEllipseCapacity;
                index += 1
            ) {
                const ellipse = new ConvertNode<'vec4'>(
                    ellipses.element(index),
                    'vec4',
                );
                const offset = ground.sub(ellipse.xy);
                const local = vec2(offset.dot(axis), offset.dot(across)).div(
                    ellipse.zw.max(0.0001),
                );
                const weight = local.length().smoothstep(0.5, 1).oneMinus();
                share.assign(
                    share.max(float(amounts.element(index)).mul(weight)),
                );
            }
            attenuation.assign(mix(vec3(1), tint, share.mul(strength).clamp()));
        });
        return attenuation;
    })();
}

export function applyNativeCloudShadowToLight(
    renderer: WebGPURenderer,
    builder: NodeBuilder,
) {
    const context: unknown = builder.context;
    if (typeof context !== 'object' || context === null) return;
    const reflected: unknown = Reflect.get(context, 'reflectedLight');
    if (typeof reflected !== 'object' || reflected === null) return;
    const attenuation = new ConvertNode<'vec3'>(
        nativeCloudAttenuation(renderer),
        'vec3',
    ).toVar();
    for (const key of [
        'directDiffuse',
        'indirectDiffuse',
        'directSpecular',
        'indirectSpecular',
    ]) {
        const channel: unknown = Reflect.get(reflected, key);
        if (isLightChannel(channel, builder)) {
            channel.mulAssign(attenuation);
        }
    }
}

function isLightChannel(
    channel: unknown,
    builder: NodeBuilder,
): channel is Node<'vec3'> {
    return channel instanceof Node && channel.getNodeType(builder) === 'vec3';
}
