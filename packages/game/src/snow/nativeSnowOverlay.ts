import type { Color, IUniform, Vector2, Vector3 } from 'three';
import {
    attribute,
    mat4,
    modelWorldMatrix,
    normalGeometry,
    normalWorldGeometry,
    output,
    positionGeometry,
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
    uBoundsMin: IUniform<Vector3>;
    uBoundsMax: IUniform<Vector3>;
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
fn grediceSnowShape(world: vec3f, normal: vec3f, objectMatrix: mat4x4f,
    noisePoint: vec3f, bakedDepth: f32, baked: f32, boundsMin: vec3f, boundsMax: vec3f,
    slopeRange: vec3f, parameters: vec4f) -> vec4f {
    let basis = mat3x3f(objectMatrix[0].xyz, objectMatrix[1].xyz, objectMatrix[2].xyz);
    let normalY = normalize(basis * normal).y;
    let slope = pow(clamp(normalY, 0.0, 1.0), parameters.y);
    let slopeCoverage = mix(slope, slopeRange.z * smoothstep(slopeRange.x, slopeRange.y, normalY), slopeRange.z);
    let noise = grediceSnowNoise(noisePoint * parameters.z);
    let baseThickness = parameters.x * (1.0 + noise * parameters.w);
    let center = objectMatrix * vec4f(0.5 * (boundsMax + boundsMin), 1.0);
    let halfSize = 0.5 * (boundsMax - boundsMin);
    let worldTop = center.y + dot(abs(vec3f(basis[0].y, basis[1].y, basis[2].y)), halfSize);
    let distanceFromTop = select(max(worldTop - world.y, 0.0), bakedDepth, baked > 0.5);
    let side = (1.0 - smoothstep(0.4, 0.85, normalY)) * (1.0 - slopeRange.z);
    let sideDepth = mix(distanceFromTop, 0.0, side);
    let band = clamp(1.0 - sideDepth / max(baseThickness, 0.0001), 0.0, 1.0);
    return vec4f(noise, mix(slopeCoverage, band, side), sideDepth, side);
}`,
    [snowNoise],
);

const snowPosition = wgslFn(`
fn grediceSnowLift(p: vec3f, normal: vec3f, instance: mat4x4f, matrix: mat4x4f,
    shape: vec4f, thickness: f32, amount: f32, layer: f32, settle: vec2f,
    terrainThickness: f32) -> vec3f {
    let up = normalize(vec3f(matrix[0].y, matrix[1].y, matrix[2].y));
    if (terrainThickness > 0.0) {
        let depth = terrainThickness * amount + 0.003 * smoothstep(0.001, 0.04, amount);
        return (instance * vec4f(p + up * depth * layer, 1.0)).xyz;
    }
    let dir = normalize(mix(normalize(normal), up, shape.w));
    let sideLift = clamp(thickness - shape.z, 0.0, thickness);
    var lift = mix(thickness, sideLift, shape.w) * clamp(layer, 0.0, 1.0);
    if (settle.y > 0.00001) {
        lift *= smoothstep(mix(settle.x, settle.y, ${snowCoverRules.settleThicknessFrom.toFixed(3)}), settle.y, amount);
    }
    return (instance * vec4f(p + dir * lift, 1.0)).xyz;
}`);

const snowColor = wgslFn(`
fn grediceSnowSurfaceColor(shape: vec4f, thickness: f32, amount: f32, influence: f32,
    tint: vec3f, blend: f32, settle: vec2f) -> vec4f {
    var cover = clamp(amount * shape.y, 0.0, 1.0);
    var coverage = clamp(cover + shape.x * influence, 0.0, 1.0);
    if (shape.w > 0.001 && thickness > 0.0001) {
        let normalizedSide = clamp((thickness - shape.z) / thickness, 0.0, 1.0);
        let share = mix(1.0, normalizedSide, clamp(shape.w, 0.0, 1.0));
        cover *= share;
        coverage *= share;
    }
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
        polygonOffset: true,
        polygonOffsetFactor: 1,
        polygonOffsetUnits: 1,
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
    const shape = new ConvertNode<'vec4'>(
        snowShape({
            world,
            normal: normalGeometry,
            objectMatrix: worldMatrix,
            noisePoint: bakedTileSpace
                ? attribute('snowTilePosition', 'vec3')
                : positionGeometry,
            bakedDepth: bakedTileSpace
                ? attribute('snowTileDistanceFromTop', 'float')
                : 0,
            baked: bakedTileSpace ? 1 : 0,
            boundsMin: uniform(u.uBoundsMin.value),
            boundsMax: uniform(u.uBoundsMax.value),
            slopeRange: uniform(u.uSlopeRange.value),
            parameters: vec4(
                live(u.uMaxThickness),
                live(u.uSlopeExponent),
                live(u.uNoiseScale),
                live(u.uNoiseAmplitude),
            ),
        }),
        'vec4',
    ).toVar();
    const amount = snowAmount(world.xz);
    const thickness = amount
        .mul(shape.y)
        .clamp(0, 1)
        .mul(live(u.uMaxThickness))
        .mul(shape.x.mul(live(u.uNoiseAmplitude)).add(1));
    material.positionNode = new ConvertNode<'vec3'>(
        snowPosition({
            p: positionGeometry,
            normal: normalGeometry,
            instance,
            matrix: worldMatrix,
            shape,
            thickness,
            amount,
            layer: attribute('aSnowLayer', 'float'),
            settle: uniform(u.uSnowSettle.value),
            terrainThickness: terrainOverlay
                ? uniform(u.uMaxThickness.value)
                : 0,
        }),
        'vec3',
    );
    const color = new ConvertNode<'vec4'>(
        snowColor({
            shape: varying(shape),
            thickness: varying(thickness),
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
    material.outputNode = vec4(
        nativeGardenSnowLight(normalWorldGeometry, tintedSnow),
        output.a,
    );
    return Object.assign(material, { uniforms: u });
}
