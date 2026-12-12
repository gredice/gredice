import { Color, DoubleSide, Vector2, Vector3 } from 'three';
import {
    positionGeometry,
    uniform,
    uv,
    varying,
    wgsl,
    wgslFn,
} from 'three/tsl';
import { ConvertNode, MeshBasicNodeMaterial } from 'three/webgpu';

export function createSkyGradientUniforms() {
    return {
        uAspect: { value: 1 },
        uWorldSky: { value: 0 },
        uZenithColor: { value: new Color('#e6f6ff') },
        uUpperColor: { value: new Color('#f1f3ea') },
        uHorizonColor: { value: new Color('#fff9ea') },
        uLowerColor: { value: new Color('#fff9ea') },
        uSunGlowColor: { value: new Color('#fff1bd') },
        uMoonGlowColor: { value: new Color('#d9e8ff') },
        uSunGlowIntensity: { value: 0 },
        uMoonGlowIntensity: { value: 0 },
        uSunPosition: { value: new Vector2() },
        uMoonPosition: { value: new Vector2() },
        uSunDirection: { value: new Vector3(0, 1, 0) },
        uMoonDirection: { value: new Vector3(0, 1, 0) },
    };
}

type SkyGradientUniforms = ReturnType<typeof createSkyGradientUniforms>;

const glowAt = wgsl(`
fn grediceSkyGlowAt(p: vec2f, center: vec2f, radius: f32, aspect: f32) -> f32 {
    let delta = (p - center) * vec2f(aspect, 1.0);
    return 1.0 - smoothstep(radius * 0.24, radius, length(delta));
}`);

const skyGradient = wgslFn(
    `
fn grediceSkyGradient(
    coords: vec2f, direction: vec3f, aspect: f32, worldSky: f32,
    zenith: vec3f, upper: vec3f, horizon: vec3f, lower: vec3f,
    sunColor: vec3f, moonColor: vec3f, sunIntensity: f32, moonIntensity: f32,
    sunPosition: vec2f, moonPosition: vec2f, sunDirection: vec3f, moonDirection: vec3f
) -> vec4f {
    let skyDirection = normalize(direction);
    let worldY = clamp(0.42 + asin(clamp(skyDirection.y, -1.0, 1.0)) / 3.14159265 * 4.2, 0.0, 1.0);
    let y = mix(clamp(coords.y, 0.0, 1.0), worldY, worldSky);
    var rgb = mix(lower, horizon, smoothstep(0.0, 0.42, y));
    rgb = mix(rgb, upper, smoothstep(0.38, 0.84, y));
    rgb = mix(rgb, zenith, smoothstep(0.76, 1.0, y));
    let p = coords * 2.0 - 1.0;
    let sunDistance = 1.0 - dot(skyDirection, normalize(sunDirection));
    let moonDistance = 1.0 - dot(skyDirection, normalize(moonDirection));
    let sunGlow = mix(grediceSkyGlowAt(p, sunPosition, 0.95, aspect), 1.0 - smoothstep(0.015, 0.24, sunDistance), worldSky);
    let sunCore = mix(grediceSkyGlowAt(p, sunPosition, 0.36, aspect), 1.0 - smoothstep(0.0015, 0.035, sunDistance), worldSky);
    let moonGlow = mix(grediceSkyGlowAt(p, moonPosition, 0.58, aspect), 1.0 - smoothstep(0.008, 0.12, moonDistance), worldSky);
    rgb = mix(rgb, sunColor, clamp(sunGlow * sunIntensity, 0.0, 1.0));
    rgb = mix(rgb, sunColor, clamp(sunCore * sunIntensity * 0.5, 0.0, 1.0));
    rgb = mix(rgb, moonColor, clamp(moonGlow * moonIntensity, 0.0, 1.0));
    return vec4f(rgb, 1.0);
}`,
    [glowAt],
);

export function createNativeSkyGradient(uniforms: SkyGradientUniforms) {
    const material = new MeshBasicNodeMaterial({
        depthTest: false,
        depthWrite: false,
        fog: false,
        side: DoubleSide,
        toneMapped: false,
    });
    const { uAspect, uWorldSky, uSunGlowIntensity, uMoonGlowIntensity } =
        uniforms;
    material.fragmentNode = new ConvertNode<'vec4'>(
        skyGradient({
            coords: uv(),
            direction: varying(positionGeometry),
            aspect: uniform(uAspect.value).onRenderUpdate(() => uAspect.value),
            worldSky: uniform(uWorldSky.value).onRenderUpdate(
                () => uWorldSky.value,
            ),
            zenith: uniform(uniforms.uZenithColor.value),
            upper: uniform(uniforms.uUpperColor.value),
            horizon: uniform(uniforms.uHorizonColor.value),
            lower: uniform(uniforms.uLowerColor.value),
            sunColor: uniform(uniforms.uSunGlowColor.value),
            moonColor: uniform(uniforms.uMoonGlowColor.value),
            sunIntensity: uniform(uSunGlowIntensity.value).onRenderUpdate(
                () => uSunGlowIntensity.value,
            ),
            moonIntensity: uniform(uMoonGlowIntensity.value).onRenderUpdate(
                () => uMoonGlowIntensity.value,
            ),
            sunPosition: uniform(uniforms.uSunPosition.value),
            moonPosition: uniform(uniforms.uMoonPosition.value),
            sunDirection: uniform(uniforms.uSunDirection.value),
            moonDirection: uniform(uniforms.uMoonDirection.value),
        }),
        'vec4',
    );
    return Object.assign(material, { uniforms });
}
