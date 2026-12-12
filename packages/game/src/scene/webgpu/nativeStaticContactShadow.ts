import {
    DoubleSide,
    type IUniform,
    type Texture,
    type Vector3,
    type Vector4,
} from 'three';
import {
    attribute,
    cameraProjectionMatrix,
    modelViewMatrix,
    positionGeometry,
    texture,
    uniform,
    varying,
    vec3,
    vec4,
    wgsl,
    wgslFn,
} from 'three/tsl';
import { ConvertNode, MeshBasicNodeMaterial } from 'three/webgpu';
import type { LocalSnowCoverUniforms } from '../../snow/localSnowCover';
import { getNativeLocalSnowCover } from '../../snow/nativeLocalSnowCover';
import {
    contactShadowMultiplyBlending,
    contactShadowSnowFade,
    staticContactShadowEdgeFade,
} from '../contactShadowStyle';

type StaticShadowUniforms = Record<
    'uLift' | 'uSnowCoverage' | 'uStrength' | 'uVergeDepthBias' | 'uVergeReach',
    IUniform<number>
> & {
    uTint: IUniform<Vector3>;
    uVergeMap: IUniform<Texture>;
    uVergeRect: IUniform<Vector4>;
};

const blobLocal = wgslFn(`
fn grediceBlobLocal(rect: vec4f, p: vec3f) -> vec2f {
    return mix(rect.xz, rect.yw, p.xz);
}`);
const blobWorld = wgslFn(`
fn grediceBlobWorld(local: vec2f, transform: vec4f) -> vec2f {
    let c = cos(transform.w);
    let s = sin(transform.w);
    return transform.xz + vec2f(local.x * c + local.y * s, -local.x * s + local.y * c);
}`);
const snowRise = wgslFn(`
fn grediceBlobSnow(config: vec3f, coverage: f32) -> f32 {
    if (coverage <= 0.0 || config.y <= 0.0) { return 0.0; }
    return config.x + clamp(coverage * config.z, 0.0, 1.0) * config.y;
}`);

const hasBit = wgsl(`
fn grediceBlobBit(mask: u32, bit: u32) -> bool { return (mask & bit) != 0u; }
`);
const blobTint = wgslFn(
    `
fn grediceBlobTint(local: vec2f, world: vec2f, shape: vec4f, clip: vec4f,
    params: vec2f, snowHeight: f32, amount: f32, tint: vec3f) -> vec4f {
    let mask = u32(params.y);
    let rx = select(select(0, 1, world.x > clip.y), -1, world.x < clip.x);
    let rz = select(select(0, 1, world.y > clip.w), -1, world.y < clip.z);
    if (rx != 0 || rz != 0) {
        var bit = select(1u, 2u, rx > 0);
        if (rz != 0) {
            if (rx == 0) { bit = select(4u, 8u, rz > 0); }
            else if (rz < 0) { bit = select(16u, 32u, rx > 0); }
            else { bit = select(64u, 128u, rx > 0); }
        }
        if (!grediceBlobBit(mask, bit)) { discard; }
    }
    let spread = shape.w;
    let fade = clamp(spread * ${staticContactShadowEdgeFade.perSpread}, ${staticContactShadowEdgeFade.min}, ${staticContactShadowEdgeFade.max});
    let edge = select(smoothstep(0.0, fade, world.x - clip.x), 1.0, grediceBlobBit(mask, 1u)) *
        select(smoothstep(0.0, fade, clip.y - world.x), 1.0, grediceBlobBit(mask, 2u)) *
        select(smoothstep(0.0, fade, world.y - clip.z), 1.0, grediceBlobBit(mask, 4u)) *
        select(smoothstep(0.0, fade, clip.w - world.y), 1.0, grediceBlobBit(mask, 8u));
    let x = select(abs(local.x) - shape.x, -1000.0, grediceBlobBit(mask, select(256u, 512u, local.x >= 0.0)));
    let z = select(abs(local.y) - shape.y, -1000.0, grediceBlobBit(mask, select(1024u, 2048u, local.y >= 0.0)));
    let q = vec2f(x, z) + shape.z;
    let distance = length(max(q, vec2f(0))) + min(max(q.x, q.y), 0.0) - shape.z;
    let inner = 0.2 * spread;
    let t = clamp((distance + inner) / (spread + inner), 0.0, 1.0);
    let snowFade = mix(1.0, ${contactShadowSnowFade.minScale}, smoothstep(${contactShadowSnowFade.start}, ${contactShadowSnowFade.end}, snowHeight));
    let strength = pow(1.0 - t, 1.4) * params.x * amount * edge * snowFade;
    if (strength <= 0.003) { discard; }
    let multiplier = mix(vec3f(1), tint, clamp(strength, 0.0, 1.0));
    return vec4f(pow((multiplier + 0.055) / 1.055, vec3f(2.4)), 1.0);
}`,
    [hasBit],
);

const blobDepth = wgslFn(
    `
fn grediceBlobDepth(world: vec2f, tex: texture_2d<f32>, rect: vec4f, reach: f32,
    projected: vec2f, projection: mat4x4f, bias: f32, nativeClip: f32) -> f32 {
    let windowDepth = select(projected.x / projected.y * 0.5 + 0.5, projected.x / projected.y, nativeClip > 0.5);
    if (projection[3][3] <= 0.5) { return windowDepth; }
    let cell = floor(world + 0.5);
    let pixel = cell - rect.xy;
    if (any(pixel < vec2f(0)) || any(pixel >= rect.zw)) { return windowDepth; }
    let flags = u32(floor(textureLoad(tex, vec2i(pixel), 0).r * 255.0 + 0.5));
    let f = world - cell;
    let near = 0.5 - reach;
    let bank = (grediceBlobBit(flags, 1u) && f.x < -near) || (grediceBlobBit(flags, 2u) && f.x > near) ||
        (grediceBlobBit(flags, 4u) && f.y < -near) || (grediceBlobBit(flags, 8u) && f.y > near) ||
        (grediceBlobBit(flags, 16u) && distance(f, vec2f(-0.5, -0.5)) < reach) ||
        (grediceBlobBit(flags, 32u) && distance(f, vec2f(0.5, -0.5)) < reach) ||
        (grediceBlobBit(flags, 64u) && distance(f, vec2f(-0.5, 0.5)) < reach) ||
        (grediceBlobBit(flags, 128u) && distance(f, vec2f(0.5, 0.5)) < reach);
    return windowDepth + select(0.0, projection[2][2] * bias * select(0.5, 1.0, nativeClip > 0.5), bank);
}`,
    [hasBit],
);

function live(value: IUniform<number>) {
    return uniform(value.value).onRenderUpdate(() => value.value);
}

export function createNativeStaticContactShadow(
    u: StaticShadowUniforms,
    localCover: LocalSnowCoverUniforms,
    nativeClip: boolean,
) {
    const material = new MeshBasicNodeMaterial({
        ...contactShadowMultiplyBlending,
        depthTest: true,
        depthWrite: false,
        fog: false,
        forceSinglePass: true,
        name: 'StaticContactShadowNodeMaterial',
        side: DoubleSide,
        toneMapped: false,
        transparent: true,
    });
    const transform = attribute('aTransform', 'vec4');
    const local = new ConvertNode<'vec2'>(
        blobLocal({ rect: attribute('aRect', 'vec4'), p: positionGeometry }),
        'vec2',
    );
    const world = new ConvertNode<'vec2'>(
        blobWorld({ local, transform }),
        'vec2',
    );
    const height = new ConvertNode<'float'>(
        snowRise({
            config: attribute('aSnow', 'vec3'),
            coverage: live(u.uSnowCoverage).max(
                getNativeLocalSnowCover(localCover)(transform.xz),
            ),
        }),
        'float',
    );
    const position = vec3(
        world.x,
        transform.y.add(live(u.uLift)).add(height),
        world.y,
    );
    const projected = cameraProjectionMatrix.mul(
        modelViewMatrix.mul(vec4(position, 1)),
    );
    material.positionNode = position;
    material.fragmentNode = new ConvertNode<'vec4'>(
        blobTint({
            local: varying(local),
            world: varying(world),
            shape: varying(attribute('aShape', 'vec4')),
            clip: varying(attribute('aClip', 'vec4')),
            params: varying(attribute('aParams', 'vec2')),
            snowHeight: varying(height),
            amount: live(u.uStrength),
            tint: uniform(u.uTint.value),
        }),
        'vec4',
    );
    material.depthNode = new ConvertNode<'float'>(
        blobDepth({
            world: varying(world),
            tex: texture(u.uVergeMap.value),
            rect: uniform(u.uVergeRect.value),
            reach: live(u.uVergeReach),
            projected: varying(projected.zw),
            projection: cameraProjectionMatrix,
            bias: live(u.uVergeDepthBias),
            nativeClip: nativeClip ? 1 : 0,
        }),
        'float',
    );
    return Object.assign(material, { uniforms: u });
}
