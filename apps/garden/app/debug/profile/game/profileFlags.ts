import type { GameSceneProps } from '@gredice/game';

export type GameProfileStaticSceneCacheMode = 'cache' | 'legacy';
export type GameProfileWeatherSurfaceMode = 'integrated' | 'legacy';
export const highTargetOperationVisualHighlightTarget = {
    fieldId: 201,
    positionIndex: 0,
    raisedBedId: 2,
} as const;

export function resolveGameProfileAdaptiveHigh(value: string | undefined) {
    return value === '1';
}

export function resolveGameProfileGardenAvatar(value: string | undefined) {
    return value === '1';
}

export function resolveGameProfileOperationVisuals(value: string | undefined) {
    return value === '1';
}

/** Resource barriers require the existing renderer and per-root receipt telemetry. */
export function resolveGameProfileControllerEnabled(
    enabled: boolean | undefined,
    cacheClearanceWitnessMode?: string,
) {
    return Boolean(enabled || cacheClearanceWitnessMode);
}

export function resolveGameProfileSandboxEnabled({
    controls,
    debugHud,
    hud,
    measurement,
}: {
    controls: boolean;
    debugHud: boolean;
    hud: boolean;
    measurement: boolean;
}) {
    return controls && debugHud && hud && !measurement;
}

export function getGameProfileSandboxStorageKey(
    profile: GameSceneProps['mockGardenProfile'],
    winterMode: GameSceneProps['winterMode'],
) {
    const key = `gredice.debug.profile.v1.${profile ?? 'default'}`;
    return winterMode && winterMode !== 'summer' ? `${key}.${winterMode}` : key;
}

export function resolveGameProfileStaticSceneCache(
    value: string | undefined,
): GameProfileStaticSceneCacheMode {
    return value === 'legacy' ? 'legacy' : 'cache';
}

/** Browsers without timer queries draw live unless this opts them in. */
export function resolveGameProfileStaticSceneCacheEverywhere(
    value: string | undefined,
) {
    return value === 'everywhere';
}

export function resolveGameProfileStaticSceneCacheOcclusionFixture(
    value: string | undefined,
) {
    return value === '1';
}

export function resolveGameProfileStaticIdle(value: string | undefined) {
    return value === '1';
}

export function resolveGameProfileWeatherSurface(
    value: string | undefined,
): GameProfileWeatherSurfaceMode {
    return value === 'legacy' ? 'legacy' : 'integrated';
}

export function resolveGameProfileFlags(
    weatherSurface: string | undefined,
    gardenAvatar?: string,
    debugTelemetry = true,
    meadow?: string,
    details: {
        swamp?: string;
        sand?: string;
        soil?: string;
        trees?: string;
        plants?: string;
        stone?: string;
    } = {},
    chunkyPlants?: string,
) {
    const weatherSurfaceMode = resolveGameProfileWeatherSurface(weatherSurface);

    return {
        enableDebugHudFlag: debugTelemetry,
        enableGardenMeadowFlag: meadow === '1',
        enableGardenSwampDetailsFlag: details.swamp === '1',
        enableGardenSandDetailsFlag: details.sand === '1',
        enableGardenSoilDetailsFlag: details.soil === '1',
        ...(details.trees !== undefined && {
            enableGardenTreeDetailsFlag: details.trees === '1',
        }),
        ...(details.plants !== undefined && {
            enableGardenPlantDetailsFlag: details.plants === '1',
        }),
        enableGardenStoneDetailsFlag: details.stone === '1',
        enableGardenChunkyPlantsFlag: chunkyPlants !== '0',

        enableGardenAvatarFlag: resolveGameProfileGardenAvatar(gardenAvatar),
        enableIntegratedWeatherSurfacesFlag:
            weatherSurfaceMode === 'integrated',
    } satisfies NonNullable<GameSceneProps['flags']>;
}
