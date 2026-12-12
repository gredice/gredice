import { Color, Material, MeshStandardMaterial, Vector4 } from 'three';
import {
    color,
    Fn,
    float,
    Loop,
    materialColor,
    materialRoughness,
    mix,
    output,
    positionWorld,
    uniformArray,
    varying,
    vec2,
    vec3,
    vec4,
    wgsl,
    wgslFn,
} from 'three/tsl';
import { ConvertNode, MeshStandardNodeMaterial } from 'three/webgpu';
import {
    type GroundPatchOptions,
    maxWetPatchCount,
    readDryGroundPatchShader,
    readGroundPatchShader,
} from '../../entities/helpers/groundPatchMaterial';
import { getMaterialShaderHooksWithoutCloudShadowAttenuation } from '../cloudShadowAttenuation';
import { unwrapInactiveMaterialShaders } from '../inactiveMaterialShader';
import { nativeFrostSurface } from './nativeFrostSurface';
import type { createOpaquePreviewLighting } from './opaquePreviewLighting';

// The same world-space masks as groundPatchMaterial's GLSL. Three supplies
// the stock PBR lighting, texture sampling, and tone mapping around them.
const groundPatchNoise = wgsl(`
fn grediceGroundPatchHash(p: vec3f) -> f32 {
    return fract(sin(dot(p, vec3f(127.1, 311.7, 74.7))) * 43758.5453123);
}

fn grediceGroundPatchNoise(p: vec3f) -> f32 {
    let i = floor(p);
    let f = fract(p);
    let u = f * f * (3.0 - 2.0 * f);

    let n000 = grediceGroundPatchHash(i + vec3f(0.0, 0.0, 0.0));
    let n100 = grediceGroundPatchHash(i + vec3f(1.0, 0.0, 0.0));
    let n010 = grediceGroundPatchHash(i + vec3f(0.0, 1.0, 0.0));
    let n110 = grediceGroundPatchHash(i + vec3f(1.0, 1.0, 0.0));
    let n001 = grediceGroundPatchHash(i + vec3f(0.0, 0.0, 1.0));
    let n101 = grediceGroundPatchHash(i + vec3f(1.0, 0.0, 1.0));
    let n011 = grediceGroundPatchHash(i + vec3f(0.0, 1.0, 1.0));
    let n111 = grediceGroundPatchHash(i + vec3f(1.0, 1.0, 1.0));

    let nx00 = mix(n000, n100, u.x);
    let nx10 = mix(n010, n110, u.x);
    let nx01 = mix(n001, n101, u.x);
    let nx11 = mix(n011, n111, u.x);
    return mix(mix(nx00, nx10, u.y), mix(nx01, nx11, u.y), u.z);
}

fn grediceGroundPatchFbm(position: vec3f) -> f32 {
    var p = position;
    var value = 0.0;
    var amplitude = 0.5;
    for (var i = 0; i < 4; i++) {
        value += grediceGroundPatchNoise(p) * amplitude;
        p = p * 2.03 + vec3f(13.7, 19.1, 7.3);
        amplitude *= 0.5;
    }
    return value;
}

fn grediceGroundPatchLayer(p: vec3f, scale: f32, threshold: f32, edge: f32, seed: f32) -> f32 {
    let warp = vec2f(
        grediceGroundPatchFbm(p * vec3f(scale * 0.34, 0.08, scale * 0.42) + vec3f(seed, 1.7, seed * 1.9)),
        grediceGroundPatchFbm(p * vec3f(scale * 0.4, 0.08, scale * 0.32) + vec3f(seed * 2.3, 4.1, seed))
    ) - 0.5;
    let warpedP = p + vec3f(warp.x * 2.8, 0.0, warp.y * 2.8);
    let largeNoise = grediceGroundPatchFbm(
        warpedP * vec3f(scale, 0.1, scale * 0.92) + vec3f(seed * 0.7, 2.0, seed * 1.3)
    );
    // The four octaves sum to at most 15/16. As in the WebGL shader,
    // even 1 for the mid layer can rule out a nonzero mask.
    const largeWeight = 0.76;
    const midWeight = 0.24;
    if (largeNoise * largeWeight + midWeight < threshold) {
        return 0.0;
    }
    let midNoise = grediceGroundPatchFbm(
        warpedP * vec3f(scale * 1.75, 0.12, scale * 1.55) + vec3f(seed * 1.6, 5.0, seed * 0.4)
    );
    return smoothstep(threshold, threshold + edge, largeNoise * largeWeight + midNoise * midWeight);
}
`);

const groundPatchMasks = wgslFn(
    `fn grediceGroundPatchMasks(p: vec3f, mode: f32) -> vec2f {
    if (mode < 0.5) {
        let flow = vec2f(
            grediceGroundPatchFbm(p * vec3f(0.34, 0.1, 0.34) + vec3f(4.2, 1.7, 0.0)),
            grediceGroundPatchFbm(p * vec3f(0.32, 0.1, 0.38) + vec3f(12.7, 3.4, 8.1))
        ) - 0.5;
        let grassUv = p.xz + flow * 0.72;
        let grassP = vec3f(grassUv.x, p.y, grassUv.y);
        let largeLightMask = grediceGroundPatchLayer(grassP + vec3f(1.7, 0.0, 4.3), 0.34, 0.62, 0.04, 3.0);
        let midLightMask = grediceGroundPatchLayer(grassP + vec3f(7.4, 0.0, 2.1), 0.5, 0.65, 0.04, 11.0);
        let lightMask = max(largeLightMask * 0.82, midLightMask * 0.58);
        let largeDarkMask = grediceGroundPatchLayer(grassP + vec3f(5.6, 0.0, 8.2), 0.38, 0.65, 0.04, 23.0);
        let midDarkMask = grediceGroundPatchLayer(grassP + vec3f(10.1, 0.0, 3.8), 0.54, 0.68, 0.04, 31.0);
        let darkMask = max(largeDarkMask * 0.62, midDarkMask * 0.44);
        return vec2f(lightMask, darkMask * (1.0 - lightMask * 0.82));
    }

    if (mode < 1.5) {
        let warp = grediceGroundPatchFbm(p * vec3f(0.62, 0.12, 0.78) + vec3f(3.1, 0.0, 9.4)) * 2.0 - 1.0;
        let strips = sin(p.z * 7.2 + p.x * 1.05 + p.y * 0.25 + warp * 1.6);
        let stripMask = smoothstep(0.86, 0.985, strips * 0.5 + 0.5);
        if (stripMask == 0.0) {
            return vec2f(0.0);
        }
        let continuityBreak = smoothstep(0.36, 0.82, grediceGroundPatchFbm(p * vec3f(0.74, 0.08, 1.1) + vec3f(8.0, 4.0, 1.3)));
        return vec2f(stripMask * continuityBreak, 0.0);
    }

    if (mode < 2.5) {
        let lightPebbles = grediceGroundPatchFbm(p * vec3f(8.4, 2.2, 8.4) + vec3f(5.7, 2.1, 3.0));
        let lightBreakup = grediceGroundPatchFbm(p * vec3f(14.0, 3.4, 14.0) + vec3f(1.2, 4.6, 8.0));
        let lightMask = smoothstep(0.58, 0.82, lightPebbles) * smoothstep(0.5, 0.84, lightBreakup);
        let darkDirt = grediceGroundPatchFbm(p * vec3f(5.8, 1.7, 5.8) + vec3f(8.7, 3.6, 2.4));
        let darkSpecks = grediceGroundPatchFbm(p * vec3f(12.0, 3.0, 12.0) + vec3f(2.6, 8.1, 4.0));
        let darkMask = smoothstep(0.52, 0.76, darkDirt) * smoothstep(0.34, 0.78, darkSpecks);
        return vec2f(lightMask, darkMask * (1.0 - lightMask * 0.42));
    }

    if (mode < 3.5) {
        let flow = vec2f(
            grediceGroundPatchFbm(p * vec3f(1.1, 0.16, 1.3) + vec3f(2.2, 0.0, 6.4)),
            grediceGroundPatchFbm(p * vec3f(1.24, 0.16, 1.04) + vec3f(8.1, 3.0, 1.7))
        ) - 0.5;
        let soilP = p + vec3f(flow.x * 0.22, 0.0, flow.y * 0.22);
        let warmGranules = grediceGroundPatchFbm(soilP * vec3f(8.0, 2.0, 8.0) + vec3f(4.6, 1.3, 9.2));
        let paleDust = grediceGroundPatchFbm(soilP * vec3f(16.0, 3.0, 16.0) + vec3f(1.8, 5.6, 2.7));
        let darkGrain = grediceGroundPatchFbm(soilP * vec3f(11.0, 2.5, 11.0) + vec3f(7.8, 3.3, 5.1));
        let dryClods = grediceGroundPatchFbm(soilP * vec3f(3.4, 0.9, 3.4) + vec3f(6.0, 0.0, 12.0));
        let lightMask = smoothstep(0.58, 0.86, warmGranules) * 0.44 + smoothstep(0.72, 0.96, paleDust) * 0.36;
        let darkMask = smoothstep(0.46, 0.76, dryClods) * 0.28 + smoothstep(0.66, 0.9, darkGrain) * 0.3;
        return clamp(vec2f(lightMask, darkMask * (1.0 - lightMask * 0.36)), vec2f(0.0), vec2f(1.0));
    }

    let snowFlow = vec2f(
        grediceGroundPatchFbm(p * vec3f(0.54, 0.14, 0.62) + vec3f(6.4, 2.0, 11.3)),
        grediceGroundPatchFbm(p * vec3f(0.62, 0.14, 0.54) + vec3f(2.8, 5.4, 1.8))
    ) - 0.5;
    let snowP = p + vec3f(snowFlow.x, 0.0, snowFlow.y);
    let drift = sin(snowP.x * 3.0 + snowP.z * 2.1 + p.y * 0.25);
    let driftBreakup = smoothstep(0.16, 0.66, grediceGroundPatchFbm(snowP * vec3f(1.12, 0.16, 1.12) + vec3f(9.6, 0.0, 1.2)));
    let brightMask = smoothstep(0.72, 0.94, drift * 0.5 + 0.5) * driftBreakup;
    let blueDriftMask = smoothstep(0.4, 0.72, drift * 0.5 + 0.5) * driftBreakup;
    let blueIslandMask = smoothstep(0.38, 0.66, grediceGroundPatchFbm(snowP * vec3f(1.72, 0.22, 1.72) + vec3f(2.3, 7.0, 4.8)));
    let shadowMask = max(blueDriftMask, blueIslandMask * 0.9);
    return vec2f(brightMask * (1.0 - shadowMask * 0.45), shadowMask);
}`,
    [groundPatchNoise],
);

const applyGroundPatchMasks = wgslFn(`
fn grediceApplyGroundPatchMasks(
    base: vec3f,
    masks: vec2f,
    lightColor: vec3f,
    darkColor: vec3f,
    lightStrength: f32,
    darkStrength: f32
) -> vec4f {
    let lightened = mix(base, lightColor, masks.x * lightStrength);
    return vec4f(mix(lightened, darkColor, masks.y * darkStrength), 1.0);
}
`);

/** Resolve only the material families covered by the fixed-time dry preview.
 * The WebGPU projection supplies its lighting model and owns the resulting node
 * materials. The WebGL control uses the same eligibility test, then draws the
 * authored materials. Source geometry and textures remain borrowed. */
export function createOpaquePreviewMaterial(
    source: Material,
    lighting?: ReturnType<typeof createOpaquePreviewLighting>,
) {
    if (
        !(source instanceof MeshStandardMaterial) ||
        source.type !== 'MeshStandardMaterial' ||
        source.transparent ||
        source.alphaTest > 0 ||
        source.alphaHash
    ) {
        return undefined;
    }
    const sourceHooks =
        getMaterialShaderHooksWithoutCloudShadowAttenuation(source);
    const cloudStrength: unknown =
        sourceHooks.cloudShadowUniforms?.strength?.value;
    if (
        sourceHooks.cloudShadowUniforms &&
        !(typeof cloudStrength === 'number' && cloudStrength <= 0.001)
    ) {
        return undefined;
    }
    const hooks = unwrapInactiveMaterialShaders(sourceHooks);
    if (
        hooks.onBeforeCompile === Material.prototype.onBeforeCompile &&
        hooks.customProgramCacheKey === Material.prototype.customProgramCacheKey
    ) {
        return lighting?.createMaterial(source) ?? source;
    }
    const ground = readDryGroundPatchShader(hooks);
    if (!ground || source.vertexColors) return undefined;

    const material =
        lighting?.createMaterial(source) ?? new MeshStandardNodeMaterial();
    if (!lighting) MeshStandardMaterial.prototype.copy.call(material, source);
    material.colorNode = createGroundPatchColorNode(ground);
    return material;
}

function createGroundPatchColorNode({
    preset,
    vertexPattern,
}: NonNullable<ReturnType<typeof readGroundPatchShader>>) {
    const groundMasks = groundPatchMasks({
        p: positionWorld,
        mode: preset.mode,
    });
    const patched = applyGroundPatchMasks({
        base: materialColor,
        masks: vertexPattern ? varying(groundMasks) : groundMasks,
        lightColor: color(new Color(preset.lightColor)),
        darkColor: color(new Color(preset.darkColor)),
        lightStrength: preset.lightStrength,
        darkStrength: preset.darkStrength,
    });
    return new ConvertNode<'vec4'>(patched, 'vec4');
}

const groundWetMottle = wgslFn(
    `
fn grediceGroundWetMottle(world: vec3f, index: f32, footprint: f32) -> f32 {
    if (footprint == 0.0) {
        return 0.0;
    }
    return 0.74 + grediceGroundPatchFbm(world * vec3f(9.0, 1.7, 9.0) + vec3f(index * 2.9, 4.2, 7.3)) * 0.26;
}`,
    [groundPatchNoise],
);

function createGroundWetNode(
    wetPatches: NonNullable<GroundPatchOptions['wetPatches']>,
    strength: number,
) {
    const patches = wetPatches.slice(0, maxWetPatchCount);
    const footprints = uniformArray<'vec4'>(
        patches.map((patch) => new Vector4(...patch.center, ...patch.halfSize)),
        'vec4',
    );
    const weight = uniformArray<'float'>(
        patches.map((patch) => patch.strength ?? 1),
        'float',
    );
    return new ConvertNode<'vec2'>(
        Fn(() => {
            const tint = float(0).toVar();
            const coverage = float(0).toVar();
            Loop(patches.length, ({ i }) => {
                const box = new ConvertNode<'vec4'>(
                    footprints.element(i),
                    'vec4',
                );
                const normalized = positionWorld.xz
                    .sub(box.xy)
                    .abs()
                    .div(box.zw.max(0.001));
                const footprint = normalized.x
                    .max(normalized.y)
                    .smoothstep(0.58, 1)
                    .oneMinus();
                const amount = float(weight.element(i));
                const mottled = new ConvertNode<'float'>(
                    groundWetMottle({
                        world: positionWorld,
                        index: float(i),
                        footprint,
                    }),
                    'float',
                );
                tint.assign(tint.max(footprint.mul(mottled).mul(amount)));
                coverage.assign(
                    coverage.max(footprint.mul(amount.step(0.001))),
                );
            });
            return vec2(tint.mul(strength).clamp(0, 1), coverage);
        })(),
        'vec2',
    );
}

export function createNativeGroundPatchMaterial(source: Material) {
    if (!(source instanceof MeshStandardMaterial)) return undefined;
    const hooks = getMaterialShaderHooksWithoutCloudShadowAttenuation(source);
    const ground = readGroundPatchShader(unwrapInactiveMaterialShaders(hooks));
    if (!ground) return undefined;
    const material = new MeshStandardNodeMaterial();
    MeshStandardMaterial.prototype.copy.call(material, source);
    const { frost, wetPatches, wetColor, wetStrength } = ground.options;
    const patch = createGroundPatchColorNode(ground);
    const wet = wetPatches?.length
        ? createGroundWetNode(wetPatches, wetStrength ?? 0.92)
        : vec2(0);
    const base = wetPatches?.length
        ? mix(patch.rgb, color(new Color(wetColor ?? '#2f241d')), wet.x)
        : patch.rgb;
    if (frost) {
        const rime = nativeFrostSurface(frost, base, wet.y);
        material.colorNode = vec4(rime.base, patch.a);
        material.roughnessNode = materialRoughness.mix(0.85, rime.matte);
        material.outputNode = vec4(
            mix(output.rgb, vec3(1.15, 1.25, 1.4), rime.shine),
            output.a,
        );
    } else {
        material.colorNode = vec4(base, patch.a);
    }
    return material;
}
