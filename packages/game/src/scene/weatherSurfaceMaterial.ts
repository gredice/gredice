import type { ColorRepresentation, IUniform, Material } from 'three';
import { Color, MeshStandardMaterial, NormalBlending, Vector2 } from 'three';
import { getRainWetSheenColorUniform, rainWetLook } from '../rain/rainWetSheen';
import {
    inertLocalSnowCoverUniforms,
    type LocalSnowCoverUniforms,
    localSnowCoverShaderPars,
    localSnowCoverStyle,
} from '../snow/localSnowCover';
import { snowCoverRules } from '../snow/snowCoverRules';
import { getMaterialShaderHooksWithoutCloudShadowAttenuation } from './cloudShadowAttenuation';
import {
    bindFrostSurfaceUniforms,
    createFrostSurfaceUniforms,
    type FrostSurfaceUniforms,
    frostSurfaceFragment,
    frostSurfaceFragmentPars,
    frostSurfaceRoughnessFragment,
    frostSurfaceSparkleFragment,
} from './cold/frostSurfaceShader';
import {
    getGardenMaterialShaderHookSignature,
    getGardenMaterialSignature,
    registerGardenMaterialShaderHooks,
} from './gardenMaterials';

const WEATHER_SURFACE_PLUGIN_VARIANT_KEY_PREFIX = 'gredice-weather-surface-v4';
const weatherUniformIds = new WeakMap<object, number>();
let nextWeatherUniformId = 0;

/** A stable id for a mutable uniform's owner, for material signatures. */
export function weatherUniformKey(uniform: object | undefined) {
    if (!uniform) return 'none';
    let id = weatherUniformIds.get(uniform);
    if (id === undefined) {
        id = ++nextWeatherUniformId;
        weatherUniformIds.set(uniform, id);
    }
    return id;
}

type Vector3Tuple = readonly [number, number, number];

export type WeatherSurfacePluginMode = 'combined' | 'rain-only' | 'snow-only';

export type WeatherSurfacePluginActivation = {
    rainEnabled: boolean;
    snowEnabled: boolean;
};

export type WeatherSurfaceMaterialOptions = {
    /** Cold-condition frost (`cold/frostSurfaceShader.ts`); none without. */
    frost?: FrostSurfaceUniforms;
    rain: {
        bounds: {
            max: Vector3Tuple;
            min: Vector3Tuple;
        };
        darkness: number;
        enabled: boolean;
        glossiness: number;
        puddleStrengthUniform: IUniform<number>;
        topSurfaceBias: number;
        wetnessUniform: IUniform<number>;
    };
    snow: {
        amountUniform: IUniform<number>;
        color: ColorRepresentation;
        enabled: boolean;
        lift: number;
        /**
         * The scene's local snow cover (the magic snow block) and this
         * surface's coverage multiplier for it. The surface shows the larger
         * of it and the weather amount at each point. None outside a scene.
         */
        localCover?: {
            multiplier: number;
            uniforms: LocalSnowCoverUniforms;
        };
        /**
         * False while the weather's snow is still sparse
         * (`canIntegrateSnowSurface`) and this material draws snow for the
         * local cover: it then shows the weather's snow as the dusting the
         * legacy overlay would, with that overlay's depth, under the local
         * cover. The weather's full snow by default. A plain value, not a uniform of its own, so
         * equal materials still share.
         */
        weather?: boolean;
        /**
         * The snow amounts over which a slow-settling surface (grass) grows
         * its sparse dusting (`resolveSnowSettleAmountRange`), for that
         * dusting. None settles at once.
         */
        settleRange?: readonly [number, number];
        /**
         * Depth of full cover. Weather snow lies at one even depth across a
         * face, so tiles merged into one face (`greedyBlockGeometry.ts`)
         * lift together and open no crack where they meet.
         */
        maxThickness: number;
        /**
         * How much the world-space noise (`noiseScale`) changes the cover's
         * shade. It is worked out per pixel, so merged faces keep it.
         */
        noiseInfluence: number;
        noiseScale: number;
        slopeExponent: number;
        /** Lay snow at an even vertical depth across a sculpted terrain top. */
        verticalTop?: boolean;
        /** Only painted tracks supply the tint attribute. */
        terrainTint?: boolean;
    };
};

export function resolveWeatherSurfacePluginMode({
    rainEnabled,
    snowEnabled,
}: WeatherSurfacePluginActivation): WeatherSurfacePluginMode {
    if (rainEnabled && snowEnabled) {
        return 'combined';
    }
    if (rainEnabled) {
        return 'rain-only';
    }
    if (snowEnabled) {
        return 'snow-only';
    }
    throw new Error(
        'Integrated weather surface requires rain, snow, or both to be enabled.',
    );
}

export function getWeatherSurfacePluginVariantKey(
    mode: WeatherSurfacePluginMode,
) {
    return `${WEATHER_SURFACE_PLUGIN_VARIANT_KEY_PREFIX}:${mode}`;
}

function modeIncludesRain(mode: WeatherSurfacePluginMode) {
    return mode === 'rain-only' || mode === 'combined';
}

function modeIncludesSnow(mode: WeatherSurfacePluginMode) {
    return mode === 'snow-only' || mode === 'combined';
}

/**
 * The coverage over which snow goes from none to its full colour. Below the
 * start and past the end the cover's noise cannot change the shade, so the
 * fragment shader skips it there.
 */
export const weatherSnowStrengthRamp = [0.05, 0.85] as const;

const weatherWorldPositionVertexPars = `
varying vec3 vGrediceWeatherWorldPosition;
`;

const weatherWorldNormalVertexPars = `
varying vec3 vGrediceWeatherWorldNormal;
`;

const weatherRainOnlyNormalVertexPars = `
varying float vGrediceWeatherWorldNormalY;
`;

const weatherSnowVertexPars = `
attribute float aWeatherSurface;
attribute float aSnowLayer;
attribute float aSnowTopDistance;

uniform float uGrediceSnowAmount;
uniform float uGrediceSnowLift;
uniform float uGrediceSnowLocalMultiplier;
uniform float uGrediceSnowWeather;
uniform vec2 uGrediceSnowSettle;
uniform float uGrediceSnowMaxThickness;
uniform float uGrediceSnowSlopeExponent;

varying float vGrediceSnowShape;
varying float vGrediceSnowSideDepth;
varying float vGrediceSnowSideFactor;
varying float vGrediceSnowSurface;
varying float vGrediceSnowThickness;
${localSnowCoverShaderPars}
`;

const weatherWorldNormalVertex = `
vec3 grediceWeatherWorldNormal = normalize(
    inverseTransformDirection(transformedNormal, viewMatrix)
);
vGrediceWeatherWorldNormal = grediceWeatherWorldNormal;
`;

const weatherRainOnlyNormalVertex = `
vGrediceWeatherWorldNormalY = normalize(
    inverseTransformDirection(transformedNormal, viewMatrix)
).y;
`;

function weatherSnowVertexDisplacement(
    useBuiltInViewNormal: boolean,
    verticalTop: boolean,
    terrainTint: boolean,
) {
    const worldNormalSetup = useBuiltInViewNormal
        ? ''
        : `
vec3 grediceWeatherWorldNormal = normalize(
    inverseTransformDirection(transformedNormal, viewMatrix)
);
`;
    const slopeAlignment = useBuiltInViewNormal
        ? `dot(vNormal, viewMatrix[1].xyz)`
        : `dot(grediceWeatherWorldNormal, grediceWeatherWorldUp)`;
    const worldNormalAssignment = useBuiltInViewNormal
        ? ''
        : `
vGrediceWeatherWorldNormal = grediceWeatherWorldNormal;`;
    return `
mat4 grediceWeatherObjectMatrix = modelMatrix;
#ifdef USE_INSTANCING
    grediceWeatherObjectMatrix = grediceWeatherObjectMatrix * instanceMatrix;
#endif
#ifdef USE_BATCHING
    grediceWeatherObjectMatrix = grediceWeatherObjectMatrix * batchingMatrix;
#endif

${worldNormalSetup}
float grediceSnowCoverage = 0.0;
float grediceSnowDistanceForSide = 0.0;
float grediceSnowShape = 0.0;
float grediceSnowSideFactor = 0.0;
float grediceSnowThickness = 0.0;

// The snow that lies here: the weather's, or the local cover (the magic snow
// block) where that is more, so a local patch stays thicker than a lightly
// snowed garden and the two blend into one surface.
float grediceSnowWeatherAmount = uGrediceSnowAmount * uGrediceSnowWeather;
// Sparse weather snow this material draws as a dusting keeps the depth the
// legacy overlay gives it: flat on a slow-settling surface while it is
// see-through, its normal depth by the end of the settle range. The ground
// then does not step when the weather's snow becomes this material's own.
float grediceSnowSparseAmount =
    uGrediceSnowAmount * (1.0 - uGrediceSnowWeather);
if (uGrediceSnowSettle.y > 0.00001) {
    grediceSnowSparseAmount *= smoothstep(
        mix(
            uGrediceSnowSettle.x,
            uGrediceSnowSettle.y,
            ${snowCoverRules.settleThicknessFrom.toFixed(3)}
        ),
        uGrediceSnowSettle.y,
        grediceSnowSparseAmount
    );
}
float grediceSnowLocalCover = grediceLocalSnowCover(
    (grediceWeatherObjectMatrix * vec4(transformed, 1.0)).xz
);
float grediceSnowLocalAmount = clamp(
    grediceSnowLocalCover * uGrediceSnowLocalMultiplier,
    0.0,
    1.0
);
// Depth follows the same amount as the colour, as weather snow's does: a
// layer with no depth would leave the tile bevels showing through it.
float grediceSnowAmount = max(
    max(grediceSnowWeatherAmount, grediceSnowSparseAmount),
    grediceSnowLocalAmount
);

if (grediceSnowAmount > 0.001) {
    vec3 grediceWeatherWorldUp = vec3(0.0, 1.0, 0.0);
    vec3 grediceWeatherLocalUp = normalize(
        transpose(mat3(grediceWeatherObjectMatrix)) *
            grediceWeatherWorldUp
    );
    float grediceSnowSlopeAlignment = clamp(
        ${slopeAlignment},
        0.0,
        1.0
    );
    ${verticalTop ? 'bool grediceSnowOnTop = grediceSnowSlopeAlignment > 0.5;' : ''}
    float grediceSnowSlopeCoverage = ${verticalTop ? 'grediceSnowOnTop ? 1.0 : ' : ''}pow(
        grediceSnowSlopeAlignment,
        uGrediceSnowSlopeExponent
    );
    // Weather snow lies at one even depth on a face, so every vertex of a
    // plane lifts the same way: neighbouring terrain blocks meet without a
    // joint, and tiles merged into one face (greedyBlockGeometry.ts) open
    // no crack where a merged face meets a smaller one. The cover's world
    // noise only shades it (grediceWeatherResolveSnowCoverage).
    float grediceSnowBaseThickness = uGrediceSnowMaxThickness;
    float grediceSnowSafeThickness = max(
        grediceSnowBaseThickness,
        0.0001
    );
    grediceSnowSideFactor = ${verticalTop ? 'grediceSnowOnTop ? 0.0 : ' : ''}1.0 - smoothstep(
        0.4,
        0.85,
        grediceSnowSlopeAlignment
    );
    grediceSnowDistanceForSide = mix(
        aSnowTopDistance,
        0.0,
        grediceSnowSideFactor
    );
    float grediceSnowSideBand = clamp(
        1.0 -
            grediceSnowDistanceForSide /
                grediceSnowSafeThickness,
        0.0,
        1.0
    );
    // How much of the snow that lies here this vertex takes, by its slope.
    grediceSnowShape = mix(
        grediceSnowSlopeCoverage,
        grediceSnowSideBand,
        grediceSnowSideFactor
    );
    grediceSnowCoverage = clamp(
        grediceSnowAmount * grediceSnowShape,
        0.0,
        1.0
    );
    grediceSnowThickness =
        grediceSnowCoverage * grediceSnowBaseThickness;
    float grediceSnowSideDisplacement = clamp(
        grediceSnowThickness - grediceSnowDistanceForSide,
        0.0,
        grediceSnowThickness
    );
    float grediceSnowDisplacementAmount = mix(
        grediceSnowThickness,
        grediceSnowSideDisplacement,
        grediceSnowSideFactor
    ) * clamp(aSnowLayer, 0.0, 1.0);
    grediceSnowDisplacementAmount +=
        uGrediceSnowLift *
        smoothstep(0.001, 0.04, grediceSnowCoverage) *
        clamp(aSnowLayer, 0.0, 1.0);
    vec3 grediceSnowDisplacementDirection = normalize(
        mix(
            objectNormal,
            grediceWeatherLocalUp,
            ${verticalTop ? 'grediceSnowOnTop ? 1.0 : ' : ''}grediceSnowSideFactor
        )
    );
    transformed +=
        grediceSnowDisplacementDirection *
        grediceSnowDisplacementAmount;
}

vGrediceSnowShape = grediceSnowShape;
vGrediceSnowSideDepth = grediceSnowDistanceForSide;
vGrediceSnowSideFactor = grediceSnowSideFactor;
vGrediceSnowSurface = aWeatherSurface;
vGrediceSnowThickness = grediceSnowThickness;
${terrainTint ? 'vGrediceSnowTerrainTint = aSnowTerrainTint;' : ''}
${worldNormalAssignment}
`;
}

const weatherWorldPosition = `
#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined( USE_SHADOWMAP ) || defined( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
    vGrediceWeatherWorldPosition = worldPosition.xyz;
#else
    vec4 grediceWeatherWorldPosition = vec4(transformed, 1.0);
    #ifdef USE_BATCHING
        grediceWeatherWorldPosition =
            batchingMatrix * grediceWeatherWorldPosition;
    #endif
    #ifdef USE_INSTANCING
        grediceWeatherWorldPosition =
            instanceMatrix * grediceWeatherWorldPosition;
    #endif
    grediceWeatherWorldPosition =
        modelMatrix * grediceWeatherWorldPosition;
    vGrediceWeatherWorldPosition =
        grediceWeatherWorldPosition.xyz;
#endif
`;

const weatherWorldPositionFragmentPars = `
varying vec3 vGrediceWeatherWorldPosition;
`;

const weatherWorldNormalFragmentPars = `
varying vec3 vGrediceWeatherWorldNormal;
`;

const weatherRainOnlyNormalFragmentPars = `
varying float vGrediceWeatherWorldNormalY;
`;

const weatherRainFragmentPars = `
uniform float uGrediceRainTopSurfaceBias;
uniform float uGrediceRainWetness;
uniform vec3 uGrediceRainSheenColor;
${frostSurfaceFragmentPars}
`;

const weatherSnowFragmentPars = `
uniform float uGrediceSnowAmount;
uniform vec3 uGrediceSnowColor;
uniform float uGrediceSnowLocalMultiplier;
uniform float uGrediceSnowNoiseInfluence;
uniform float uGrediceSnowNoiseScale;
uniform vec2 uGrediceSnowSettle;
uniform float uGrediceSnowWeather;

varying float vGrediceSnowShape;
varying float vGrediceSnowSideDepth;
varying float vGrediceSnowSideFactor;
varying float vGrediceSnowSurface;
varying float vGrediceSnowThickness;
${localSnowCoverShaderPars}
float grediceSnowShadeHash(vec2 p) {
    return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}

// Value noise from -1 to 1 over the ground plane.
float grediceSnowShadeNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
        mix(
            grediceSnowShadeHash(i),
            grediceSnowShadeHash(i + vec2(1.0, 0.0)),
            u.x
        ),
        mix(
            grediceSnowShadeHash(i + vec2(0.0, 1.0)),
            grediceSnowShadeHash(i + vec2(1.0, 1.0)),
            u.x
        ),
        u.y
    ) * 2.0 - 1.0;
}

// \`cover\` is the snow that lies here times the face's share of it.
float grediceWeatherResolveSnowCoverage(float cover) {
    bool grediceSnowOnSide =
        vGrediceSnowSideFactor > 0.001 &&
        vGrediceSnowThickness > 0.0001;
    // The cover's soft patches follow world-space noise worked out per
    // pixel, not per vertex, so a face merged from many tiles keeps them.
    // On the ground plane, so the snow's own depth never shifts them. Where
    // they cannot change the shade (no snow, or deep snow on a top) the
    // noise is skipped.
    float grediceSnowShadeOffset = 0.0;
    if (
        cover + uGrediceSnowNoiseInfluence > ${weatherSnowStrengthRamp[0].toFixed(2)} &&
        (
            grediceSnowOnSide ||
            cover - uGrediceSnowNoiseInfluence < ${weatherSnowStrengthRamp[1].toFixed(2)}
        )
    ) {
        grediceSnowShadeOffset = grediceSnowShadeNoise(
            vGrediceWeatherWorldPosition.xz * uGrediceSnowNoiseScale
        ) * uGrediceSnowNoiseInfluence;
    }
    float coverage = clamp(
        cover + grediceSnowShadeOffset,
        0.0,
        1.0
    );
    if (grediceSnowOnSide) {
        float normalizedSide = clamp(
            (
                vGrediceSnowThickness -
                vGrediceSnowSideDepth
            ) / vGrediceSnowThickness,
            0.0,
            1.0
        );
        coverage *= mix(
            1.0,
            normalizedSide,
            clamp(vGrediceSnowSideFactor, 0.0, 1.0)
        );
    }
    return coverage;
}
`;

/**
 * A sunlit top face receives about this many times the light that would show
 * its albedo unchanged (`SUNLIT_GAIN` in `assets/scripts/party_style.py`).
 * The snow colour is the colour a sunlit snow top shows, so the covered
 * path divides by it to light snow like an albedo.
 */
export const weatherSnowSunlitGain = 3.2;

/**
 * Share of the light's tint covered snow keeps, on the ground and on props
 * alike. Snow is a near-white neutral: the full tint of the cloud or night
 * fill would take it past the neutral range (saturation 0.10 to 0.25), and
 * too little left the ground grey-white at night beside lavender roofs
 * (GAME_ART.md "Weather > Snow": clean blue-white, lilac at night).
 */
export const weatherSnowLightTint = 0.6;

/**
 * Covered snow never shows darker than this share of its sunlit colour
 * (GAME_ART.md "Weather > Snow": a light floor of 0.62), so shaded sides,
 * dusk and heavy cloud keep it a clean blue-white instead of grey.
 */
export const weatherSnowLightFloor = 0.62;

function weatherFastSnowFragment(
    useBuiltInViewNormal: boolean,
    terrainTint: boolean,
) {
    const earlyNormal = useBuiltInViewNormal
        ? `normalize(vNormal)`
        : `normalize(
        mat3(viewMatrix) *
            normalize(vGrediceWeatherWorldNormal)
    )`;
    return `
// The snow that lies here, as in the vertex shader, worked out per pixel:
// the local cover (the magic snow block) fades out in a smooth round edge,
// never along the mesh's triangles.
float grediceWeatherSnowWeatherAmount =
    uGrediceSnowAmount * uGrediceSnowWeather;
float grediceWeatherSnowLocalAmount = clamp(
    grediceLocalSnowCover(vGrediceWeatherWorldPosition.xz) *
        uGrediceSnowLocalMultiplier,
    0.0,
    1.0
);
float grediceWeatherSnowAmount = max(
    grediceWeatherSnowWeatherAmount,
    grediceWeatherSnowLocalAmount
);
float grediceWeatherSnowCover = clamp(
    grediceWeatherSnowAmount * vGrediceSnowShape,
    0.0,
    1.0
);
float grediceWeatherEarlySnowCoverage =
    grediceWeatherResolveSnowCoverage(grediceWeatherSnowCover);
float grediceWeatherEarlySnowStrength = smoothstep(
    ${weatherSnowStrengthRamp[0].toFixed(2)},
    ${weatherSnowStrengthRamp[1].toFixed(2)},
    grediceWeatherEarlySnowCoverage
);
// Where only a little local cover lies it is a dusting, like weather snow
// that is setting in (GAME_ART.md "Weather > Snow"): the ground shows
// through an even share of snow on the faces that look up. This pass is
// opaque, so the share blends the two colours after lighting. A thin layer
// (\`localSnowCoverStyle.thinBelow\`) takes its snow the same way, whole.
// While the weather's snow is sparse (uGrediceSnowWeather 0) all of this
// surface's snow that is not deep is drawn this way, the weather's too.
bool grediceWeatherSnowDusting =
    grediceWeatherSnowLocalAmount < ${localSnowCoverStyle.thinBelow.toFixed(3)} &&
    (
        grediceWeatherSnowLocalAmount > grediceWeatherSnowWeatherAmount ||
        uGrediceSnowWeather < 0.5
    );
// The share of this pixel that is snow.
float grediceWeatherSnowShare = 0.0;
// Snow settles on faces that look up (GAME_ART.md "Weather > Snow"), bevels
// and rounded rims included.
float grediceWeatherSnowLying = smoothstep(
    ${snowCoverRules.lyingSlope[0].toFixed(3)},
    ${snowCoverRules.lyingSlope[1].toFixed(3)},
    dot(${earlyNormal}, normalize(viewMatrix[1].xyz))
);
if (grediceWeatherSnowDusting) {
    // A face that deep snow would cover (the side of a tile within the
    // snow's depth, the snow's own thin edge) takes the share of the top it
    // belongs to, so neither a dark nor a white line runs through the
    // dusting and the rule meets the deep one without a step.
    float grediceWeatherSnowUp = max(
        max(grediceWeatherSnowLying, step(0.5, vGrediceSnowSurface)),
        clamp(vGrediceSnowShape, 0.0, 1.0)
    );
    grediceWeatherSnowShare = smoothstep(
        ${snowCoverRules.ramp[0].toFixed(3)},
        ${snowCoverRules.ramp[1].toFixed(3)},
        grediceWeatherSnowLocalAmount * grediceWeatherSnowUp
    );
    // Sparse weather snow: the dusting the legacy overlay draws on the
    // rest of the garden (its ramp and, on grass, its slower settling),
    // here in the ground itself, because this surface rises with the local
    // cover and would hide an overlay round the patch.
    float grediceWeatherSnowSparse =
        uGrediceSnowAmount * (1.0 - uGrediceSnowWeather);
    grediceWeatherSnowShare = max(
        grediceWeatherSnowShare,
        smoothstep(
            ${snowCoverRules.ramp[0].toFixed(3)},
            ${snowCoverRules.ramp[1].toFixed(3)},
            grediceWeatherSnowSparse * grediceWeatherSnowUp
        ) * clamp(
            (grediceWeatherSnowSparse - uGrediceSnowSettle.x) /
                max(uGrediceSnowSettle.y - uGrediceSnowSettle.x, 0.0001),
            0.0,
            1.0
        )
    );
} else if (
    // No snow lies here at all: the noise a neighbouring vertex carries
    // must not paint any (the cover's amount varies across a tile).
    grediceWeatherSnowAmount > 0.001
) {
    // Full cover never uncovers what the dusting before it covered. Until it
    // is deep enough to fold over a tile's rounded rim, the rim keeps the
    // dusting, or it would show as a line of bare ground.
    grediceWeatherSnowShare =
        grediceWeatherEarlySnowStrength >= 0.01 || vGrediceSnowSurface > 0.5
            ? 1.0
            : smoothstep(
                ${snowCoverRules.ramp[0].toFixed(3)},
                ${snowCoverRules.ramp[1].toFixed(3)},
                grediceWeatherSnowAmount * grediceWeatherSnowLying
            );
}
vec3 grediceWeatherSnowLit = vec3(0.0);
if (grediceWeatherSnowShare > 0.001) {
    vec3 grediceWeatherEarlyNormal = ${earlyNormal};
    // A snow blanket reads as one surface: faces that mostly point up are
    // lit as a flat top, so bevels and block joints under the snow do not
    // draw lines through it. Steep sides keep their own shading.
    vec3 grediceWeatherEarlyUp = normalize(viewMatrix[1].xyz);
    grediceWeatherEarlyNormal = normalize(mix(
        grediceWeatherEarlyNormal,
        grediceWeatherEarlyUp,
        smoothstep(
            0.35,
            0.8,
            dot(grediceWeatherEarlyNormal, grediceWeatherEarlyUp)
        )
    ));
    // Snow follows the scene lights like every other surface: the snow
    // colour is what a sunlit top shows at midday, so it turns peach at
    // sunrise and light lavender at night instead of staying paper white.
    vec3 grediceWeatherEarlyLight = ambientLightColor;
    #if NUM_HEMI_LIGHTS > 0
        for (int i = 0; i < NUM_HEMI_LIGHTS; i++) {
            grediceWeatherEarlyLight += getHemisphereLightIrradiance(
                hemisphereLights[i],
                grediceWeatherEarlyNormal
            );
        }
    #endif
    #if NUM_DIR_LIGHTS > 0
        for (int i = 0; i < NUM_DIR_LIGHTS; i++) {
            grediceWeatherEarlyLight +=
                directionalLights[i].color *
                max(
                    dot(
                        grediceWeatherEarlyNormal,
                        directionalLights[i].direction
                    ),
                    0.0
                );
        }
    #endif
    // Snow keeps only part of the light's tint, so it stays a clean
    // blue-white under the lavender cloud fill and a light lavender at
    // night instead of turning periwinkle.
    grediceWeatherEarlyLight = mix(
        vec3(dot(grediceWeatherEarlyLight, vec3(0.2126, 0.7152, 0.0722))),
        grediceWeatherEarlyLight,
        ${weatherSnowLightTint.toFixed(2)}
    );
    vec3 grediceWeatherEarlySnowColor = mix(
        uGrediceSnowColor * 0.85,
        uGrediceSnowColor,
        grediceWeatherEarlySnowStrength
    )${terrainTint ? ' * vGrediceSnowTerrainTint' : ''};
    grediceWeatherSnowLit = max(
        grediceWeatherEarlySnowColor *
            grediceWeatherEarlyLight *
            (RECIPROCAL_PI / ${weatherSnowSunlitGain.toFixed(2)}),
        grediceWeatherEarlySnowColor * ${weatherSnowLightFloor.toFixed(2)}
    );
    if (grediceWeatherSnowShare > 0.999) {
        gl_FragColor = vec4(grediceWeatherSnowLit, 1.0);
        // Covered fragments skip the full lighting path, so they tone map
        // and convert colour space here, then apply scene fog.
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
        return;
    }
}
`;
}

/**
 * A dusting of local cover over the lit ground: the share of each pixel that
 * is snow, mixed in before tone mapping. Nothing where no dusting lies.
 */
const weatherSnowDustingFragment = `
gl_FragColor.rgb = mix(
    gl_FragColor.rgb,
    grediceWeatherSnowLit,
    grediceWeatherSnowShare
);
`;

const weatherSnowColorFragment = `
float grediceWeatherSnowCoverage =
    grediceWeatherEarlySnowCoverage;
float grediceWeatherSnowStrength = smoothstep(
    ${weatherSnowStrengthRamp[0].toFixed(2)},
    ${weatherSnowStrengthRamp[1].toFixed(2)},
    grediceWeatherSnowCoverage
);
vec3 grediceWeatherSnowColor = mix(
    uGrediceSnowColor * 0.85,
    uGrediceSnowColor,
    grediceWeatherSnowStrength
);
// A dusting keeps the ground's own colour here; its snow is mixed in after
// lighting.
float grediceWeatherSnowPresence =
    grediceWeatherSnowDusting || grediceWeatherSnowAmount <= 0.001
        ? 0.0
        : max(
            step(0.01, grediceWeatherSnowStrength),
            step(0.5, vGrediceSnowSurface)
        );
diffuseColor.rgb = mix(
    diffuseColor.rgb,
    grediceWeatherSnowColor,
    grediceWeatherSnowPresence
);
`;

/**
 * The wet look (GAME_ART.md "Weather > Rain and heavy rain"): richer, never
 * darker. Before lighting, wet faces gain saturation and move toward a
 * lower roughness; up-facing wet faces add a soft sky sheen to the light.
 * No darkening and no per-pixel noise.
 */
function weatherRainWetFragment(normalY: string, dryShare: string) {
    return `
float grediceWeatherNormalY = 0.0;
float grediceWeatherWet = 0.0;
if (uGrediceRainWetness > 0.001) {
    grediceWeatherNormalY = max(${normalY}, 0.0);
    grediceWeatherWet = clamp(uGrediceRainWetness * ${dryShare}, 0.0, 1.0);
    float grediceWeatherWetLuma = dot(
        diffuseColor.rgb,
        vec3(0.2126, 0.7152, 0.0722)
    );
    diffuseColor.rgb = max(
        mix(
            vec3(grediceWeatherWetLuma),
            diffuseColor.rgb,
            1.0 + ${rainWetLook.saturation.toFixed(2)} * grediceWeatherWet
        ),
        0.0
    );
}
`;
}

const weatherCombinedRainColorFragment = weatherRainWetFragment(
    'normalize(vGrediceWeatherWorldNormal).y',
    '(1.0 - grediceWeatherSnowPresence)',
);

const weatherRainOnlyComputationFragment = weatherRainWetFragment(
    'vGrediceWeatherWorldNormalY',
    '1.0',
);

const weatherRainRoughnessFragment = `
roughnessFactor = mix(
    roughnessFactor,
    ${rainWetLook.roughness.toFixed(2)},
    grediceWeatherWet
);
`;

const weatherRoughnessFragment = `
roughnessFactor = mix(
    roughnessFactor,
    0.92,
    grediceWeatherSnowStrength
);
`;

const weatherMetalnessFragment = `
metalnessFactor = mix(
    metalnessFactor,
    0.0,
    grediceWeatherSnowStrength
);
`;

// A soft sky-coloured sheen on up-facing wet faces, added to the light.
const weatherRainSheenFragment = `
outgoingLight += uGrediceRainSheenColor * (
    ${rainWetLook.sheen.toFixed(2)} *
    grediceWeatherWet *
    smoothstep(0.5, 1.0, grediceWeatherNormalY)
);
`;

function replaceShaderChunk(
    source: string,
    chunk: string,
    replacement: string,
) {
    if (!source.includes(chunk)) {
        throw new Error(
            `Weather surface shader is missing required chunk ${chunk}.`,
        );
    }
    return source.replace(chunk, replacement);
}

/**
 * Whether a material lifts its vertices with snow: an integrated weather
 * surface that draws snow. No other ground material moves a vertex.
 */
export function liftsSnowSurface(material: Material) {
    const mode: unknown = material.userData.grediceWeatherSurfacePluginMode;
    return mode === 'snow-only' || mode === 'combined';
}

export function supportsIntegratedWeatherSurfaceMaterial(
    material: Material,
): material is MeshStandardMaterial {
    const transmission = Reflect.get(material, 'transmission');
    return (
        (material instanceof MeshStandardMaterial ||
            Reflect.get(material, 'isMeshPhysicalMaterial') === true) &&
        material.transparent === false &&
        material.opacity >= 0.999 &&
        material.depthTest &&
        material.depthWrite &&
        material.blending === NormalBlending &&
        (typeof transmission !== 'number' || transmission <= 0)
    );
}

function injectWeatherSurfaceShader(
    shader: Parameters<Material['onBeforeCompile']>[0],
    options: WeatherSurfaceMaterialOptions,
    mode: WeatherSurfacePluginMode,
    flatShaded: boolean,
) {
    const includesRain = modeIncludesRain(mode);
    const includesSnow = modeIncludesSnow(mode);
    const usesBuiltInSnowViewNormal = mode === 'snow-only' && !flatShaded;
    const trackSnow = includesSnow && options.snow.terrainTint === true;
    const trackTintVarying = trackSnow
        ? 'varying vec3 vGrediceSnowTerrainTint;'
        : '';

    if (includesRain) {
        bindFrostSurfaceUniforms(
            shader.uniforms,
            options.frost ?? createFrostSurfaceUniforms(),
        );
        shader.uniforms.uGrediceRainSheenColor = getRainWetSheenColorUniform();
        shader.uniforms.uGrediceRainTopSurfaceBias = {
            value: options.rain.topSurfaceBias,
        };
        shader.uniforms.uGrediceRainWetness = options.rain.wetnessUniform;
    }
    if (includesSnow) {
        shader.uniforms.uGrediceSnowAmount = options.snow.amountUniform;
        shader.uniforms.uGrediceSnowColor = {
            value: new Color(options.snow.color),
        };
        shader.uniforms.uGrediceSnowLift = { value: options.snow.lift };
        shader.uniforms.uGrediceSnowLocalMultiplier = {
            value: options.snow.localCover?.multiplier ?? 1,
        };
        shader.uniforms.uGrediceSnowWeather = {
            value: options.snow.weather === false ? 0 : 1,
        };
        // (-1, 0) settles at once, as in the snow overlay.
        shader.uniforms.uGrediceSnowSettle = {
            value: new Vector2(...(options.snow.settleRange ?? [-1, 0])),
        };
        Object.assign(
            shader.uniforms,
            options.snow.localCover?.uniforms ?? inertLocalSnowCoverUniforms,
        );
        shader.uniforms.uGrediceSnowMaxThickness = {
            value: options.snow.maxThickness,
        };
        shader.uniforms.uGrediceSnowNoiseInfluence = {
            value: options.snow.noiseInfluence,
        };
        shader.uniforms.uGrediceSnowNoiseScale = {
            value: options.snow.noiseScale,
        };
        shader.uniforms.uGrediceSnowSlopeExponent = {
            value: options.snow.slopeExponent,
        };
    }

    shader.vertexShader = replaceShaderChunk(
        shader.vertexShader,
        '#include <common>',
        `#include <common>\n${weatherWorldPositionVertexPars}${
            mode === 'rain-only'
                ? weatherRainOnlyNormalVertexPars
                : usesBuiltInSnowViewNormal
                  ? ''
                  : weatherWorldNormalVertexPars
        }${includesSnow ? weatherSnowVertexPars : ''}
        ${trackTintVarying}
        ${trackSnow ? 'attribute vec3 aSnowTerrainTint;' : ''}`,
    );
    shader.vertexShader = replaceShaderChunk(
        shader.vertexShader,
        '#include <project_vertex>',
        `${
            includesSnow
                ? weatherSnowVertexDisplacement(
                      usesBuiltInSnowViewNormal,
                      options.snow.verticalTop === true,
                      trackSnow,
                  )
                : mode === 'rain-only'
                  ? weatherRainOnlyNormalVertex
                  : weatherWorldNormalVertex
        }\n#include <project_vertex>`,
    );
    shader.vertexShader = replaceShaderChunk(
        shader.vertexShader,
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>\n${weatherWorldPosition}`,
    );
    shader.fragmentShader = replaceShaderChunk(
        shader.fragmentShader,
        '#include <common>',
        `#include <common>\n${weatherWorldPositionFragmentPars}${
            mode === 'rain-only'
                ? weatherRainOnlyNormalFragmentPars
                : usesBuiltInSnowViewNormal
                  ? ''
                  : weatherWorldNormalFragmentPars
        }${
            includesRain ? weatherRainFragmentPars : ''
        }${includesSnow ? weatherSnowFragmentPars : ''}
        ${trackTintVarying}`,
    );
    if (includesSnow) {
        shader.fragmentShader = replaceShaderChunk(
            shader.fragmentShader,
            '#include <map_fragment>',
            `${weatherFastSnowFragment(
                usesBuiltInSnowViewNormal,
                trackSnow,
            )}\n#include <map_fragment>`,
        );
    }
    if (includesSnow) {
        const colorFragments = [
            weatherSnowColorFragment,
            mode === 'combined' ? weatherCombinedRainColorFragment : '',
        ].join('');
        shader.fragmentShader = replaceShaderChunk(
            shader.fragmentShader,
            '#include <color_fragment>',
            `#include <color_fragment>\n${colorFragments}`,
        );
    }
    if (includesSnow) {
        shader.fragmentShader = replaceShaderChunk(
            shader.fragmentShader,
            '#include <roughnessmap_fragment>',
            `#include <roughnessmap_fragment>\n${weatherRoughnessFragment}`,
        );
        shader.fragmentShader = replaceShaderChunk(
            shader.fragmentShader,
            '#include <metalnessmap_fragment>',
            `#include <metalnessmap_fragment>\n${weatherMetalnessFragment}`,
        );
        shader.fragmentShader = replaceShaderChunk(
            shader.fragmentShader,
            '#include <opaque_fragment>',
            `#include <opaque_fragment>\n${weatherSnowDustingFragment}`,
        );
    }
    if (includesRain) {
        // Combined mode computes the wetness at the colour stage, after the
        // snow; rain-only computes it here, before the roughness.
        shader.fragmentShader = replaceShaderChunk(
            shader.fragmentShader,
            '#include <roughnessmap_fragment>',
            `${
                mode === 'rain-only' ? weatherRainOnlyComputationFragment : ''
            }${frostSurfaceFragment({
                normalY:
                    mode === 'rain-only'
                        ? 'vGrediceWeatherWorldNormalY'
                        : 'normalize(vGrediceWeatherWorldNormal).y',
                wetness: 'grediceWeatherWet',
                worldPosition: 'vGrediceWeatherWorldPosition',
            })}#include <roughnessmap_fragment>\n${weatherRainRoughnessFragment}${frostSurfaceRoughnessFragment}`,
        );
        shader.fragmentShader = replaceShaderChunk(
            shader.fragmentShader,
            '#include <opaque_fragment>',
            `${weatherRainSheenFragment}${frostSurfaceSparkleFragment}#include <opaque_fragment>`,
        );
    }
}

export function createIntegratedWeatherSurfaceMaterial(
    source: MeshStandardMaterial,
    options: WeatherSurfaceMaterialOptions,
) {
    const pluginMode = resolveWeatherSurfacePluginMode({
        rainEnabled: options.rain.enabled,
        snowEnabled: options.snow.enabled,
    });
    const pluginVariantKey = getWeatherSurfacePluginVariantKey(pluginMode);
    const material = source.clone();
    material.name = `${source.name || source.type}:IntegratedWeatherSurface`;
    const sourceHooks =
        getMaterialShaderHooksWithoutCloudShadowAttenuation(source);

    // Three's clone/copy intentionally omits compile callbacks. Inject first,
    // then let the source decorator insert its base-color work immediately
    // after Three's chunks and before the weather blend. Scene-owned cloud
    // attenuation is intentionally unwrapped; the scene patches this clone.
    material.onBeforeCompile = sourceHooks.onBeforeCompile;
    material.customProgramCacheKey = sourceHooks.customProgramCacheKey;
    const originalOnBeforeCompile = material.onBeforeCompile;
    const originalCustomProgramCacheKey = material.customProgramCacheKey;

    material.onBeforeCompile = (shader, renderer) => {
        injectWeatherSurfaceShader(
            shader,
            options,
            pluginMode,
            material.flatShading,
        );
        originalOnBeforeCompile.call(material, shader, renderer);
    };
    material.customProgramCacheKey = () =>
        `${originalCustomProgramCacheKey.call(material)}|${pluginVariantKey}${options.snow.verticalTop ? ':vertical-top' : ''}${options.snow.terrainTint ? ':terrain-tint' : ''}`;
    material.userData = {
        ...material.userData,
        grediceWeatherSurface: true,
        grediceWeatherSurfacePluginMode: pluginMode,
        grediceWeatherSurfacePluginVariantKey: pluginVariantKey,
    };
    const sourceHookSignature = getGardenMaterialShaderHookSignature(source);
    if (sourceHookSignature && getGardenMaterialSignature(source)) {
        // Equal settings may share only when mutable weather uniforms have the
        // same owner. Values alone cannot prove their future updates agree.
        const signature = JSON.stringify({
            source: sourceHookSignature,
            pluginMode,
            frost: options.frost
                ? [
                      weatherUniformKey(options.frost.intensity),
                      weatherUniformKey(options.frost.sparkleTime),
                      weatherUniformKey(options.frost.sparkleAmount),
                  ]
                : 'none',
            rain: {
                ...options.rain,
                puddleStrengthUniform: weatherUniformKey(
                    options.rain.puddleStrengthUniform,
                ),
                wetnessUniform: weatherUniformKey(options.rain.wetnessUniform),
            },
            snow: {
                ...options.snow,
                color: new Color(options.snow.color).toArray(),
                amountUniform: weatherUniformKey(options.snow.amountUniform),
                localCover: {
                    multiplier: options.snow.localCover?.multiplier ?? 1,
                    uniforms: weatherUniformKey(
                        options.snow.localCover?.uniforms,
                    ),
                },
                weather: options.snow.weather !== false,
                settleRange: options.snow.settleRange ?? null,
            },
        });
        registerGardenMaterialShaderHooks(
            material,
            signature,
            material.userData,
        );
    }
    material.needsUpdate = true;

    return material;
}
