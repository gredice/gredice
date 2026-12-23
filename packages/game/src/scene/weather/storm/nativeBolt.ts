import {
    normalViewGeometry,
    positionGeometry,
    uniform,
    varying,
    wgslFn,
} from 'three/tsl';
import { ConvertNode, MeshBasicNodeMaterial } from 'three/webgpu';
import { type BoltUniforms, boltRootFadeShare } from './boltMaterial';
import { boltTuckShare } from './boltPlacement';

const boltColor = wgslFn(`
fn grediceBoltColor(normal: vec3f, height: f32, fromTop: f32, face: vec3f, side: vec3f,
    light: vec3f, opacity: f32, reveal: f32, retract: f32) -> vec4f {
    if (fromTop > reveal || fromTop > 1.0 - retract) { discard; }
    let n = normalize(normal);
    let front = smoothstep(0.35, 0.9, n.z);
    let lightMix = front * 0.55 * smoothstep(-0.4, 1.0, height) +
        0.35 * smoothstep(0.2, 0.9, -n.x + n.y);
    let color = mix(mix(side, face, front), light, lightMix);
    let root = smoothstep(${boltTuckShare.toFixed(3)}, ${(boltTuckShare + boltRootFadeShare).toFixed(3)}, fromTop);
    return vec4f(color, opacity * root);
}`);

export function createNativeBolt(uniforms: BoltUniforms) {
    const material = new MeshBasicNodeMaterial({
        name: 'Weather:LightningBoltNodeMaterial',
        transparent: true,
        depthWrite: false,
        depthTest: true,
        toneMapped: false,
        fog: false,
    });
    const span = uniform(uniforms.uSpan.value);
    const height = varying(positionGeometry.y);
    material.fragmentNode = new ConvertNode<'vec4'>(
        boltColor({
            normal: normalViewGeometry,
            height,
            fromTop: span.y.sub(height).div(span.y.sub(span.x).max(0.0001)),
            face: uniform(uniforms.uFace.value),
            side: uniform(uniforms.uSide.value),
            light: uniform(uniforms.uLight.value),
            opacity: uniform(0).onRenderUpdate(() => uniforms.uOpacity.value),
            reveal: uniform(1).onRenderUpdate(() => uniforms.uReveal.value),
            retract: uniform(0).onRenderUpdate(() => uniforms.uRetract.value),
        }),
        'vec4',
    );
    return Object.assign(material, { uniforms });
}
