import {
    modelWorldMatrix,
    positionGeometry,
    positionLocal,
    uniform,
    wgsl,
    wgslFn,
} from 'three/tsl';
import { ConvertNode, type NodeMaterial } from 'three/webgpu';
import {
    type AutumnPropWindBinding,
    autumnPropWindWeightShader,
} from './autumnPropWind';

export function bindNativeAutumnPropWind(
    material: NodeMaterial,
    { role, uniforms }: AutumnPropWindBinding,
) {
    const weight = autumnPropWindWeightShader(role).replaceAll(
        'vec3(',
        'vec3f(',
    );
    const sway = wgslFn(
        `
fn grediceAutumnPropSway(p: vec3f, world: mat4x4f, direction: vec2f,
    time: f32, phase: f32, strength: f32) -> vec3f {
    if (strength <= 0.0) { return vec3f(0); }
    let wave = 0.7 * sin(time * 1.15 + phase) +
        0.3 * sin(time * 0.63 + phase * 1.7);
    let basis = mat3x3f(world[0].xyz, world[1].xyz, world[2].xyz);
    let localWind = normalize(transpose(basis) * vec3f(direction.x, 0, direction.y));
    let weight = grediceAutumnPropWindWeight(p);
    return localWind * (weight * strength * wave);
}`,
        [wgsl(`fn grediceAutumnPropWindWeight(p: vec3f) -> f32 { ${weight} }`)],
    );
    const {
        uAutumnWindTime,
        uAutumnWindStrength,
        uAutumnWindDirection,
        uAutumnWindPhase,
    } = uniforms;
    const offset = new ConvertNode<'vec3'>(
        sway({
            p: positionGeometry,
            world: modelWorldMatrix,
            direction: uniform(uAutumnWindDirection.value),
            time: uniform(uAutumnWindTime.value).onRenderUpdate(
                () => uAutumnWindTime.value,
            ),
            phase: uAutumnWindPhase.value,
            strength: uniform(uAutumnWindStrength.value).onRenderUpdate(
                () => uAutumnWindStrength.value,
            ),
        }),
        'vec3',
    );
    const previous = material.positionNode;
    material.positionNode = new ConvertNode<'vec3'>(
        previous ?? positionLocal,
        'vec3',
    ).add(offset);
    material.needsUpdate = true;
    return () => {
        material.positionNode = previous;
        material.needsUpdate = true;
    };
}
