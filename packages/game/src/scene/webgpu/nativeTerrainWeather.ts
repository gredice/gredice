import {
    Color,
    InstancedMesh,
    type IUniform,
    MeshStandardMaterial,
    Vector2,
} from 'three';
import {
    attribute,
    Fn,
    mat4,
    materialColor,
    materialMetalness,
    materialRoughness,
    mix,
    modelWorldMatrix,
    normalGeometry,
    normalWorldGeometry,
    output,
    positionGeometry,
    positionWorld,
    uniform,
    varying,
    vec2,
    vec3,
    vec4,
    wgsl,
    wgslFn,
} from 'three/tsl';
import {
    ConvertNode,
    MeshStandardNodeMaterial,
    type Node,
    ReferenceAttributeNode,
} from 'three/webgpu';
import {
    getRainWetSheenColorUniform,
    rainWetLook,
} from '../../rain/rainWetSheen';
import { localSnowCoverStyle } from '../../snow/localSnowCover';
import { getNativeLocalSnowCover } from '../../snow/nativeLocalSnowCover';
import { snowCoverRules } from '../../snow/snowCoverRules';
import type { WeatherSurfaceMaterialOptions } from '../weatherSurfaceMaterial';
import { nativeFrostSurface } from './nativeFrostSurface';
import { nativeGardenSnowLight } from './nativeGardenLighting';
import { createOpaquePreviewMaterial } from './opaquePreviewMaterials';

const referenceMatrix = Fn((builder) =>
    builder.object instanceof InstancedMesh
        ? new ConvertNode<'mat4'>(
              new ReferenceAttributeNode('instanceMatrix', 'mat4'),
              'mat4',
          )
        : mat4(),
);

const terrainSnow = wgslFn(`
fn grediceTerrainSnow(normal: vec3f, matrix: mat4x4f, amount: f32, topDistance: f32,
    thickness: f32, slope: f32, verticalTop: f32) -> vec4f {
    let model = mat3x3f(matrix[0].xyz, matrix[1].xyz, matrix[2].xyz);
    let alignment = clamp(normalize(model * normal).y, 0.0, 1.0);
    let onTop = verticalTop > 0.5 && alignment > 0.5;
    let side = select(1.0 - smoothstep(0.4, 0.85, alignment), 0.0, onTop);
    let depth = mix(topDistance, 0.0, side);
    let band = clamp(1.0 - depth / max(thickness, 0.0001), 0.0, 1.0);
    let shape = select(mix(pow(alignment, slope), band, side), 1.0, onTop);
    let cover = clamp(amount * shape, 0.0, 1.0);
    return vec4f(shape, depth, side, cover * thickness);
}`);
const terrainLift = wgslFn(`
fn grediceTerrainLift(p: vec3f, normal: vec3f, matrix: mat4x4f, instance: mat4x4f, snow: vec4f,
    amount: f32, layer: f32, lift: f32, verticalTop: f32) -> vec3f {
    let up = normalize(vec3f(matrix[0].y, matrix[1].y, matrix[2].y));
    let onTop = verticalTop > 0.5 && normalize(mat3x3f(matrix[0].xyz, matrix[1].xyz, matrix[2].xyz) * normal).y > 0.5;
    let direction = normalize(mix(normal, up, select(snow.z, 1.0, onTop)));
    let sideDisplacement = clamp(snow.w - snow.y, 0.0, snow.w);
    let displacement = (mix(snow.w, sideDisplacement, snow.z) + lift * smoothstep(0.001, 0.04, amount * snow.x)) * clamp(layer, 0.0, 1.0);
    return (instance * vec4f(p + direction * displacement, 1)).xyz;
}`);
const snowNoise = wgsl(`
fn grediceTerrainSnowHash(p: vec2f) -> f32 { return fract(sin(dot(p, vec2f(12.9898, 78.233))) * 43758.5453); }
fn grediceTerrainSnowNoise(p: vec2f) -> f32 {
    let i = floor(p);
    let f = fract(p);
    let u = f * f * (3.0 - 2.0 * f);
    return mix(mix(grediceTerrainSnowHash(i), grediceTerrainSnowHash(i + vec2f(1, 0)), u.x),
        mix(grediceTerrainSnowHash(i + vec2f(0, 1)), grediceTerrainSnowHash(i + vec2f(1, 1)), u.x), u.y) * 2.0 - 1.0;
}`);
const snowCoverage = wgslFn(
    `
fn grediceTerrainSnowCover(snow: vec4f, surface: f32, world: vec2f, normalY: f32,
    amounts: vec3f, noise: vec3f, settle: vec2f) -> vec2f {
    let depth = max(amounts.x, amounts.y);
    let cover = clamp(depth * snow.x, 0.0, 1.0);
    var coverage = cover;
    if (cover + noise.y > 0.05 && (snow.z > 0.001 || cover - noise.y < 0.85)) {
        coverage = clamp(cover + grediceTerrainSnowNoise(world * noise.x) * noise.y, 0.0, 1.0);
    }
    if (snow.z > 0.001 && snow.w > 0.0001) {
        coverage *= mix(1.0, clamp((snow.w - snow.y) / snow.w, 0.0, 1.0), clamp(snow.z, 0.0, 1.0));
    }
    let strength = smoothstep(0.05, 0.85, coverage);
    let dusting = amounts.y < ${localSnowCoverStyle.thinBelow} && (amounts.y > amounts.x || noise.z < 0.5);
    let lying = smoothstep(${snowCoverRules.lyingSlope[0]}, ${snowCoverRules.lyingSlope[1]}, normalY);
    if (dusting) {
        let up = max(max(lying, step(0.5, surface)), clamp(snow.x, 0.0, 1.0));
        let local = smoothstep(${snowCoverRules.ramp[0]}, ${snowCoverRules.ramp[1]}, amounts.y * up);
        let sparse = smoothstep(${snowCoverRules.ramp[0]}, ${snowCoverRules.ramp[1]}, amounts.z * up) *
            clamp((amounts.z - settle.x) / max(settle.y - settle.x, 0.0001), 0.0, 1.0);
        return vec2f(max(local, sparse), strength);
    }
    if (depth <= 0.001) { return vec2f(0.0, strength); }
    // Full cover keeps the dusting on a rim it is not yet deep enough to fold over.
    let rim = smoothstep(${snowCoverRules.ramp[0]}, ${snowCoverRules.ramp[1]}, depth * lying);
    return vec2f(select(rim, 1.0, strength >= 0.01 || surface > 0.5), strength);
}`,
    [snowNoise],
);
const wetColor = wgslFn(`
fn grediceTerrainWetColor(base: vec3f, wet: f32) -> vec3f {
    let luma = dot(base, vec3f(0.2126, 0.7152, 0.0722));
    return max(vec3f(0), mix(vec3f(luma), base, 1.0 + ${rainWetLook.saturation} * wet));
}`);

function live(value: IUniform<number>) {
    return uniform(value.value).onRenderUpdate(() => value.value);
}

export function createNativeTerrainWeather(
    source: MeshStandardMaterial,
    options: WeatherSurfaceMaterialOptions,
) {
    const dry = createOpaquePreviewMaterial(source);
    const material =
        dry instanceof MeshStandardNodeMaterial
            ? dry
            : new MeshStandardNodeMaterial();
    if (material !== dry)
        MeshStandardMaterial.prototype.copy.call(material, source);
    material.name = `${source.name || source.type}:TerrainWeatherNodeMaterial`;
    const albedo = new ConvertNode<'vec4'>(
        material.colorNode ?? materialColor,
        'vec4',
    );
    let cover: Node<'vec2'> = vec2(0);
    if (options.snow.enabled) {
        const snow = options.snow;
        const instance = new ConvertNode<'mat4'>(referenceMatrix(), 'mat4');
        const worldMatrix = modelWorldMatrix.mul(instance);
        const world = worldMatrix.mul(vec4(positionGeometry, 1)).xyz;
        const amount = live(snow.amountUniform);
        const weather = snow.weather !== false;
        const weatherAmount = amount.mul(weather ? 1 : 0);
        const sparse = amount.mul(weather ? 0 : 1);
        const settle = new Vector2(...(snow.settleRange ?? [-1, 0]));
        const settledDepth = snow.settleRange
            ? sparse.mul(
                  sparse.smoothstep(
                      settle.x +
                          (settle.y - settle.x) *
                              snowCoverRules.settleThicknessFrom,
                      settle.y,
                  ),
              )
            : sparse;
        const local = snow.localCover;
        const coverNode = local
            ? getNativeLocalSnowCover(local.uniforms)
            : null;
        const vertexLocal =
            coverNode && local
                ? coverNode(world.xz).mul(local.multiplier).clamp(0, 1)
                : uniform(0);
        const depth = weatherAmount.max(settledDepth).max(vertexLocal);
        const shape = new ConvertNode<'vec4'>(
            terrainSnow({
                normal: normalGeometry,
                matrix: worldMatrix,
                amount: depth,
                topDistance: attribute('aSnowTopDistance', 'float'),
                thickness: snow.maxThickness,
                slope: snow.slopeExponent,
                verticalTop: snow.verticalTop ? 1 : 0,
            }),
            'vec4',
        );
        material.positionNode = new ConvertNode<'vec3'>(
            terrainLift({
                p: positionGeometry,
                normal: normalGeometry,
                matrix: worldMatrix,
                instance,
                snow: shape,
                amount: depth,
                layer: attribute('aSnowLayer', 'float'),
                lift: snow.lift,
                verticalTop: snow.verticalTop ? 1 : 0,
            }),
            'vec3',
        );
        const fragmentLocal =
            coverNode && local
                ? coverNode(positionWorld.xz).mul(local.multiplier).clamp(0, 1)
                : uniform(0);
        const snowShare = new ConvertNode<'vec2'>(
            snowCoverage({
                snow: varying(shape),
                surface: varying(attribute('aWeatherSurface', 'float')),
                world: positionWorld.xz,
                normalY: normalWorldGeometry.y,
                amounts: vec3(weatherAmount, fragmentLocal, sparse),
                noise: vec3(
                    snow.noiseScale,
                    snow.noiseInfluence,
                    weather ? 1 : 0,
                ),
                settle: uniform(settle),
            }),
            'vec2',
        );
        cover = snowShare;
        const snowAlbedo = new ConvertNode<'vec3'>(
            uniform(new Color(snow.color)).mul(snowShare.y.mul(0.15).add(0.85)),
            'vec3',
        );
        const normal = mix(
            normalWorldGeometry,
            vec3(0, 1, 0),
            normalWorldGeometry.y.smoothstep(0.35, 0.8),
        ).normalize();
        const snowLit = nativeGardenSnowLight(
            normal,
            snow.terrainTint
                ? snowAlbedo.mul(varying(attribute('aSnowTerrainTint', 'vec3')))
                : snowAlbedo,
        );
        material.outputNode = vec4(
            mix(output.rgb, snowLit, snowShare.x),
            output.a,
        );
        material.metalnessNode = materialMetalness.mul(snowShare.y.oneMinus());
    }
    if (options.rain.enabled) {
        const wet = live(options.rain.wetnessUniform)
            .mul(cover.x.oneMinus())
            .clamp(0, 1);
        const richer = new ConvertNode<'vec3'>(
            wetColor({ base: albedo.rgb, wet }),
            'vec3',
        );
        let roughness = materialRoughness
            .mix(0.92, cover.y)
            .mix(rainWetLook.roughness, wet);
        const frost = options.frost
            ? nativeFrostSurface(options.frost, richer, wet)
            : null;
        if (frost) {
            roughness = roughness.mix(0.85, frost.matte);
            const base = new ConvertNode<'vec4'>(
                material.outputNode ?? output,
                'vec4',
            );
            material.outputNode = vec4(
                mix(base.rgb, vec3(1.15, 1.25, 1.4), frost.shine),
                base.a,
            );
        }
        material.colorNode = vec4(frost?.base ?? richer, albedo.a);
        material.roughnessNode = roughness;
        material.emissiveNode = uniform(getRainWetSheenColorUniform().value)
            .mul(rainWetLook.sheen)
            .mul(wet)
            .mul(normalWorldGeometry.y.smoothstep(0.5, 1));
    } else {
        material.colorNode = albedo;
        material.roughnessNode = materialRoughness.mix(0.92, cover.y);
    }
    return material;
}
