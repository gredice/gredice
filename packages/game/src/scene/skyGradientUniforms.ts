import { Color, Vector2, Vector3 } from 'three';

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

export type SkyGradientUniforms = ReturnType<typeof createSkyGradientUniforms>;
