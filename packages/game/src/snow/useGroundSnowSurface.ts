import { createContext, useMemo } from 'react';
import { useSnowSurfaceIntegrationState } from '../scene/WeatherSurfaceUniformProvider';
import type { WeatherSurfaceMaterialOptions } from '../scene/weatherSurfaceMaterial';
import {
    type SnowMaterialOptions,
    snowCoverColor,
    useSnowOverlayVisible,
} from './SnowOverlay';
import { resolveSnowSettleAmountRange } from './snowShader';
import { useLocalSnowCoverUniforms } from './useLocalSnowCover';

export const GroundSnowMinCoverageContext = createContext(0.02);
export const groundSnowLift = 0.003;

// Equal ground materials share the same uniforms, including below the tier's
// weather threshold when only the magic snow block can cover them.
const noWeatherSnowAmount = { value: 0 };

export function useGroundSnowSurface({
    snow,
    enabled,
    minCoverage,
    localCoverReached,
    lift,
    terrainTint,
}: {
    snow?: SnowMaterialOptions;
    enabled: boolean;
    minCoverage?: number;
    localCoverReached: boolean;
    lift: number;
    terrainTint?: boolean;
}): WeatherSurfaceMaterialOptions['snow'] {
    const coverageMultiplier = snow?.coverageMultiplier ?? 1;
    const overrideSnow = snow?.overrideSnow;
    const noiseInfluence = snow?.noiseInfluence ?? 0.15;
    const visible = useSnowOverlayVisible({
        coverageMultiplier,
        minCoverage,
        overrideSnow,
    });
    const weatherActive = Boolean(snow) && enabled && visible;
    const { amountUniform, ready } = useSnowSurfaceIntegrationState({
        coverageMultiplier,
        noiseInfluence,
        overrideSnow,
    });
    const localCoverUniforms = useLocalSnowCoverUniforms();

    return useMemo(
        () => ({
            amountUniform: weatherActive ? amountUniform : noWeatherSnowAmount,
            color: snow?.color ?? snowCoverColor,
            enabled: Boolean(snow) && enabled && (visible || localCoverReached),
            lift,
            localCover: {
                multiplier: coverageMultiplier,
                uniforms: localCoverUniforms,
            },
            maxThickness: snow?.maxThickness ?? 0.18,
            noiseInfluence,
            noiseScale: snow?.noiseScale ?? 2.5,
            slopeExponent: snow?.slopeExponent ?? 2.4,
            settleRange: snow?.settleCm
                ? resolveSnowSettleAmountRange(
                      snow.settleCm,
                      coverageMultiplier,
                  )
                : undefined,
            weather: weatherActive && ready,
            verticalTop: snow?.verticalTop,
            terrainTint,
        }),
        [
            amountUniform,
            coverageMultiplier,
            enabled,
            lift,
            localCoverReached,
            localCoverUniforms,
            noiseInfluence,
            ready,
            snow,
            visible,
            weatherActive,
            terrainTint,
        ],
    );
}
