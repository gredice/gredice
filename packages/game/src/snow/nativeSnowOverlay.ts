import type { Color, IUniform, Vector2, Vector3 } from 'three';
import {
    attribute,
    cameraWorldMatrix,
    mat4,
    modelWorldMatrix,
    modelWorldMatrixInverse,
    normalGeometry,
    normalWorldGeometry,
    output,
    positionGeometry,
    positionWorld,
    select,
    uniform,
    varying,
    vec4,
    wgsl,
    wgslFn,
} from 'three/tsl';
import {
    ConvertNode,
    MeshLambertNodeMaterial,
    ReferenceAttributeNode,
} from 'three/webgpu';
import { nativeGardenSnowLight } from '../scene/webgpu/nativeGardenLighting';
import type { LocalSnowCoverUniforms } from './localSnowCover';
import { getNativeLocalSnowCover } from './nativeLocalSnowCover';
import { snowCoverRules } from './snowCoverRules';

type SnowUniforms = Record<
    | 'uSnowAmount'
    | 'uSnowWeather'
    | 'uSnowLocalMultiplier'
    | 'uMaxThickness'
    | 'uSlopeExponent'
    | 'uNoiseScale'
    | 'uNoiseAmplitude'
    | 'uNoiseInfluence'
    | 'uSnowBlend',
    IUniform<number>
> & {
    uSnowColor: IUniform<Color>;
    uSlopeRange: IUniform<Vector3>;
    uSnowSettle: IUniform<Vector2>;
};

const snowNoise = wgsl(`
fn grediceSnowHash(p: vec3f) -> f32 {
    return fract(sin(dot(p, vec3f(12.9898, 78.233, 37.719))) * 43758.5453);
}
fn grediceSnowNoise(p: vec3f) -> f32 {
    let i = floor(p);
    let f = fract(p);
    let u = f * f * (3.0 - 2.0 * f);
    let x00 = mix(grediceSnowHash(i), grediceSnowHash(i + vec3f(1, 0, 0)), u.x);
    let x10 = mix(grediceSnowHash(i + vec3f(0, 1, 0)), grediceSnowHash(i + vec3f(1, 1, 0)), u.x);
    let x01 = mix(grediceSnowHash(i + vec3f(0, 0, 1)), grediceSnowHash(i + vec3f(1, 0, 1)), u.x);
    let x11 = mix(grediceSnowHash(i + vec3f(0, 1, 1)), grediceSnowHash(i + vec3f(1, 1, 1)), u.x);
    return mix(mix(x00, x10, u.y), mix(x01, x11, u.y), u.z) * 2.0 - 1.0;
}`);

const snowShape = wgslFn(
    `
fn grediceSnowShape(normal: vec3f, objectMatrix: mat4x4f, noisePoint: vec3f,
    slopeRange: vec3f, slopeExponent: f32, noiseScale: f32, side: f32) -> vec2f {
    let basis = mat3x3f(objectMatrix[0].xyz, objectMatrix[1].xyz, objectMatrix[2].xyz);
    let facingUp = normalize(basis * normal).y;
    let slope = pow(clamp(facingUp, 0.0, 1.0), slopeExponent) *
        smoothstep(${snowCoverRules.lyingSlope[0]}, ${snowCoverRules.lyingSlope[1]}, facingUp);
    let lying = mix(slope, smoothstep(slopeRange.x, slopeRange.y, facingUp), slopeRange.z);
    return vec2f(grediceSnowNoise(noisePoint * noiseScale), mix(lying, 1.0, side));
}`,
    [snowNoise],
);

const snowPosition = wgslFn(`
fn grediceSnowLift(p: vec3f, normal: vec3f, instance: mat4x4f, matrix: mat4x4f,
    thickness: f32, amount: f32, layer: f32, settle: vec2f,
    terrainThickness: f32) -> vec3f {
    if (terrainThickness > 0.0) {
        let up = normalize(vec3f(matrix[0].y, matrix[1].y, matrix[2].y));
        let depth = terrainThickness * amount + 0.003 * smoothstep(0.001, 0.04, amount);
        return (instance * vec4f(p + up * depth * layer, 1.0)).xyz;
    }
    var lift = thickness * clamp(layer, 0.0, 1.0);
    if (settle.y > 0.00001) {
        lift *= smoothstep(mix(settle.x, settle.y, ${snowCoverRules.settleThicknessFrom.toFixed(3)}), settle.y, amount);
    }
    return (instance * vec4f(p + normalize(normal) * lift, 1.0)).xyz;
}`);

const snowColor = wgslFn(`
fn grediceSnowSurfaceColor(shape: vec2f, amount: f32, influence: f32,
    tint: vec3f, blend: f32, settle: vec2f) -> vec4f {
    let cover = clamp(amount * shape.y, 0.0, 1.0);
    let coverage = clamp(cover + shape.x * influence * smoothstep(0.0, 0.1, shape.y), 0.0, 1.0);
    let strength = smoothstep(0.05, 0.85, coverage);
    let alpha = smoothstep(${snowCoverRules.ramp[0]}, ${snowCoverRules.ramp[1]}, cover) *
        clamp((amount - settle.x) / max(settle.y - settle.x, 0.0001), 0.0, 1.0);
    let solid = select(1.0, smoothstep(${snowCoverRules.opaqueFrom.toFixed(3)}, ${(snowCoverRules.opaqueFrom * 1.4).toFixed(3)}, amount), blend > 0.5);
    let snowAlpha = mix(alpha, step(0.01, strength), solid);
    if (snowAlpha < 0.004) { discard; }
    return vec4f(mix(tint * 0.85, tint, strength), select(1.0, snowAlpha, blend > 0.5));
}`);

function live(value: IUniform<number>) {
    return uniform(value.value).onRenderUpdate(() => value.value);
}

export function createNativeSnowOverlay(
    u: SnowUniforms,
    local: LocalSnowCoverUniforms,
    instanced: boolean,
    bakedTileSpace: boolean,
    terrainOverlay: boolean,
) {
    const material = new MeshLambertNodeMaterial({
        depthTest: true,
        depthWrite: true,
        name: 'GardenSnowOverlayNodeMaterial',
        transparent: true,
    });
    const instance = instanced
        ? new ConvertNode<'mat4'>(
              new ReferenceAttributeNode('instanceMatrix', 'mat4'),
              'mat4',
          )
        : mat4();
    const worldMatrix = modelWorldMatrix.mul(instance);
    const world = worldMatrix.mul(vec4(positionGeometry, 1)).xyz;
    const baseAmount = live(u.uSnowAmount).mul(live(u.uSnowWeather));
    const localMultiplier = live(u.uSnowLocalMultiplier);
    const localSnow = getNativeLocalSnowCover(local);
    const snowAmount = (xz: typeof world.xz) =>
        baseAmount.max(localSnow(xz).mul(localMultiplier).clamp(0, 1));
    const skirt = attribute('aSnowSkirt', 'float');
    const shape = new ConvertNode<'vec2'>(
        snowShape({
            normal: normalGeometry,
            objectMatrix: worldMatrix,
            noisePoint: bakedTileSpace
                ? attribute('snowTilePosition', 'vec3')
                : positionGeometry,
            slopeRange: uniform(u.uSlopeRange.value),
            slopeExponent: live(u.uSlopeExponent),
            noiseScale: live(u.uNoiseScale),
            // A terrain tile's side faces out and always reaches its cap.
            side: terrainOverlay ? skirt : 0,
        }),
        'vec2',
    ).toVar();
    const amount = snowAmount(world.xz);
    const thickness = amount
        .mul(shape.y)
        .clamp(0, 1)
        .mul(live(u.uMaxThickness))
        .mul(shape.x.mul(live(u.uNoiseAmplitude)).add(1));
    // Straight toward the garden's orthographic camera, so it moves nothing
    // on screen.
    const towardCamera = modelWorldMatrixInverse.mul(
        cameraWorldMatrix.mul(vec4(0, 0, snowCoverRules.shellDepthBias, 0)),
    ).xyz;
    material.positionNode = new ConvertNode<'vec3'>(
        snowPosition({
            p: positionGeometry,
            normal: normalGeometry,
            instance,
            matrix: worldMatrix,
            thickness,
            amount,
            layer: attribute('aSnowLayer', 'float'),
            settle: uniform(u.uSnowSettle.value),
            terrainThickness: terrainOverlay
                ? uniform(u.uMaxThickness.value)
                : 0,
        }),
        'vec3',
    ).add(towardCamera);
    const color = new ConvertNode<'vec4'>(
        snowColor({
            shape: varying(shape),
            amount: snowAmount(varying(world.xz)),
            influence: live(u.uNoiseInfluence),
            tint: uniform(u.uSnowColor.value),
            blend: live(u.uSnowBlend),
            settle: uniform(u.uSnowSettle.value),
        }),
        'vec4',
    );
    material.colorNode = color;
    const tintedSnow = terrainOverlay
        ? color.rgb.mul(varying(attribute('aSnowTerrainTint', 'vec3')))
        : color.rgb;
    // The side of a slab carries its top's normal, for the cover. Light it as
    // the upright face it is.
    const normal = select(
        varying(skirt).greaterThan(0.5),
        positionWorld.dFdx().cross(positionWorld.dFdy()).normalize(),
        normalWorldGeometry,
    );
    material.outputNode = vec4(
        nativeGardenSnowLight(normal, tintedSnow),
        output.a,
    );
    return Object.assign(material, { uniforms: u });
}
