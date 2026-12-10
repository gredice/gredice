import type { Material, MeshStandardMaterial } from 'three';
import { getMaterialShaderHooksWithoutCloudShadowAttenuation } from './cloudShadowAttenuation';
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
    }
>();

/** A known shader decorator can be ignored in fixed-time, dry material replay
 * only when its current uniform values make it an identity operation. */
export function registerInactiveMaterialShader(
    overlay: MaterialShaderHooks,
    source: MaterialShaderHooks,
    isInactive: () => boolean,
) {
    overlays.set(overlay.onBeforeCompile, {
        cacheKey: overlay.customProgramCacheKey,
        source,
        isInactive,
    });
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

/** Retain the source of the authored weather material for the dry preview. */
export function createWeatherSurfaceMaterialWithInactiveShader(
    source: MeshStandardMaterial,
    options: WeatherSurfaceMaterialOptions,
) {
    const material = createIntegratedWeatherSurfaceMaterial(source, options);
    const hooks = getMaterialShaderHooksWithoutCloudShadowAttenuation(source);
    registerInactiveMaterialShader(material, hooks, () => {
        const localSnow = options.snow.localCover?.uniforms;
        return (
            (!options.rain.enabled ||
                (options.rain.wetnessUniform.value === 0 &&
                    (options.frost?.intensity.value ?? 0) === 0)) &&
            (!options.snow.enabled ||
                (options.snow.amountUniform.value === 0 &&
                    (localSnow?.uGrediceLocalSnowAreaCount.value ?? 0) === 0))
        );
    });
    return material;
}
