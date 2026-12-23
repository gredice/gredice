import type { Material, MeshStandardMaterial } from 'three';
import { getRainWetSheenColorUniform } from '../rain/rainWetSheen';
import { inertLocalSnowCoverUniforms } from '../snow/localSnowCover';
import { getMaterialShaderHooksWithoutCloudShadowAttenuation } from './cloudShadowAttenuation';
import { readStillFrostValues } from './cold/frostSurfaceShader';
import {
    createIntegratedWeatherSurfaceMaterial,
    type WeatherSurfaceMaterialOptions,
} from './weatherSurfaceMaterial';

export type MaterialShaderHooks = Pick<
    Material,
    'onBeforeCompile' | 'customProgramCacheKey'
>;

const overlays = new WeakMap<
    Material['onBeforeCompile'],
    {
        cacheKey: Material['customProgramCacheKey'];
        source: MaterialShaderHooks;
        isInactive: () => boolean;
        readStillValues?: () => readonly number[] | undefined;
    }
>();

/** A known shader decorator can be ignored in fixed-time, dry material replay
 * only when its current uniform values make it an identity operation. */
export function registerInactiveMaterialShader(
    overlay: MaterialShaderHooks,
    source: MaterialShaderHooks,
    isInactive: () => boolean,
    readStillValues?: () => readonly number[] | undefined,
) {
    overlays.set(overlay.onBeforeCompile, {
        cacheKey: overlay.customProgramCacheKey,
        source,
        isInactive,
        readStillValues,
    });
}

/**
 * The shader under a known decorator, and the values that the decorator draws
 * with and that can change after it is made, for a picture that is kept and
 * drawn again. Undefined for any other shader, and while the decorator changes
 * by itself from frame to frame.
 */
export function readStillMaterialOverlay(hooks: MaterialShaderHooks) {
    const overlay = overlays.get(hooks.onBeforeCompile);
    if (overlay?.cacheKey !== hooks.customProgramCacheKey) return undefined;
    const values = overlay.readStillValues?.();
    return values && { source: overlay.source, values };
}

export function unwrapInactiveMaterialShaders(hooks: MaterialShaderHooks) {
    let source = hooks;
    let overlay = overlays.get(source.onBeforeCompile);
    while (
        overlay &&
        overlay.cacheKey === source.customProgramCacheKey &&
        overlay.isInactive()
    ) {
        source = overlay.source;
        overlay = overlays.get(source.onBeforeCompile);
    }
    return source;
}

/** Neither the wet look nor settled snow moves by itself, but frost twinkles. */
function readStillWeatherValues({
    frost,
    rain,
    snow,
}: WeatherSurfaceMaterialOptions): readonly number[] | undefined {
    const values: number[] = [];
    if (rain.enabled) {
        const frostValues = frost ? readStillFrostValues(frost) : [];
        if (!frostValues) return undefined;
        const { b, g, r } = getRainWetSheenColorUniform().value;
        values.push(rain.wetnessUniform.value, r, g, b, ...frostValues);
    }
    if (snow.enabled) {
        const {
            uGrediceLocalSnowAmounts: amounts,
            uGrediceLocalSnowAreaCount: { value: count },
            uGrediceLocalSnowAreas: areas,
        } = snow.localCover?.uniforms ?? inertLocalSnowCoverUniforms;
        values.push(
            snow.amountUniform.value,
            count,
            ...amounts.value.subarray(0, count),
            ...areas.value.subarray(0, count * 4),
        );
    }
    return values;
}

/** Retain the source of the authored weather material for the dry preview and
 * for the static scene cache. */
export function createWeatherSurfaceMaterialWithInactiveShader(
    source: MeshStandardMaterial,
    options: WeatherSurfaceMaterialOptions,
) {
    const material = createIntegratedWeatherSurfaceMaterial(source, options);
    const hooks = getMaterialShaderHooksWithoutCloudShadowAttenuation(source);
    registerInactiveMaterialShader(
        material,
        hooks,
        () => {
            const localSnow = options.snow.localCover?.uniforms;
            return (
                (!options.rain.enabled ||
                    (options.rain.wetnessUniform.value === 0 &&
                        (options.frost?.intensity.value ?? 0) === 0)) &&
                (!options.snow.enabled ||
                    (options.snow.amountUniform.value === 0 &&
                        (localSnow?.uGrediceLocalSnowAreaCount.value ?? 0) ===
                            0))
            );
        },
        () => readStillWeatherValues(options),
    );
    return material;
}
