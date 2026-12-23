import { Color, type IUniform } from 'three';
import { snowFieldStyle } from '../Snow/snowParticles';
import { seasonalRoles } from '../seasonalRoles';

/**
 * Cold-condition frost (GAME_ART.md "Weather > Frost"): broad painted rime
 * patches over a light veil, with four-ray sparkles that twinkle on the
 * patches. It lives in the lit materials of the ground that frosts: the
 * integrated base-ground weather material (grass, sand, dirt, stone, gravel,
 * their ramps and corners, the terrain rim and verge) and the raised-bed
 * soil. Frost is mixed into the albedo before lighting, so it follows the
 * scene light like snow: ice blue-white at midday, peach at sunrise and
 * lavender at night. Sparkles are mixed into the outgoing light, so they
 * stay bright.
 */

/** The uniforms one frosted material binds; the weather registry owns them. */
export type FrostSurfaceUniforms = {
    /** 0 to 1, from `resolveColdWeather`. */
    intensity: IUniform<number>;
    /** The sparkles' own clock in seconds (`FrostSparkleClock`). */
    sparkleTime: IUniform<number>;
    /** 1 shows the sparkles; 0 under reduced motion. */
    sparkleAmount: IUniform<number>;
};

export function createFrostSurfaceUniforms(): FrostSurfaceUniforms {
    return {
        intensity: { value: 0 },
        sparkleTime: { value: 0 },
        sparkleAmount: { value: 1 },
    };
}

/** The shader draws no frost at or below this intensity. */
const minimumFrostIntensity = 0.001;

/**
 * The values frost draws with, for a picture that is kept and drawn again.
 * Undefined while its sparkles twinkle, because then no two frames are equal.
 */
export function readStillFrostValues({
    intensity,
    sparkleAmount,
}: FrostSurfaceUniforms): readonly number[] | undefined {
    if (intensity.value <= minimumFrostIntensity) return [];
    return sparkleAmount.value > 0 ? undefined : [intensity.value];
}

export function bindFrostSurfaceUniforms(
    uniforms: Record<string, IUniform>,
    frost: FrostSurfaceUniforms,
) {
    uniforms.uGrediceFrostIntensity = frost.intensity;
    uniforms.uGrediceFrostSparkleTime = frost.sparkleTime;
    uniforms.uGrediceFrostSparkleAmount = frost.sparkleAmount;
}

type Rgb = readonly [number, number, number];

function linearAlbedo(role: { albedo: string }): Rgb {
    const color = new Color(role.albedo);
    return [color.r, color.g, color.b];
}

/**
 * Frost colours as linear albedo, from the winter roles in GAME_ART.md
 * "Seasonal roles": rime (`#c6e4f8` on screen), a light ice-blue neutral,
 * and light rime (`#e2f2fe`) for the band at each patch edge and the veil.
 */
export const frostAlbedo = {
    rime: linearAlbedo(seasonalRoles.rime),
    rimeLight: linearAlbedo(seasonalRoles.rimeLight),
};

/** Linear light at a sparkle's centre, before tone mapping: near white. */
const frostSparkleLight: Rgb = [1.15, 1.25, 1.4];

/** Patch and sparkle shape, in world units unless noted. */
export const frostSurfaceStyle = {
    /** Whitening veil over all frosted ground at full strength. */
    veil: 0.13,
    /** How far the veil colour goes from rime toward light rime. */
    veilLight: 0.25,
    /** Rime on a patch at full strength: see-through, the ground shows. */
    patch: 0.38,
    /** How far the band at each patch edge goes toward light rime. */
    band: 0.3,
    /** Patch field threshold from first frost to full (lower is more cover). */
    edge: [0.77, 0.65],
    /** Sparkle cell size and the share of patch cells that hold one. */
    sparkleCell: 0.5,
    sparkleDensity: 0.5,
    /** Half the size of the largest sparkle, in view units. */
    sparkleRadius: 0.085,
    /** Each sparkle twinkles once a cycle, like the snow sparkles. */
    sparkleCycleSeconds: snowFieldStyle.sparkleCycleSeconds,
} as const;

function vec3(value: Rgb) {
    return `vec3(${value.map((channel) => channel.toFixed(4)).join(', ')})`;
}

function float(value: number) {
    return value.toFixed(4);
}

export const frostSurfaceFragmentPars = `
uniform float uGrediceFrostIntensity;
uniform float uGrediceFrostSparkleTime;
uniform float uGrediceFrostSparkleAmount;

float grediceFrostHash(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
}

vec2 grediceFrostHash2(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.xx + p3.yz) * p3.zy);
}

float grediceFrostNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
        mix(grediceFrostHash(i), grediceFrostHash(i + vec2(1.0, 0.0)), u.x),
        mix(
            grediceFrostHash(i + vec2(0.0, 1.0)),
            grediceFrostHash(i + vec2(1.0, 1.0)),
            u.x
        ),
        u.y
    );
}

// Four-ray sparkles that twinkle like the snow sparkles: each world cell
// holds at most one, which grows in, shines and fades once a cycle and then
// moves to a new place in its cell. Shaped in view space, so every sparkle
// stands upright on screen at any camera rotation.
float grediceFrostSparkles(vec3 worldPosition) {
    const float cell = ${float(frostSurfaceStyle.sparkleCell)};
    vec2 id = floor(worldPosition.xz / cell);
    float cycle = uGrediceFrostSparkleTime / ${float(frostSurfaceStyle.sparkleCycleSeconds)} +
        grediceFrostHash(id + 27.1) * 5.0;
    float sparkleRound = mod(floor(cycle), 97.0);
    float phase = fract(cycle);
    float life = smoothstep(0.0, 0.12, phase) * (1.0 - smoothstep(0.16, 0.32, phase));
    float present = step(
        grediceFrostHash(id + 91.3 + sparkleRound * 7.31),
        ${float(frostSurfaceStyle.sparkleDensity)}
    );
    vec2 centre = (id + 0.32 + grediceFrostHash2(id + 3.1 + sparkleRound * 1.97) * 0.36) * cell;
    vec3 offset = vec3(worldPosition.x - centre.x, 0.0, worldPosition.z - centre.y);
    float size = ${float(frostSurfaceStyle.sparkleRadius)} *
        mix(0.65, 1.0, grediceFrostHash(id + 5.7)) * (0.4 + 0.6 * life);
    vec2 q = abs((mat3(viewMatrix) * offset).xy / size);
    float star = pow(q.x, 0.62) + pow(q.y, 0.62) - 1.0;
    float aa = max(fwidth(star), 0.001);
    return present * life * (1.0 - smoothstep(-aa, aa, star));
}
`;

/**
 * Mixes frost into `diffuseColor` before lighting. Leaves the rime amount
 * in `grediceFrostAmount` for the roughness and the sparkle coverage in
 * `grediceFrostSparkle` for the outgoing light. `normalY` is the world
 * normal's up component, `wetness` (0 to 1) washes the frost away and
 * `worldPosition` is a world-space `vec3`.
 */
export function frostSurfaceFragment({
    normalY,
    wetness,
    worldPosition,
}: {
    normalY: string;
    wetness: string;
    worldPosition: string;
}) {
    const [edgeFrom, edgeTo] = frostSurfaceStyle.edge;
    return `
float grediceFrostAmount = 0.0;
float grediceFrostSparkle = 0.0;
if (uGrediceFrostIntensity > ${minimumFrostIntensity}) {
    float frostIntensity = clamp(uGrediceFrostIntensity, 0.0, 1.0);
    // Tops, bevels and banks frost; the soil sides stay bare.
    float frostTop = smoothstep(0.3, 0.75, ${normalY});
    float frostDry = 1.0 - clamp(${wetness}, 0.0, 1.0);
    vec3 frostWorld = ${worldPosition};
    // Broad painted patches in world space, so they run on across blocks.
    float frostField =
        0.74 * grediceFrostNoise(frostWorld.xz) +
        0.26 * grediceFrostNoise(frostWorld.xz * 2.3 + 17.0);
    float frostEdge = mix(${float(edgeFrom)}, ${float(edgeTo)}, frostIntensity);
    float frostPatch = smoothstep(frostEdge - 0.025, frostEdge + 0.025, frostField) *
        min(1.0, frostIntensity * 1.6);
    // A lighter band just inside each patch edge, like a painted mark.
    float frostPatchCore = smoothstep(frostEdge + 0.04, frostEdge + 0.08, frostField);
    vec3 frostRime = ${vec3(frostAlbedo.rime)};
    vec3 frostBand = mix(
        frostRime,
        ${vec3(frostAlbedo.rimeLight)},
        ${float(frostSurfaceStyle.band)}
    );
    float frostVeil = ${float(frostSurfaceStyle.veil)} * frostIntensity;
    float frostCover = ${float(frostSurfaceStyle.patch)} * frostPatch;
    vec3 frostVeilColor = mix(
        frostRime,
        ${vec3(frostAlbedo.rimeLight)},
        ${float(frostSurfaceStyle.veilLight)}
    );
    vec3 frostColor = mix(diffuseColor.rgb, frostVeilColor, frostTop * frostVeil);
    frostColor = mix(
        frostColor,
        mix(frostBand, frostRime, frostPatchCore),
        frostTop * frostCover
    );
    diffuseColor.rgb = mix(diffuseColor.rgb, frostColor, frostDry);
    grediceFrostAmount = frostTop * max(frostVeil, frostCover) * frostDry;
    grediceFrostSparkle = frostTop * frostPatch * frostDry *
        uGrediceFrostSparkleAmount * grediceFrostSparkles(frostWorld);
}
`;
}

/** Rime is matte, like fresh snow. */
export const frostSurfaceRoughnessFragment = `
roughnessFactor = mix(roughnessFactor, 0.85, clamp(grediceFrostAmount, 0.0, 1.0));
`;

/** Sparkles set the light, so they stay bright on rime at every hour. */
export const frostSurfaceSparkleFragment = `
outgoingLight = mix(outgoingLight, ${vec3(frostSparkleLight)}, grediceFrostSparkle);
`;
