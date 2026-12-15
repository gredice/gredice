import {
    weatherSnowLightFloor,
    weatherSnowLightTint,
    weatherSnowSunlitGain,
} from '../scene/weatherSurfaceMaterial';
import { localSnowCoverShaderPars } from './localSnowCover';
import { snowCoverRules } from './snowCoverRules';

/**
 * Centimetres of lying snow that make full snow coverage (1): the scene
 * maps the weather's `snowAccumulation` to `snowCoverage` as cm / 30
 * (`scene/Environment.tsx` reads this constant). Also turns a preset's
 * `settleCm` into the overlay's snow amount, so the two always agree.
 */
export const lyingSnowFullCoverageCm = 30;

/**
 * The overlay's snow amount range over which a surface with `settleCm`
 * goes from no dusting to its full partial-cover look: centimetres of lying
 * snow through the coverage scale, times the surface's coverage multiplier
 * (its snow amount is the game coverage times that multiplier).
 */
export function resolveSnowSettleAmountRange(
    settleCm: readonly [number, number],
    coverageMultiplier: number,
) {
    return [
        (settleCm[0] / lyingSnowFullCoverageCm) * coverageMultiplier,
        (settleCm[1] / lyingSnowFullCoverageCm) * coverageMultiplier,
    ] as const;
}

/**
 * How much of its partial-cover look a surface shows at this snow amount
 * (the CPU twin of the overlay fragment's settle factor): a linear rise over
 * the settle range, 1 without one.
 */
export function resolveSnowSettle(
    amount: number,
    settleRange: readonly [number, number] | undefined,
) {
    if (!settleRange) return 1;
    const span = Math.max(settleRange[1] - settleRange[0], 0.0001);
    return Math.min(1, Math.max(0, (amount - settleRange[0]) / span));
}

/**
 * The share of its normal thickness a slow-settling surface's snow has at
 * this snow amount (the CPU twin of the overlay vertex's settle thickness):
 * none while the dusting is see-through, a smooth rise over the last part
 * of the settle range (`snowCoverRules.settleThicknessFrom`), 1 without one.
 */
export function resolveSnowSettleThickness(
    amount: number,
    settleRange: readonly [number, number] | undefined,
) {
    if (!settleRange) return 1;
    const from =
        settleRange[0] +
        (settleRange[1] - settleRange[0]) * snowCoverRules.settleThicknessFrom;
    const span = Math.max(settleRange[1] - from, 0.0001);
    const t = Math.min(1, Math.max(0, (amount - from) / span));
    return t * t * (3 - 2 * t);
}

export const snowOverlayVertexShader = `
#include <common>
#include <fog_pars_vertex>

attribute float aSnowLayer;
#ifdef SNOW_TERRAIN_OVERLAY
    attribute vec3 aSnowTerrainTint;
    varying vec3 vSnowTerrainTint;
#endif
// 1 on the side of a snow slab, 0 on its top ('createSnowOverlayGeometry').
attribute float aSnowSkirt;
#ifdef SNOW_BAKED_TILE_SPACE
    attribute vec3 snowTilePosition;
#endif

uniform float uSnowAmount;
// 1 while weather snow lies on this surface; 0 when only local cover
// (the magic snow block) mounted it, so no weather dusting shows on it.
uniform float uSnowWeather;
// This surface's coverage multiplier, for the local cover.
uniform float uSnowLocalMultiplier;
uniform float uMaxThickness;
uniform float uSlopeExponent;
uniform float uNoiseScale;
uniform float uNoiseAmplitude;
// x, y: the up-facing range that takes full cover; z: 1 when set.
uniform vec3 uSlopeRange;
// The settle range (see the fragment); y > 0 marks a slow-settling surface.
uniform vec2 uSnowSettle;
${localSnowCoverShaderPars}
varying float vNoise;
varying vec3 vNormal;
varying vec3 vSnowViewPosition;
varying float vSnowSkirt;
varying float vSnowShape;
varying vec2 vSnowWorldXZ;

float hash(vec3 p) {
    return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
}

float noise(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);

    float n000 = hash(i + vec3(0.0, 0.0, 0.0));
    float n100 = hash(i + vec3(1.0, 0.0, 0.0));
    float n010 = hash(i + vec3(0.0, 1.0, 0.0));
    float n110 = hash(i + vec3(1.0, 1.0, 0.0));
    float n001 = hash(i + vec3(0.0, 0.0, 1.0));
    float n101 = hash(i + vec3(1.0, 0.0, 1.0));
    float n011 = hash(i + vec3(0.0, 1.0, 1.0));
    float n111 = hash(i + vec3(1.0, 1.0, 1.0));

    vec3 u = f * f * (3.0 - 2.0 * f);

    float nx00 = mix(n000, n100, u.x);
    float nx10 = mix(n010, n110, u.x);
    float nx01 = mix(n001, n101, u.x);
    float nx11 = mix(n011, n111, u.x);

    float nxy0 = mix(nx00, nx10, u.y);
    float nxy1 = mix(nx01, nx11, u.y);

    return mix(nxy0, nxy1, u.z) * 2.0 - 1.0;
}

void main() {
    vec3 transformed = position;
    vec3 normalDir = normalize(normal);
    mat4 snowObjectMatrix = modelMatrix;
    #ifdef USE_INSTANCING
        snowObjectMatrix = modelMatrix * instanceMatrix;
    #endif
    mat3 modelRot = mat3(snowObjectMatrix);
    vec3 worldUp = vec3(0.0, 1.0, 0.0);
    vec3 up = normalize(transpose(modelRot) * worldUp);
    vec3 worldNormal = normalize(modelRot * normalDir);
    vec3 worldPos = (snowObjectMatrix * vec4(position, 1.0)).xyz;
    // The snow that lies here: the weather's, or the local cover (the magic
    // snow block) where that is more, so the two blend into one surface.
    float snowAmount = max(
        uSnowAmount * uSnowWeather,
        clamp(
            grediceLocalSnowCover(worldPos.xz) * uSnowLocalMultiplier,
            0.0,
            1.0
        )
    );

    // How much of the snow that lies here this vertex takes: less on a
    // steeper face, none on a wall.
    float facingUp = dot(worldNormal, worldUp);
    float slopeCoverage = pow(clamp(facingUp, 0.0, 1.0), uSlopeExponent) *
        smoothstep(
            ${snowCoverRules.lyingSlope[0].toFixed(3)},
            ${snowCoverRules.lyingSlope[1].toFixed(3)},
            facingUp
        );
    // A lighter canopy cap is covered all over (GAME_ART.md "Weather >
    // Snow"): every face down to a steep underside takes the cover, so no
    // green crescent shows below it.
    float slopeRangeCover = smoothstep(uSlopeRange.x, uSlopeRange.y, facingUp);
    float snowShape = mix(slopeCoverage, slopeRangeCover, uSlopeRange.z);
    #ifdef SNOW_TERRAIN_OVERLAY
        // A tile's side faces out and always reaches its cap.
        snowShape = mix(snowShape, 1.0, aSnowSkirt);
    #endif

    #ifdef SNOW_BAKED_TILE_SPACE
        float n = noise(snowTilePosition * uNoiseScale);
    #else
        float n = noise(transformed * uNoiseScale);
    #endif
    float baseThickness = uMaxThickness * (1.0 + n * uNoiseAmplitude);
    float coverage = clamp(snowAmount * snowShape, 0.0, 1.0);
    float vertexLayer = clamp(aSnowLayer, 0.0, 1.0);
    float displacementAmount = coverage * baseThickness * vertexLayer;
    // A slow-settling surface's see-through dusting lies flat on it: no
    // thickness, so its edge skirts close to nothing and draw no light line
    // along tile joints. Over the last part of its settle range it grows
    // its normal thickness, so the integrated ground snow and the opaque
    // cover take over without a height step.
    if (uSnowSettle.y > 0.00001) {
        displacementAmount *= smoothstep(
            mix(
                uSnowSettle.x,
                uSnowSettle.y,
                ${snowCoverRules.settleThicknessFrom.toFixed(3)}
            ),
            uSnowSettle.y,
            snowAmount
        );
    }

    #ifdef SNOW_TERRAIN_OVERLAY
        // Match the flat integrated ground cap. The track still shades
        // along its grooves, but the snow must keep their geometry joined.
        transformed += up * vertexLayer * (
            uMaxThickness * snowAmount +
            0.003 * smoothstep(0.001, 0.04, snowAmount)
        );
        vSnowTerrainTint = aSnowTerrainTint;
    #else
        transformed += normalDir * displacementAmount;
    #endif

    vSnowShape = snowShape;
    vSnowWorldXZ = worldPos.xz;
    vNoise = n;
    vec3 transformedNormal = normalDir;
    #ifdef USE_INSTANCING
        transformedNormal = normalize(mat3(instanceMatrix) * transformedNormal);
    #endif
    vNormal = normalize(normalMatrix * transformedNormal);
    vSnowSkirt = aSnowSkirt;

    vec4 transformedPosition = vec4(transformed, 1.0);
    #ifdef USE_INSTANCING
        transformedPosition = instanceMatrix * transformedPosition;
    #endif
    vec4 mvPosition = modelViewMatrix * transformedPosition;
    vSnowViewPosition = mvPosition.xyz;
    // Straight toward the garden's orthographic camera, so it moves nothing
    // on screen.
    mvPosition.z += ${snowCoverRules.shellDepthBias.toFixed(4)};
    gl_Position = projectionMatrix * mvPosition;

    #include <fog_vertex>
}
`;

export const snowOverlayFragmentShader = `
#include <common>
#include <fog_pars_fragment>
#include <lights_pars_begin>

#ifdef SNOW_TERRAIN_OVERLAY
    varying vec3 vSnowTerrainTint;
#endif

uniform vec3 uSnowColor;
uniform float uNoiseInfluence;
// 1 while the overlay blends a partial dusting, 0 once it is opaque.
uniform float uSnowBlend;
uniform float uSnowAmount;
uniform float uSnowWeather;
uniform float uSnowLocalMultiplier;
// x, y: the snow amount over which a slow-settling surface (grass) grows
// its dusting from none to the full partial cover; (-1, 0) settles at once.
uniform vec2 uSnowSettle;
${localSnowCoverShaderPars}
varying float vNoise;
varying vec3 vNormal;
varying vec3 vSnowViewPosition;
varying float vSnowSkirt;
varying float vSnowShape;
varying vec2 vSnowWorldXZ;

void main() {
    // The snow that lies here, as in the vertex shader, worked out per
    // pixel: the local cover (the magic snow block) fades out in a smooth
    // round edge, never along the mesh's triangles.
    float snowAmount = max(
        uSnowAmount * uSnowWeather,
        clamp(
            grediceLocalSnowCover(vSnowWorldXZ) * uSnowLocalMultiplier,
            0.0,
            1.0
        )
    );
    float cover = clamp(snowAmount * vSnowShape, 0.0, 1.0);
    // The noise ruffles the snow that lies here. It adds none to a face too
    // steep to take any.
    float coverage = clamp(
        cover + vNoise * uNoiseInfluence * smoothstep(0.0, 0.1, vSnowShape),
        0.0,
        1.0
    );
    float strength = smoothstep(0.05, 0.85, coverage);
    // A partial dusting fades in evenly; full cover keeps its noisy edge.
    float alpha = smoothstep(
        ${snowCoverRules.ramp[0].toFixed(3)},
        ${snowCoverRules.ramp[1].toFixed(3)},
        cover
    );
    // A slow-settling surface (grass) takes a light, even dusting first and
    // the full cover only by the end of its settle range; one factor for
    // the whole surface, so tile joints never show.
    alpha *= clamp(
        (snowAmount - uSnowSettle.x) /
            max(uSnowSettle.y - uSnowSettle.x, 0.0001),
        0.0,
        1.0
    );

    // While the overlay blends, a place the local cover has filled (the
    // magic snow block) already shows the full, opaque look, so its patch
    // reads like lying snow and only the fringe around it is a dusting. The
    // two looks cross over a short range of the amount past opaqueFrom, so
    // no line runs through a face where the cover thins. Weather snow never
    // reaches that range while it blends.
    float solid = uSnowBlend > 0.5
        ? smoothstep(
            ${snowCoverRules.opaqueFrom.toFixed(3)},
            ${(snowCoverRules.opaqueFrom * 1.4).toFixed(3)},
            snowAmount
        )
        : 1.0;
    float snowAlpha = mix(alpha, step(0.01, strength), solid);
    if (snowAlpha < 0.004) {
        discard;
    }

    // The side of a slab carries its top's normal, for the cover. Light it
    // as the upright face it is.
    vec3 normal = vSnowSkirt > 0.5
        ? normalize(cross(dFdx(vSnowViewPosition), dFdy(vSnowViewPosition)))
        : normalize(vNormal);

    // Lit like the covered path of the integrated weather surface: the scene
    // lights, scaled so uSnowColor is what a sunlit top shows at midday, then
    // tone mapped and colour converted like every other surface, so snow
    // never clips to paper white and turns blue-violet at night.
    vec3 totalLight = ambientLightColor;
    #if NUM_HEMI_LIGHTS > 0
        for (int i = 0; i < NUM_HEMI_LIGHTS; i++) {
            totalLight += getHemisphereLightIrradiance(
                hemisphereLights[i],
                normal
            );
        }
    #endif
    #if NUM_DIR_LIGHTS > 0
        for (int i = 0; i < NUM_DIR_LIGHTS; i++) {
            totalLight +=
                directionalLights[i].color *
                max(dot(normal, directionalLights[i].direction), 0.0);
        }
    #endif

    // The same share of the light's tint as the integrated ground snow, so
    // snow on props and on the ground match.
    totalLight = mix(
        vec3(dot(totalLight, vec3(0.2126, 0.7152, 0.0722))),
        totalLight,
        ${weatherSnowLightTint.toFixed(2)}
    );

    vec3 baseSnow = mix(uSnowColor * 0.85, uSnowColor, strength);
    #ifdef SNOW_TERRAIN_OVERLAY
        baseSnow *= vSnowTerrainTint;
    #endif
    // Never darker than the light floor, like the integrated snow.
    gl_FragColor = vec4(
        max(
            baseSnow *
                totalLight *
                (RECIPROCAL_PI / ${weatherSnowSunlitGain.toFixed(2)}),
            baseSnow * ${weatherSnowLightFloor.toFixed(2)}
        ),
        uSnowBlend > 0.5 ? snowAlpha : 1.0
    );

    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
}
`;

export { snowCoverRules };
