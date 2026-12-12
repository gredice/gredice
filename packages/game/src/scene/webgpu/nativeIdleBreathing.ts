import { InstancedMesh, type IUniform, MeshStandardMaterial } from 'three';
import {
    cameraProjectionMatrix,
    cameraViewMatrix,
    Fn,
    mat4,
    modelViewMatrix,
    modelWorldMatrix,
    positionGeometry,
    positionLocal,
    uniform,
    vec4,
    wgslFn,
} from 'three/tsl';
import {
    ConvertNode,
    MeshStandardNodeMaterial,
    ReferenceAttributeNode,
} from 'three/webgpu';
import {
    type IdleBreathingUniforms,
    type IdleBreathingWorldUniforms,
    idleBreathingPeriodJitter,
    idleBreathingPeriodSeconds,
} from '../idleBreathing';

const stretch = wgslFn(`
fn grediceNativeBreath(anchor: vec2f, time: f32, amplitude: f32, nominalPeriod: f32, jitter: f32) -> vec3f {
    if (amplitude <= 0.0) { return vec3f(1.0); }
    let tile = floor(anchor + 0.5);
    let seed = fract(sin(dot(tile, vec2f(12.9898, 78.233))) * 43758.5453);
    let period = nominalPeriod *
        (1.0 + jitter * (fract(seed * 7.13) * 2.0 - 1.0));
    let value = amplitude * sin(6.28318530718 * (time / period + seed));
    return vec3f(1.0 - 0.5 * value, 1.0 + value, 1.0 - 0.5 * value);
}`);

const instanceTransform = Fn((builder) =>
    builder.object instanceof InstancedMesh
        ? new ConvertNode<'mat4'>(
              new ReferenceAttributeNode('instanceMatrix', 'mat4'),
              'mat4',
          )
        : mat4(),
);

function live(uniformValue: IUniform<number>) {
    return uniform(uniformValue.value).onRenderUpdate(() => uniformValue.value);
}

const nativeBreathing = new WeakSet<MeshStandardNodeMaterial>();

export function isNativeIdleBreathingMaterial(
    material: MeshStandardNodeMaterial,
) {
    return nativeBreathing.has(material);
}

/** Change the clip position and leave the rest surface for shadow lookups. */
export function createNativeIdleBreathingMaterial(
    source: MeshStandardMaterial | MeshStandardNodeMaterial,
    options: IdleBreathingUniforms | IdleBreathingWorldUniforms,
) {
    const material =
        source instanceof MeshStandardNodeMaterial
            ? source.clone()
            : new MeshStandardNodeMaterial();
    if (source instanceof MeshStandardMaterial)
        MeshStandardMaterial.prototype.copy.call(material, source);

    const time = live(options.grediceIdleBreathTime);
    const amplitude = live(options.grediceIdleBreathAmplitude);
    const stretchOptions = {
        time,
        amplitude,
        nominalPeriod: idleBreathingPeriodSeconds,
        jitter: idleBreathingPeriodJitter,
    };
    if ('grediceIdleBreathWorldPivot' in options) {
        const world = modelWorldMatrix.mul(vec4(positionLocal, 1)).xyz;
        const pivot = uniform(options.grediceIdleBreathWorldPivot.value);
        const scale = new ConvertNode<'vec3'>(
            stretch({ anchor: pivot.xz, ...stretchOptions }),
            'vec3',
        );
        const moved = pivot.add(world.sub(pivot).mul(scale));
        material.vertexNode = cameraProjectionMatrix
            .mul(cameraViewMatrix)
            .mul(vec4(moved, 1));
    } else {
        const instance = new ConvertNode<'mat4'>(instanceTransform(), 'mat4');
        const anchor = modelWorldMatrix.mul(instance).mul(vec4(0, 0, 0, 1)).xz;
        const pivot = uniform(options.grediceIdleBreathPivot.value);
        const scale = new ConvertNode<'vec3'>(
            stretch({ anchor, ...stretchOptions }),
            'vec3',
        );
        const offset = positionGeometry.sub(pivot).mul(scale.sub(1));
        const moved = positionLocal.add(instance.mul(vec4(offset, 0)).xyz);
        material.vertexNode = cameraProjectionMatrix
            .mul(modelViewMatrix)
            .mul(vec4(moved, 1));
    }
    nativeBreathing.add(material);
    return material;
}
