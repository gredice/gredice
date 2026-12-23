import { DoubleSide } from 'three';
import {
    attribute,
    cameraProjectionMatrix,
    cameraViewMatrix,
    positionGeometry,
    uniform,
    varying,
    vec2,
    vec4,
    wgslFn,
} from 'three/tsl';
import { ConvertNode, MeshBasicNodeMaterial } from 'three/webgpu';
import type { WindSwooshUniforms } from './windSwooshMesh';

const swooshColor = wgslFn(`
fn grediceSwooshColor(along: f32, progress: f32, reduced: f32, amount: f32, tint: vec3f) -> vec4f {
    let head = progress * 1.6;
    let tail = head - 0.62;
    let trace = smoothstep(tail, tail + 0.16, along) * (1.0 - smoothstep(head - 0.06, head, along));
    let alpha = mix(trace, sin(3.14159265 * clamp(progress, 0.0, 1.0)), reduced) * amount * 0.92;
    if (alpha < 0.004) { discard; }
    return vec4f(tint, alpha);
}`);

export function createNativeWindSwoosh(uniforms: WindSwooshUniforms) {
    const material = new MeshBasicNodeMaterial({
        name: 'Weather:WindSwooshNodeMaterial',
        transparent: true,
        depthWrite: false,
        depthTest: false,
        side: DoubleSide,
        fog: false,
        toneMapped: false,
    });
    const live = (value: { value: number }) =>
        uniform(value.value).onRenderUpdate(() => value.value);
    const place = attribute('aPlace', 'vec4');
    const progress = live(uniforms.uTime)
        .sub(place.w)
        .div(live(uniforms.uLife).max(0.001));
    const flip = live(uniforms.uFlip);
    const x = place.x.add(flip.mul(live(uniforms.uTravel)).mul(progress));
    const world = uniform(uniforms.uCenter.value)
        .add(uniform(uniforms.uAxisRight.value).mul(x))
        .add(uniform(uniforms.uAxisUp.value).mul(place.y));
    const offset = vec2(positionGeometry.x.mul(flip), positionGeometry.y).mul(
        place.z,
    );
    material.vertexNode = cameraProjectionMatrix.mul(
        cameraViewMatrix.mul(vec4(world, 1)).add(vec4(offset, 0, 0)),
    );
    material.fragmentNode = new ConvertNode<'vec4'>(
        swooshColor({
            along: varying(attribute('aAlong', 'float')),
            progress: varying(progress),
            reduced: live(uniforms.uReduced),
            amount: live(uniforms.uAmount),
            tint: uniform(uniforms.uColor.value),
        }),
        'vec4',
    );
    return Object.assign(material, { uniforms });
}
