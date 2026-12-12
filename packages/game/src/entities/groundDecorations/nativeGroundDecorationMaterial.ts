import type { IUniform, Texture, Vector3 } from 'three';
import {
    attribute,
    materialColor,
    positionGeometry,
    texture,
    uniform,
    uv,
    varying,
    vec4,
    wgslFn,
} from 'three/tsl';
import {
    ConvertNode,
    MeshLambertNodeMaterial,
    ReferenceAttributeNode,
} from 'three/webgpu';

const decorationMotion = wgslFn(`
fn grediceGroundDecorationWobble(p: vec3f, wobble: vec4f, instance: mat4x4f,
    t: f32, direction: vec3f, strength: f32, scale: f32) -> vec3f {
    let influence = clamp(p.y, 0.0, 1.0) * strength;
    let wave = sin(t * (1.35 + strength * 1.45) * wobble.w + wobble.z) * 0.9 +
        cos(t * (1.0 + strength * 0.9) * (2.0 - wobble.w) + wobble.z * 1.7) * 0.35 +
        sin(t * (0.6 + strength * 0.8) + wobble.z * 0.5) * wobble.y * strength * 0.7;
    let crossWave = sin(t * (1.1 + strength * 0.6) + wobble.z * 0.7) * 0.75 +
        cos(t * (0.58 + strength * 0.4) + wobble.z) * 0.3;
    let amplitude = (0.035 + strength * 0.2) * wobble.x * scale;
    let crossDirection = vec2f(-direction.z, direction.x);
    let sway = (direction.xz * wave + crossDirection * crossWave * 0.55) * amplitude * influence;
    return (instance * vec4f(p + vec3f(sway.x, 0, sway.y), 1)).xyz;
}`);

export function createNativeGroundDecorationMaterial(
    map: Texture,
    u: {
        uTime: IUniform<number>;
        uWindDirection: IUniform<Vector3>;
        uWindStrength: IUniform<number>;
        uWobbleScale: IUniform<number>;
    },
) {
    const material = new MeshLambertNodeMaterial({
        color: 'white',
        depthWrite: false,
        name: 'GroundDecorationAtlasNodeMaterial',
        transparent: true,
    });
    const live = (value: IUniform<number>) =>
        uniform(value.value).onRenderUpdate(() => value.value);
    const region = varying(attribute('instanceUvTransform', 'vec4'));
    const sample = texture(map, region.xy.add(uv().mul(region.zw)));
    const alpha = varying(attribute('instanceAlphaOpacity', 'vec2'));
    material.alphaTestNode = alpha.x;
    material.colorNode = vec4(
        materialColor.rgb.mul(sample.rgb),
        sample.a.mul(alpha.y),
    );
    material.positionNode = new ConvertNode<'vec3'>(
        decorationMotion({
            p: positionGeometry,
            wobble: attribute('instanceWobble', 'vec4'),
            instance: new ReferenceAttributeNode('instanceMatrix', 'mat4'),
            t: live(u.uTime),
            direction: uniform(u.uWindDirection.value),
            strength: live(u.uWindStrength),
            scale: live(u.uWobbleScale),
        }),
        'vec3',
    );
    return material;
}
