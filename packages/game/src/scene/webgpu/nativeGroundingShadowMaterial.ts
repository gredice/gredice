import { DoubleSide } from 'three';
import { attribute, uv, vec3, wgslFn } from 'three/tsl';
import { ConvertNode, MeshBasicNodeMaterial } from 'three/webgpu';
import {
    actorGroundingShadowTintScale,
    contactShadowMultiplyBlending,
    contactShadowTint,
} from '../contactShadowStyle';

// ActorGroundingShadows multiplies the displayed WebGL colour. Native Three
// blends in a linear target before output conversion. Convert the authored
// multiplier there, preserving the destination alpha with the same blend state.
const groundingColor =
    wgslFn(`fn gardenGroundingColor(coords: vec2f, opacity: f32, tint: vec3f, scale: f32, display: f32) -> vec4f {
    let p = coords * 2.0 - 1.0;
    let r = dot(p, p);
    let fade = 1.0 - smoothstep(0.08, 1.0, r);
    let alpha = opacity * fade * fade;
    if (r >= 1.0 || alpha <= 0.001) { discard; }
    let multiplier = mix(vec3f(1.0), tint, clamp(alpha * scale, 0.0, 1.0));
    if (display > 0.5) { return vec4f(multiplier, 1.0); }
    return vec4f(pow((multiplier + 0.055) / 1.055, vec3f(2.4)), 1.0);
}`);

export function createNativeGroundingShadowMaterial(displayOutput = false) {
    const material = new MeshBasicNodeMaterial({
        ...contactShadowMultiplyBlending,
        depthTest: true,
        depthWrite: false,
        side: DoubleSide,
        transparent: true,
        forceSinglePass: true,
        fog: false,
        toneMapped: false,
    });
    material.name = 'ActorGroundingShadowNodeMaterial';
    material.fragmentNode = new ConvertNode<'vec4'>(
        groundingColor({
            coords: uv(),
            opacity: attribute('groundingOpacity', 'float'),
            tint: vec3(...contactShadowTint),
            scale: actorGroundingShadowTintScale,
            display: displayOutput ? 1 : 0,
        }),
        'vec4',
    );
    return material;
}
