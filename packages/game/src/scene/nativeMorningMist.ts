import type { IUniform, MaterialParameters } from 'three';
import { attribute, uniform, uv, varying, wgslFn } from 'three/tsl';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import type { MistUniforms } from './morningMistMesh';

const nativeMistWisp = wgslFn(`
fn grediceMorningMist(coords: vec2f, phase: f32, time: f32, motion: f32,
    density: f32, opacity: f32, color: vec3f) -> vec4f {
    let edge = 1.0 - smoothstep(0.2, 1.0, length(coords));
    let wisps = 0.7 + 0.3 * sin(coords.x * 5.0 + coords.y * 3.0 + phase + time * 0.12 * motion);
    let alpha = edge * edge * wisps * density * opacity;
    if (alpha < 0.001) { discard; }
    return vec4f(color, alpha);
}`);

export function createNativeMorningMist(
    options: MaterialParameters,
    uniforms: MistUniforms,
) {
    const material = new MeshBasicNodeMaterial(options);
    const live = (value: IUniform<number>) =>
        uniform(value.value).onRenderUpdate(() => value.value);
    material.fragmentNode = nativeMistWisp({
        coords: uv().mul(2).sub(1),
        phase: varying(attribute('mistPhase', 'float')).mul(6.283185),
        time: live(uniforms.uTime),
        motion: live(uniforms.uMotion),
        density: live(uniforms.uDensity),
        opacity: live(uniforms.uAlpha),
        color: uniform(uniforms.uColor.value),
    });
    return Object.assign(material, { uniforms });
}
