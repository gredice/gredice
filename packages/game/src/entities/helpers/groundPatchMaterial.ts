import { useMemo } from 'react';
import { Color, Material, MeshStandardMaterial, Vector2 } from 'three';
import {
    bindFrostSurfaceUniforms,
    type FrostSurfaceUniforms,
    frostSurfaceFragment,
    frostSurfaceFragmentPars,
    frostSurfaceRoughnessFragment,
    frostSurfaceSparkleFragment,
} from '../../scene/cold/frostSurfaceShader';
import {
    getGardenMaterialInstalledShaderHookSignature,
    registerGardenMaterialShaderHooks,
} from '../../scene/gardenMaterials';
import type { MaterialShaderHooks } from '../../scene/inactiveMaterialShader';
import { inheritGardenMaterialOrigin } from '../../scene/resources/gardenMaterialOrigins';
import { seasonalRoles } from '../../scene/seasonalRoles';
import { weatherUniformKey } from '../../scene/weatherSurfaceMaterial';
import {
    dryGroundBaseColor,
    dryGroundDarkColor,
    dryGroundLightColor,
} from '../dryGroundPalette';

export type GroundPatchSurface =
    | 'dirt'
    | 'dryDirt'
    | 'grass'
    | 'raisedBedSoil'
    | 'sand'
    | 'snow'
    | 'swampDirt';

export type GroundPatchWetPatch = {
    center: readonly [number, number];
    halfSize: readonly [number, number];
    strength?: number;
};

export type GroundPatchPattern = 'pixel' | 'vertex';

export type GroundPatchOptions = {
    /**
     * Cold-condition frost for ground that is not on the integrated weather
     * material (the raised-bed soil). The integrated ground brings its own.
     */
    frost?: FrostSurfaceUniforms;
    /**
     * Where the patch pattern is worked out. `pixel` (the default) runs it
     * for every pixel. `vertex` runs it once per vertex and blends it across
     * each triangle: for thin pieces that continue a ground top (terrain rim
     * lips and grass verges), whose triangles cover a few pixels each, so
     * the per-pixel pattern cost them several times what it costs the top
     * they continue (GAME_ART.md, "Terrain"). Wet patches need the
     * per-pixel pattern and keep it.
     */
    pattern?: GroundPatchPattern;
    wetColor?: string;
    wetPatches?: readonly GroundPatchWetPatch[];
    wetStrength?: number;
};

type GroundPatchPreset = {
    /**
     * Base colour (albedo) the preset owns. Set for surfaces whose colour
     * lives in code or is shared by several models (sand corners, snow,
     * swamp and dry ground), so every block, ramp and rim lip of the type
     * shows the same colour. Without it the source material keeps its own.
     */
    baseColor?: string;
    darkColor: string;
    darkStrength: number;
    lightColor: string;
    lightStrength: number;
    mode: number;
    /** Roughness the preset owns, alongside `baseColor`. */
    roughness?: number;
};

/**
 * Ground colours as albedo. A sunlit top face shows about 3.2 times its
 * albedo through neutral tone mapping (see GAME_ART.md), and the blue sky
 * fill lifts the blue channel of a top face a little more, so each value is
 * darker and warmer than the colour players see. Measured at midday in the
 * game: sand about #ead196, swamp #b6854a.
 */
export const groundSurfaceColors = {
    /** Warm, pale sand. */
    sand: '#968353',
    /** The winter snow role: clean blue-white, never pure white. */
    snow: seasonalRoles.snow.albedo,
    /** Warm wet earth with a moss tint (#b98025 on a sunlit top face). */
    swampDirt: '#704f23',
} as const;

const groundPatchPresets = {
    grass: {
        darkColor: '#3c6b27',
        darkStrength: 0.24,
        lightColor: '#69a034',
        lightStrength: 0.22,
        mode: 0,
    },
    sand: {
        baseColor: groundSurfaceColors.sand,
        // Soft, lighter ripples.
        darkColor: '#8a7655',
        darkStrength: 0,
        lightColor: '#aa9a70',
        lightStrength: 0.3,
        mode: 1,
        roughness: 0.8,
    },
    dirt: {
        darkColor: '#7a5630',
        darkStrength: 0.2,
        lightColor: '#a27a48',
        lightStrength: 0.25,
        mode: 2,
    },
    dryDirt: {
        baseColor: dryGroundBaseColor,
        darkColor: dryGroundDarkColor,
        darkStrength: 0.16,
        lightColor: dryGroundLightColor,
        lightStrength: 0.2,
        mode: 2,
        roughness: 0.8,
    },
    raisedBedSoil: {
        darkColor: '#4f2c16',
        darkStrength: 0.26,
        lightColor: '#7f5130',
        lightStrength: 0.26,
        mode: 3,
    },
    snow: {
        baseColor: groundSurfaceColors.snow,
        roughness: seasonalRoles.snow.roughness,
        // Pale blue drift shadows (#c2d2f0 on a sunlit face).
        darkColor: '#7b8598',
        darkStrength: 0.3,
        // Bright crests that keep a cool tint (#e2ecfb, saturation 0.1).
        lightColor: '#bec8d7',
        lightStrength: 0.18,
        mode: 4,
    },
    swampDirt: {
        baseColor: groundSurfaceColors.swampDirt,
        // Deeper wet hollows (#9c6030, value 0.62).
        darkColor: '#603e28',
        darkStrength: 0.3,
        // A light moss tint from the spring green role.
        lightColor: seasonalRoles.springGreen.albedo,
        lightStrength: 0.22,
        mode: 2,
        roughness: 0.8,
    },
} satisfies Record<GroundPatchSurface, GroundPatchPreset>;

export const maxWetPatchCount = 48;
const emptyWetPatches: readonly GroundPatchWetPatch[] = [];
const staticGroundPatchShaderHookPairs = new WeakMap<
    Material['onBeforeCompile'],
    Material['customProgramCacheKey']
>();

const groundPatchShaders = new WeakMap<
    Material['onBeforeCompile'],
    {
        cacheKey: Material['customProgramCacheKey'];
        preset: GroundPatchPreset;
        vertexPattern: boolean;
        options: GroundPatchOptions;
    }
>();

/** The authored base pattern for a dry standard material. Callback identity
 * follows stock packet clones and rejects arbitrary shader decorators. */
export function readDryGroundPatchShader(hooks: MaterialShaderHooks) {
    const pattern = readGroundPatchShader(hooks);
    return pattern &&
        !pattern.options.frost &&
        !pattern.options.wetPatches?.length
        ? pattern
        : undefined;
}

export function readGroundPatchShader(hooks: MaterialShaderHooks) {
    const pattern = groundPatchShaders.get(hooks.onBeforeCompile);
    return pattern?.cacheKey === hooks.customProgramCacheKey
        ? pattern
        : undefined;
}

export function hasStaticGroundPatchMaterialShaderHooks({
    customProgramCacheKey,
    onBeforeCompile,
}: Pick<Material, 'customProgramCacheKey' | 'onBeforeCompile'>) {
    return (
        staticGroundPatchShaderHookPairs.get(onBeforeCompile) ===
        customProgramCacheKey
    );
}

const groundPatchVertexParameters = `
varying vec3 vGroundPatchWorldPosition;
`;

const groundPatchWorldPosition = `
vec4 groundPatchWorldPosition = vec4(transformed, 1.0);
#ifdef USE_BATCHING
    groundPatchWorldPosition = batchingMatrix * groundPatchWorldPosition;
#endif
#ifdef USE_INSTANCING
    groundPatchWorldPosition = instanceMatrix * groundPatchWorldPosition;
#endif
groundPatchWorldPosition = modelMatrix * groundPatchWorldPosition;
vGroundPatchWorldPosition = groundPatchWorldPosition.xyz;
`;

const groundPatchWetUniforms = `
uniform float uGroundPatchWetPatchCount;
uniform vec2 uGroundPatchWetPatchCenters[${maxWetPatchCount}];
uniform vec2 uGroundPatchWetPatchHalfSizes[${maxWetPatchCount}];
uniform float uGroundPatchWetPatchStrengths[${maxWetPatchCount}];
uniform vec3 uGroundPatchWetColor;
uniform float uGroundPatchWetStrength;
`;

/** Value noise shared by the patch pattern and the wet patches. */
const groundPatchNoiseFunctions = `
float groundPatchHash(vec3 p) {
    return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453123);
}

float groundPatchNoise(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    vec3 u = f * f * (3.0 - 2.0 * f);

    float n000 = groundPatchHash(i + vec3(0.0, 0.0, 0.0));
    float n100 = groundPatchHash(i + vec3(1.0, 0.0, 0.0));
    float n010 = groundPatchHash(i + vec3(0.0, 1.0, 0.0));
    float n110 = groundPatchHash(i + vec3(1.0, 1.0, 0.0));
    float n001 = groundPatchHash(i + vec3(0.0, 0.0, 1.0));
    float n101 = groundPatchHash(i + vec3(1.0, 0.0, 1.0));
    float n011 = groundPatchHash(i + vec3(0.0, 1.0, 1.0));
    float n111 = groundPatchHash(i + vec3(1.0, 1.0, 1.0));

    float nx00 = mix(n000, n100, u.x);
    float nx10 = mix(n010, n110, u.x);
    float nx01 = mix(n001, n101, u.x);
    float nx11 = mix(n011, n111, u.x);
    float nxy0 = mix(nx00, nx10, u.y);
    float nxy1 = mix(nx01, nx11, u.y);

    return mix(nxy0, nxy1, u.z);
}

float groundPatchFbm(vec3 p) {
    float value = 0.0;
    float amplitude = 0.5;

    for (int i = 0; i < 4; i++) {
        value += groundPatchNoise(p) * amplitude;
        p = p * 2.03 + vec3(13.7, 19.1, 7.3);
        amplitude *= 0.5;
    }

    return value;
}

float groundPatchLayeredNoiseMask(vec3 p, float scale, float threshold, float edge, float seed) {
    vec2 warp = vec2(
        groundPatchFbm(p * vec3(scale * 0.34, 0.08, scale * 0.42) + vec3(seed, 1.7, seed * 1.9)),
        groundPatchFbm(p * vec3(scale * 0.4, 0.08, scale * 0.32) + vec3(seed * 2.3, 4.1, seed))
    ) - 0.5;
    vec3 warpedP = p + vec3(warp.x * 2.8, 0.0, warp.y * 2.8);
    float largeNoise = groundPatchFbm(
        warpedP * vec3(scale, 0.1, scale * 0.92) + vec3(seed * 0.7, 2.0, seed * 1.3)
    );
    // Each octave is in [0, 1] and their weights sum to 0.9375.
    // Even an upper bound of 1 for the mid layer rules out most grass pixels.
    const float largeWeight = 0.76;
    const float midWeight = 0.24;
    if (largeNoise * largeWeight + midWeight < threshold) {
        return 0.0;
    }
    float midNoise = groundPatchFbm(
        warpedP * vec3(scale * 1.75, 0.12, scale * 1.55) + vec3(seed * 1.6, 5.0, seed * 0.4)
    );
    float field = largeNoise * largeWeight + midNoise * midWeight;

    return smoothstep(threshold, threshold + edge, field);
}
`;

/** The light and dark patch masks at a world position, in either stage. */
const groundPatchMasksFunction = `
uniform float uGroundPatchMode;

vec2 groundPatchMasks(vec3 worldPosition) {
    vec3 p = worldPosition;

    if (uGroundPatchMode < 0.5) {
        vec2 flow = vec2(
            groundPatchFbm(p * vec3(0.34, 0.1, 0.34) + vec3(4.2, 1.7, 0.0)),
            groundPatchFbm(p * vec3(0.32, 0.1, 0.38) + vec3(12.7, 3.4, 8.1))
        ) - 0.5;
        vec2 grassUv = p.xz + flow * 0.72;
        vec3 grassP = vec3(grassUv.x, p.y, grassUv.y);
        float largeLightMask = groundPatchLayeredNoiseMask(grassP + vec3(1.7, 0.0, 4.3), 0.34, 0.62, 0.04, 3.0);
        float midLightMask = groundPatchLayeredNoiseMask(grassP + vec3(7.4, 0.0, 2.1), 0.5, 0.65, 0.04, 11.0);
        float lightMask = max(largeLightMask * 0.82, midLightMask * 0.58);
        float largeDarkMask = groundPatchLayeredNoiseMask(grassP + vec3(5.6, 0.0, 8.2), 0.38, 0.65, 0.04, 23.0);
        float midDarkMask = groundPatchLayeredNoiseMask(grassP + vec3(10.1, 0.0, 3.8), 0.54, 0.68, 0.04, 31.0);
        float darkMask = max(largeDarkMask * 0.62, midDarkMask * 0.44);
        darkMask *= 1.0 - lightMask * 0.82;

        return vec2(lightMask, darkMask);
    }

    if (uGroundPatchMode < 1.5) {
        float warp = groundPatchFbm(p * vec3(0.62, 0.12, 0.78) + vec3(3.1, 0.0, 9.4)) * 2.0 - 1.0;
        float strips = sin(p.z * 7.2 + p.x * 1.05 + p.y * 0.25 + warp * 1.6);
        float stripMask = smoothstep(0.86, 0.985, strips * 0.5 + 0.5);
        if (stripMask == 0.0) {
            return vec2(0.0);
        }
        float continuityBreak = smoothstep(0.36, 0.82, groundPatchFbm(p * vec3(0.74, 0.08, 1.1) + vec3(8.0, 4.0, 1.3)));
        return vec2(stripMask * continuityBreak, 0.0);
    }

    if (uGroundPatchMode < 2.5) {
        float lightPebbles = groundPatchFbm(p * vec3(8.4, 2.2, 8.4) + vec3(5.7, 2.1, 3.0));
        float lightBreakup = groundPatchFbm(p * vec3(14.0, 3.4, 14.0) + vec3(1.2, 4.6, 8.0));
        float lightMask = smoothstep(0.58, 0.82, lightPebbles) * smoothstep(0.5, 0.84, lightBreakup);
        float darkDirt = groundPatchFbm(p * vec3(5.8, 1.7, 5.8) + vec3(8.7, 3.6, 2.4));
        float darkSpecks = groundPatchFbm(p * vec3(12.0, 3.0, 12.0) + vec3(2.6, 8.1, 4.0));
        float darkMask = smoothstep(0.52, 0.76, darkDirt) * smoothstep(0.34, 0.78, darkSpecks);
        darkMask *= 1.0 - lightMask * 0.42;

        return vec2(lightMask, darkMask);
    }

    if (uGroundPatchMode < 3.5) {
        vec2 flow = vec2(
            groundPatchFbm(p * vec3(1.1, 0.16, 1.3) + vec3(2.2, 0.0, 6.4)),
            groundPatchFbm(p * vec3(1.24, 0.16, 1.04) + vec3(8.1, 3.0, 1.7))
        ) - 0.5;
        vec3 soilP = p + vec3(flow.x * 0.22, 0.0, flow.y * 0.22);
        float warmGranules = groundPatchFbm(
            soilP * vec3(8.0, 2.0, 8.0) + vec3(4.6, 1.3, 9.2)
        );
        float paleDust = groundPatchFbm(
            soilP * vec3(16.0, 3.0, 16.0) + vec3(1.8, 5.6, 2.7)
        );
        float darkGrain = groundPatchFbm(
            soilP * vec3(11.0, 2.5, 11.0) + vec3(7.8, 3.3, 5.1)
        );
        float dryClods = groundPatchFbm(
            soilP * vec3(3.4, 0.9, 3.4) + vec3(6.0, 0.0, 12.0)
        );
        float lightMask =
            smoothstep(0.58, 0.86, warmGranules) * 0.44 +
            smoothstep(0.72, 0.96, paleDust) * 0.36;
        float darkMask =
            smoothstep(0.46, 0.76, dryClods) * 0.28 +
            smoothstep(0.66, 0.9, darkGrain) * 0.3;
        darkMask *= 1.0 - lightMask * 0.36;

        return vec2(clamp(lightMask, 0.0, 1.0), clamp(darkMask, 0.0, 1.0));
    }

    vec2 snowFlow = vec2(
        groundPatchFbm(p * vec3(0.54, 0.14, 0.62) + vec3(6.4, 2.0, 11.3)),
        groundPatchFbm(p * vec3(0.62, 0.14, 0.54) + vec3(2.8, 5.4, 1.8))
    ) - 0.5;
    vec3 snowP = p + vec3(snowFlow.x * 1.0, 0.0, snowFlow.y * 1.0);
    float drift = sin(snowP.x * 3.0 + snowP.z * 2.1 + p.y * 0.25);
    float driftBreakup = smoothstep(0.16, 0.66, groundPatchFbm(snowP * vec3(1.12, 0.16, 1.12) + vec3(9.6, 0.0, 1.2)));
    float brightMask = smoothstep(0.72, 0.94, drift * 0.5 + 0.5) * driftBreakup;
    float blueDriftMask = smoothstep(0.4, 0.72, drift * 0.5 + 0.5) * driftBreakup;
    float blueIslandMask = smoothstep(0.38, 0.66, groundPatchFbm(snowP * vec3(1.72, 0.22, 1.72) + vec3(2.3, 7.0, 4.8)));
    float shadowMask = max(blueDriftMask, blueIslandMask * 0.9);

    return vec2(brightMask * (1.0 - shadowMask * 0.45), shadowMask);
}
`;

const groundPatchColorUniforms = `
uniform vec3 uGroundPatchLightColor;
uniform vec3 uGroundPatchDarkColor;
uniform float uGroundPatchLightStrength;
uniform float uGroundPatchDarkStrength;
`;

const groundPatchApplyMasksFunction = `
vec3 applyGroundPatchMasks(vec3 baseColor, vec2 masks) {
    vec3 patchedColor = mix(baseColor, uGroundPatchLightColor, masks.x * uGroundPatchLightStrength);
    return mix(patchedColor, uGroundPatchDarkColor, masks.y * uGroundPatchDarkStrength);
}
`;

function groundPatchFragmentParameters(hasWetPatches: boolean) {
    return `
varying vec3 vGroundPatchWorldPosition;
${groundPatchColorUniforms}${hasWetPatches ? groundPatchWetUniforms : ''}${groundPatchNoiseFunctions}${groundPatchMasksFunction}${hasWetPatches ? groundPatchWetMaskFunction : ''}${groundPatchApplyMasksFunction}
vec3 applyGroundPatches(vec3 baseColor, vec3 worldPosition) {
    vec3 patchedColor = applyGroundPatchMasks(baseColor, groundPatchMasks(worldPosition));
    ${hasWetPatches ? 'patchedColor = mix(patchedColor, uGroundPatchWetColor, groundPatchWetMask(worldPosition));' : ''}

    return patchedColor;
}
`;
}

/** The vertex stage of `pattern: 'vertex'`: masks per vertex. */
const groundPatchVertexPatternParameters = `
varying vec2 vGroundPatchMasks;
${groundPatchNoiseFunctions}${groundPatchMasksFunction}`;

const groundPatchVertexPattern = `
vec4 groundPatchMaskPosition = vec4(transformed, 1.0);
#ifdef USE_BATCHING
    groundPatchMaskPosition = batchingMatrix * groundPatchMaskPosition;
#endif
#ifdef USE_INSTANCING
    groundPatchMaskPosition = instanceMatrix * groundPatchMaskPosition;
#endif
vGroundPatchMasks = groundPatchMasks((modelMatrix * groundPatchMaskPosition).xyz);
`;

/** The fragment stage of `pattern: 'vertex'`: no noise at all. */
const groundPatchFragmentVertexPatternParameters = `
varying vec3 vGroundPatchWorldPosition;
varying vec2 vGroundPatchMasks;
${groundPatchColorUniforms}${groundPatchApplyMasksFunction}`;

const groundPatchVertexPatternColorFragment = `
diffuseColor.rgb = applyGroundPatchMasks(diffuseColor.rgb, vGroundPatchMasks);
`;

const groundPatchWetMaskFunction = `
float groundPatchWetMask(vec3 worldPosition) {
    float wetMask = 0.0;
    vec2 point = worldPosition.xz;

    for (int i = 0; i < ${maxWetPatchCount}; i++) {
        if (float(i) >= uGroundPatchWetPatchCount) {
            break;
        }

        vec2 halfSize = max(uGroundPatchWetPatchHalfSizes[i], vec2(0.001));
        vec2 normalized = abs(point - uGroundPatchWetPatchCenters[i]) / halfSize;
        float edge = max(normalized.x, normalized.y);
        if (edge >= 1.0) {
            continue;
        }
        float wetPatch = 1.0 - smoothstep(0.58, 1.0, edge);
        float mottled = 0.74 + groundPatchFbm(
            vec3(point.x * 9.0, worldPosition.y * 1.7, point.y * 9.0) +
            vec3(float(i) * 2.9, 4.2, 7.3)
        ) * 0.26;
        wetMask = max(wetMask, wetPatch * mottled * uGroundPatchWetPatchStrengths[i]);
    }

    return clamp(wetMask * uGroundPatchWetStrength, 0.0, 1.0);
}
`;

const groundPatchColorFragment = `
diffuseColor.rgb = applyGroundPatches(diffuseColor.rgb, vGroundPatchWorldPosition);
`;

// The full footprint of the watered patches, without the wet tint's strength
// and mottling, so frost stays off watered soil entirely.
const groundPatchWetCoverageFunction = `
float groundPatchWetCoverage(vec3 worldPosition) {
    float coverage = 0.0;
    vec2 point = worldPosition.xz;

    for (int i = 0; i < ${maxWetPatchCount}; i++) {
        if (float(i) >= uGroundPatchWetPatchCount) {
            break;
        }

        vec2 halfSize = max(uGroundPatchWetPatchHalfSizes[i], vec2(0.001));
        vec2 normalized = abs(point - uGroundPatchWetPatchCenters[i]) / halfSize;
        float edge = max(normalized.x, normalized.y);
        coverage = max(
            coverage,
            (1.0 - smoothstep(0.58, 1.0, edge)) *
                step(0.001, uGroundPatchWetPatchStrengths[i])
        );
    }

    return coverage;
}
`;

// The world up component of the view-space normal, for frost on tops. The
// watered patches wash frost away, like rendered wetness on the ground.
function groundPatchFrostFragment(hasWetPatches: boolean) {
    return `
#ifdef FLAT_SHADED
    vec3 groundPatchFrostNormal = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
#else
    vec3 groundPatchFrostNormal = normalize(vNormal);
#endif
${frostSurfaceFragment({
    normalY: 'dot(groundPatchFrostNormal, viewMatrix[1].xyz)',
    wetness: hasWetPatches
        ? 'groundPatchWetCoverage(vGroundPatchWorldPosition)'
        : '0.0',
    worldPosition: 'vGroundPatchWorldPosition',
})}`;
}

function frostKey(frost: FrostSurfaceUniforms | undefined) {
    return frost
        ? [frost.intensity, frost.sparkleTime, frost.sparkleAmount]
              .map(weatherUniformKey)
              .join(',')
        : '';
}

function wetPatchKey(wetPatches: readonly GroundPatchWetPatch[]) {
    return wetPatches
        .slice(0, maxWetPatchCount)
        .map(
            (patch) =>
                `${patch.center[0].toFixed(3)},${patch.center[1].toFixed(3)},${patch.halfSize[0].toFixed(3)},${patch.halfSize[1].toFixed(3)},${(patch.strength ?? 1).toFixed(3)}`,
        )
        .join('|');
}

function createWetPatchUniforms(
    wetPatches: readonly GroundPatchWetPatch[],
    options: GroundPatchOptions,
) {
    const centers = Array.from(
        { length: maxWetPatchCount },
        () => new Vector2(),
    );
    const halfSizes = Array.from(
        { length: maxWetPatchCount },
        () => new Vector2(0.001, 0.001),
    );
    const strengths = Array.from({ length: maxWetPatchCount }, () => 0);
    const cappedPatches = wetPatches.slice(0, maxWetPatchCount);

    cappedPatches.forEach((patch, index) => {
        centers[index]?.set(patch.center[0], patch.center[1]);
        halfSizes[index]?.set(
            Math.max(patch.halfSize[0], 0.001),
            Math.max(patch.halfSize[1], 0.001),
        );
        strengths[index] = patch.strength ?? 1;
    });

    return {
        uGroundPatchWetPatchCount: { value: cappedPatches.length },
        uGroundPatchWetPatchCenters: { value: centers },
        uGroundPatchWetPatchHalfSizes: { value: halfSizes },
        uGroundPatchWetPatchStrengths: { value: strengths },
        uGroundPatchWetColor: {
            value: new Color(options.wetColor ?? '#2f241d'),
        },
        uGroundPatchWetStrength: { value: options.wetStrength ?? 0.92 },
    };
}

export function applyGroundPatchMaterial(
    material: MeshStandardMaterial,
    surface: GroundPatchSurface,
    options: GroundPatchOptions,
) {
    const preset: GroundPatchPreset = groundPatchPresets[surface];
    const wetPatches = options.wetPatches ?? emptyWetPatches;
    const hasWetPatches = wetPatches.length > 0;
    // The wet patches are mottled per pixel, so they keep the pixel pattern.
    const vertexPattern = options.pattern === 'vertex' && !hasWetPatches;
    if (preset.baseColor) {
        material.color.set(preset.baseColor);
    }
    if (preset.roughness !== undefined) {
        material.roughness = preset.roughness;
    }
    const baseHookSignature =
        getGardenMaterialInstalledShaderHookSignature(material);
    const stockSource =
        material.onBeforeCompile === Material.prototype.onBeforeCompile &&
        material.customProgramCacheKey ===
            Material.prototype.customProgramCacheKey;
    const originalOnBeforeCompile = material.onBeforeCompile.bind(material);
    const originalCustomProgramCacheKey =
        material.customProgramCacheKey.bind(material);

    const onBeforeCompile: Material['onBeforeCompile'] = (shader, renderer) => {
        originalOnBeforeCompile(shader, renderer);
        const weatherWorldPositionAvailable =
            shader.vertexShader.includes(
                'varying vec3 vGrediceWeatherWorldPosition;',
            ) &&
            shader.fragmentShader.includes(
                'varying vec3 vGrediceWeatherWorldPosition;',
            );
        const worldPositionVarying = weatherWorldPositionAvailable
            ? 'vGrediceWeatherWorldPosition'
            : 'vGroundPatchWorldPosition';
        const resolvedFragmentParameters = (
            vertexPattern
                ? groundPatchFragmentVertexPatternParameters
                : groundPatchFragmentParameters(hasWetPatches)
        ).replaceAll('vGroundPatchWorldPosition', worldPositionVarying);
        const fragmentParameters = weatherWorldPositionAvailable
            ? resolvedFragmentParameters.replace(
                  `varying vec3 ${worldPositionVarying};`,
                  '',
              )
            : resolvedFragmentParameters;
        // Frost only where the shader has none of its own yet.
        const frost =
            options.frost &&
            !shader.fragmentShader.includes(
                'uniform float uGrediceFrostIntensity;',
            )
                ? options.frost
                : undefined;
        const colorFragment = `${
            vertexPattern
                ? groundPatchVertexPatternColorFragment
                : groundPatchColorFragment
        }${frost ? groundPatchFrostFragment(hasWetPatches) : ''}`.replaceAll(
            'vGroundPatchWorldPosition',
            worldPositionVarying,
        );

        shader.uniforms.uGroundPatchMode = { value: preset.mode };
        shader.uniforms.uGroundPatchLightColor = {
            value: new Color(preset.lightColor),
        };
        shader.uniforms.uGroundPatchDarkColor = {
            value: new Color(preset.darkColor),
        };
        shader.uniforms.uGroundPatchLightStrength = {
            value: preset.lightStrength,
        };
        shader.uniforms.uGroundPatchDarkStrength = {
            value: preset.darkStrength,
        };
        if (hasWetPatches) {
            Object.assign(
                shader.uniforms,
                createWetPatchUniforms(wetPatches, options),
            );
        }
        if (frost) {
            bindFrostSurfaceUniforms(shader.uniforms, frost);
        }
        if (!weatherWorldPositionAvailable) {
            shader.vertexShader = shader.vertexShader
                .replace(
                    '#include <common>',
                    `#include <common>\n${groundPatchVertexParameters}`,
                )
                .replace(
                    '#include <worldpos_vertex>',
                    `#include <worldpos_vertex>\n${groundPatchWorldPosition}`,
                );
        }
        if (vertexPattern) {
            shader.vertexShader = shader.vertexShader
                .replace(
                    '#include <common>',
                    `#include <common>\n${groundPatchVertexPatternParameters}`,
                )
                .replace(
                    '#include <worldpos_vertex>',
                    `#include <worldpos_vertex>\n${groundPatchVertexPattern}`,
                );
        }
        const allFragmentParameters = frost
            ? `${fragmentParameters}${hasWetPatches ? groundPatchWetCoverageFunction : ''}${frostSurfaceFragmentPars}`
            : fragmentParameters;
        shader.fragmentShader = (
            weatherWorldPositionAvailable
                ? shader.fragmentShader.replace(
                      'void main() {',
                      `${allFragmentParameters}\nvoid main() {`,
                  )
                : shader.fragmentShader.replace(
                      '#include <common>',
                      `#include <common>\n${allFragmentParameters}`,
                  )
        ).replace(
            '#include <color_fragment>',
            `#include <color_fragment>\n${colorFragment}`,
        );
        if (frost) {
            shader.fragmentShader = shader.fragmentShader
                .replace(
                    '#include <roughnessmap_fragment>',
                    `#include <roughnessmap_fragment>\n${frostSurfaceRoughnessFragment}`,
                )
                .replace(
                    '#include <opaque_fragment>',
                    `${frostSurfaceSparkleFragment}#include <opaque_fragment>`,
                );
        }
    };
    // The surface preset changes uniforms and the material signature below.
    // Wet patches, frost and the pattern stage change the shader source.
    const customProgramCacheKey: Material['customProgramCacheKey'] = () =>
        `${originalCustomProgramCacheKey()}:ground-patch${hasWetPatches ? ':wet-patches' : ''}${
            options.frost ? ':frost' : ''
        }${vertexPattern ? ':vertex-pattern' : ''}`;
    material.onBeforeCompile = onBeforeCompile;
    material.customProgramCacheKey = customProgramCacheKey;
    staticGroundPatchShaderHookPairs.set(
        onBeforeCompile,
        customProgramCacheKey,
    );
    if (stockSource) {
        groundPatchShaders.set(onBeforeCompile, {
            cacheKey: customProgramCacheKey,
            preset,
            vertexPattern,
            options,
        });
    }
    if (baseHookSignature) {
        // The decorator is a pure function of these inputs, so equal patched
        // materials can share one instance and one static render packet.
        registerGardenMaterialShaderHooks(
            { customProgramCacheKey, onBeforeCompile },
            `${baseHookSignature}>ground-patch:${surface}:${wetPatchKey(wetPatches)}:${options.wetColor ?? ''}:${options.wetStrength ?? ''}:${frostKey(options.frost)}${vertexPattern ? ':vertex-pattern' : ''}`,
        );
    }
    material.needsUpdate = true;

    return material;
}

/**
 * A patched clone of a standard material, owned by the caller; any other
 * material comes back as it is. `useGroundPatchMaterial` builds one per
 * component; callers that share one across components use this.
 */
export function createGroundPatchMaterial(
    material: Material,
    surface: GroundPatchSurface,
    options: GroundPatchOptions,
) {
    if (!(material instanceof MeshStandardMaterial)) {
        return material;
    }

    const clone = applyGroundPatchMaterial(material.clone(), surface, options);
    inheritGardenMaterialOrigin(clone, material);
    return clone;
}

export function useGroundPatchMaterial(
    material: undefined,
    surface: GroundPatchSurface | undefined,
    options?: GroundPatchOptions,
): undefined;
export function useGroundPatchMaterial(
    material: Material,
    surface: GroundPatchSurface | undefined,
    options?: GroundPatchOptions,
): Material;
export function useGroundPatchMaterial(
    material: Material[],
    surface: GroundPatchSurface | undefined,
    options?: GroundPatchOptions,
): Material[];
export function useGroundPatchMaterial(
    material: Material | Material[],
    surface: GroundPatchSurface | undefined,
    options?: GroundPatchOptions,
): Material | Material[];
export function useGroundPatchMaterial(
    material: Material | Material[] | undefined,
    surface: GroundPatchSurface | undefined,
    options: GroundPatchOptions = {},
) {
    const wetPatches = options.wetPatches ?? emptyWetPatches;
    const key = wetPatchKey(wetPatches);

    // biome-ignore lint/correctness/useExhaustiveDependencies: wet patch values are tracked by key so equal patch arrays do not recompile materials.
    return useMemo(() => {
        if (!material || !surface) {
            return material;
        }

        if (Array.isArray(material)) {
            return material.map((item) =>
                createGroundPatchMaterial(item, surface, options),
            );
        }

        return createGroundPatchMaterial(material, surface, options);
    }, [
        key,
        material,
        options.frost,
        options.pattern,
        options.wetColor,
        options.wetStrength,
        surface,
    ]);
}

export function useGroundPatchStandardMaterial({
    color,
    metalness,
    roughness,
    surface,
}: {
    color: string;
    metalness: number;
    roughness: number;
    surface: GroundPatchSurface;
}) {
    return useMemo(
        () =>
            applyGroundPatchMaterial(
                new MeshStandardMaterial({
                    color,
                    metalness,
                    roughness,
                }),
                surface,
                {},
            ),
        [color, metalness, roughness, surface],
    );
}
