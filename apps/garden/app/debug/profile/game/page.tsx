import {
    faunaHeavyMockGardenProfile,
    type GameSceneProps,
    isOperationVisualRewardDebugProfile,
    operationVisualRewardDebugProfile,
    operationVisualRewardDebugScenarios,
} from '@gredice/game';
import { getSeasonDebugDates } from '@gredice/game/seasonal-debug';
import { ProfileGameScene } from './ProfileGameScene';
import { resolveGameProfileLeafWind } from './profileAudio';
import {
    createAutumnLaunchFixture,
    resolveAutumnLaunchSize,
} from './profileAutumnLaunch';
import {
    resolveGameProfileDate,
    serializeGameProfileDate,
} from './profileDate';
import { resolveGameProfileFireworks } from './profileFireworks';
import {
    highTargetOperationVisualHighlightTarget,
    resolveGameProfileAdaptiveHigh,
    resolveGameProfileFlags,
    resolveGameProfileGardenAvatar,
    resolveGameProfileOperationVisuals,
    resolveGameProfileSandboxEnabled,
    resolveGameProfileStaticIdle,
    resolveGameProfileStaticSceneCache,
    resolveGameProfileStaticSceneCacheEverywhere,
    resolveGameProfileStaticSceneCacheOcclusionFixture,
    resolveGameProfileWeatherSurface,
} from './profileFlags';
import { resolveMatrixProfileSize } from './profileMatrix';
import {
    gameProfileClearWeather,
    gameProfileCloudyWeather,
    gameProfileFogWeather,
    gameProfileLightRainWeather,
    gameProfilePartlyCloudyWeather,
    gameProfileSnowSparseWeather,
    resolveGameProfileCameraZoom,
    resolveGameProfileWeatherDebug,
} from './profileWeather';

export const instant = false;

type GameProfileSearchParams = Promise<
    Record<string, string | string[] | undefined>
>;

type GameProfileMode =
    | 'baseline'
    | 'cloudy'
    | 'details'
    | 'fog'
    | 'lightrain'
    | 'partly'
    | 'rain'
    | 'snow'
    | 'snow-onset'
    | 'night'
    | 'storm'
    | 'autumn'
    | 'windy'
    | 'mist'
    | 'frost'
    | 'frost-night';

type GameProfileMockGardenProfile = NonNullable<
    GameSceneProps['mockGardenProfile']
>;

function firstValue(value: string | string[] | undefined) {
    return Array.isArray(value) ? value[0] : value;
}

function resolvePositiveInteger(value: string | undefined) {
    if (!value) {
        return null;
    }

    const parsed = Number.parseInt(value, 10);
    return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

function resolveNonNegativeNumber(value: string | undefined) {
    if (!value) {
        return null;
    }

    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

function resolveMode(value: string | undefined): GameProfileMode {
    if (value === 'autum') {
        return 'autumn';
    }

    // Heavy rain is the rain mode; light rain is its own.
    if (value === 'heavyrain') {
        return 'rain';
    }

    if (
        value === 'baseline' ||
        value === 'cloudy' ||
        value === 'details' ||
        value === 'fog' ||
        value === 'lightrain' ||
        value === 'partly' ||
        value === 'rain' ||
        value === 'snow' ||
        value === 'snow-onset' ||
        value === 'night' ||
        value === 'storm' ||
        value === 'autumn' ||
        value === 'windy' ||
        value === 'mist' ||
        value === 'frost' ||
        value === 'frost-night'
    ) {
        return value;
    }

    return 'baseline';
}

function resolveQuality(
    value: string | undefined,
): GameSceneProps['initialQualitySetting'] {
    if (
        value === 'auto' ||
        value === 'low' ||
        value === 'medium' ||
        value === 'high'
    ) {
        return value;
    }

    return undefined;
}

function resolveMockGardenProfile(
    value: string | undefined,
): GameProfileMockGardenProfile {
    if (
        value === 'dense' ||
        value === 'dense-autumn' ||
        value === 'terrain' ||
        value === 'foliage' ||
        value === faunaHeavyMockGardenProfile ||
        value === 'high-target' ||
        value === operationVisualRewardDebugProfile ||
        value === 'plant-heavy'
    ) {
        return value;
    }

    return 'default';
}

function resolveWeather(
    mode: GameProfileMode,
    temperature: number,
): NonNullable<GameSceneProps['weather']> {
    if (mode === 'frost' || mode === 'frost-night') {
        // Cold effects read the air temperature (coldWeather.ts).
        return { ...gameProfileClearWeather, cloudy: 0.1, temperature };
    }

    if (mode === 'mist') {
        return {
            ...gameProfileClearWeather,
            cloudy: 0.6,
            foggy: 1,
            windSpeed: 0.4,
        };
    }

    if (mode === 'cloudy') {
        return gameProfileCloudyWeather;
    }

    if (mode === 'partly') {
        return gameProfilePartlyCloudyWeather;
    }

    if (mode === 'lightrain') {
        return gameProfileLightRainWeather;
    }

    if (mode === 'fog') {
        return gameProfileFogWeather;
    }

    if (mode === 'rain') {
        return {
            cloudy: 0.85,
            rainy: 1,
            snowy: 0,
            foggy: 0.12,
            windSpeed: 0.6,
            windDirection: 90,
            snowAccumulation: 0,
        };
    }

    if (mode === 'snow') {
        return {
            cloudy: 0.75,
            rainy: 0,
            snowy: 0.7,
            foggy: 0.2,
            windSpeed: 0.45,
            windDirection: 45,
            snowAccumulation: 24,
        };
    }

    if (mode === 'snow-onset') {
        // High quality starts rendering snow at 0.02 coverage (0.6 cm).
        // Keep this fixture just above that edge so sparse coverage and
        // skirt continuity remain easy to compare without snow particles.
        // A particle-free breeze keeps bees out of the deterministic
        // high-target actor count.
        return gameProfileSnowSparseWeather;
    }

    if (mode === 'night') {
        return {
            ...gameProfileClearWeather,
            cloudy: 0.1,
            windSpeed: 0.2,
            windDirection: 45,
        };
    }

    if (mode === 'storm') {
        return {
            cloudy: 1,
            rainy: 1,
            snowy: 0,
            foggy: 0.35,
            thundery: 1,
            windSpeed: 3,
            windDirection: 135,
            snowAccumulation: 0,
        };
    }

    if (mode === 'autumn') {
        return {
            ...gameProfileClearWeather,
            cloudy: 0.35,
            foggy: 0.08,
            windSpeed: 0.7,
            windDirection: 270,
        };
    }

    if (mode === 'windy') {
        return {
            ...gameProfileClearWeather,
            cloudy: 0.45,
            foggy: 0.04,
            windSpeed: 2.4,
            windDirection: 235,
        };
    }

    return gameProfileClearWeather;
}

function resolveFreezeTime(mode: GameProfileMode) {
    const dates = getSeasonDebugDates();
    const date =
        mode === 'autumn'
            ? dates.earlyAutumn
            : mode === 'frost' || mode === 'frost-night'
              ? dates.winter
              : dates.summer;
    if (mode === 'mist') date.setHours(8, 0);
    if (mode === 'night' || mode === 'frost-night') date.setHours(22, 30);
    if (mode === 'storm') date.setHours(18, 30);
    if (mode === 'autumn') date.setHours(16, 30);
    return date;
}

function OperationRewardDebugOverlay() {
    return (
        <aside
            className="pointer-events-auto absolute inset-x-4 bottom-4 max-h-[36vh] overflow-auto rounded-lg border border-neutral-800 bg-neutral-950/90 p-4 text-white shadow-2xl backdrop-blur"
            data-operation-reward-debug-panel="1"
        >
            <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between sm:gap-4">
                <span className="shrink-0 text-base font-semibold">
                    Operation reward matrix
                </span>
                <span className="max-w-3xl text-xs text-neutral-400">
                    Each operation is resolved from attributes.visualReward and
                    rendered as before/after beds.
                </span>
            </div>
            <div className="mt-4 grid gap-2 md:grid-cols-3 xl:grid-cols-5">
                {operationVisualRewardDebugScenarios.map((scenario) => (
                    <div
                        key={scenario.kind}
                        className="rounded-md border border-neutral-800 bg-neutral-900/80 p-3"
                    >
                        <div className="flex items-center justify-between gap-3">
                            <span className="text-sm font-semibold">
                                {scenario.title}
                            </span>
                            <code className="rounded bg-neutral-950 px-1.5 py-0.5 font-mono text-[11px] text-neutral-400">
                                {scenario.kind} #{scenario.operationId}
                            </code>
                        </div>
                        <div className="mt-2 grid gap-2">
                            {[scenario.before, scenario.after].map((state) => (
                                <div
                                    key={`${scenario.kind}-${state.label}`}
                                    className="rounded border border-neutral-800 bg-neutral-950/70 p-2"
                                >
                                    <span className="block text-[11px] font-semibold uppercase text-neutral-500">
                                        {state.label} bed {state.raisedBedId}
                                    </span>
                                    <span className="mt-1 block text-xs text-neutral-300">
                                        {state.state}
                                    </span>
                                </div>
                            ))}
                        </div>
                    </div>
                ))}
            </div>
        </aside>
    );
}

export default async function GameProfilePage({
    searchParams,
}: {
    searchParams: GameProfileSearchParams;
}) {
    const params = await searchParams;
    const renderer = firstValue(params.renderer);
    const mode = resolveMode(firstValue(params.mode));
    const fixedTimeSeconds = resolveNonNegativeNumber(
        firstValue(params.fixedTimeSeconds),
    );
    const profileWebGpuStaticPackets = renderer === 'webgpu';
    const profileNativeWebGpu = renderer === 'webgpu-native';
    const profileOpaqueRenderer =
        mode === 'details' && fixedTimeSeconds !== null
            ? renderer === 'webgpu-opaque'
                ? 'webgpu'
                : renderer === 'webgl-opaque'
                  ? 'webgl'
                  : undefined
            : undefined;
    const rendererPreviewActive =
        profileWebGpuStaticPackets || Boolean(profileOpaqueRenderer);
    const autumnLaunchSize = resolveAutumnLaunchSize(
        firstValue(params.autumnLaunch),
    );
    const autumnLaunchFixture = autumnLaunchSize
        ? createAutumnLaunchFixture(autumnLaunchSize)
        : null;
    const renderDetails = firstValue(params.details) !== '0';
    const deferDetails =
        !rendererPreviewActive &&
        renderDetails &&
        firstValue(params.deferDetails) === '1';
    const showLegend = firstValue(params.legend) !== '0';
    const soundEnabled = firstValue(params.sound) === '1';
    const leafWind = resolveGameProfileLeafWind(firstValue(params.leafWind));
    const showHud = firstValue(params.hud) === '1';
    const showDebugHud = firstValue(params.debugHud) === '1';
    const enableControls = firstValue(params.controls) === '1';
    const cameraProfile = firstValue(params.cameraProfile) === '1';
    const gardenSwitchProfile = firstValue(params.gardenSwitch) === '1';
    const lifecycleProfile = firstValue(params.lifecycle) === '1';
    const staticIdleProfile = resolveGameProfileStaticIdle(
        firstValue(params.staticIdle),
    );
    const continuousRenderLeasesEnabled = true;
    const mockGardenProfile = resolveMockGardenProfile(
        firstValue(params.profile),
    );
    const profileFaunaEffects =
        mode === 'details' &&
        mockGardenProfile === 'dense' &&
        firstValue(params.activity) === 'fauna-effects'
            ? firstValue(params.activityClock) === 'stepped'
                ? 'stepped'
                : 'live'
            : undefined;
    const closeupRaisedBedId = resolvePositiveInteger(
        firstValue(params.closeupRaisedBedId),
    );
    const outlineProfile = firstValue(params.outline) === '1';
    const placementProfile = firstValue(params.placement) === '1';
    const operationVisuals =
        mockGardenProfile === 'high-target' &&
        resolveGameProfileOperationVisuals(firstValue(params.operationVisuals));
    const gardenAvatar = resolveGameProfileGardenAvatar(
        firstValue(params.avatar),
    );
    // `newYear=1` offers the New Year fireworks outside their three nights, as
    // the flag does. `newYearAt=<seconds>` starts the show at that second of
    // it once the garden is ready: 0 is the flight down, 9 the countdown, 19
    // the first firework, 130.5 the big shell and 139 the end. Add
    // `fixedTimeSeconds=0` to hold it there for a picture, or `sound=1` to
    // hear it.
    const newYearAt = resolveNonNegativeNumber(firstValue(params.newYearAt));
    const newYear = firstValue(params.newYear) === '1' || newYearAt !== null;
    const debugGameFlags = {
        ...(newYear && { enableNewYearFireworksFlag: true }),
        ...resolveGameProfileFlags(
            firstValue(params.weatherSurface),
            firstValue(params.avatar),
            mockGardenProfile !== 'fauna-heavy',
            firstValue(params.meadow),
            {
                swamp: firstValue(params.swamp),
                sand: firstValue(params.sand),
                soil: firstValue(params.soil),
                trees: firstValue(params.trees),
                plants: firstValue(params.plants),
                stone: firstValue(params.stone),
            },
        ),
        enableGardenStaticCacheEverywhereFlag:
            resolveGameProfileStaticSceneCacheEverywhere(
                firstValue(params.staticSceneCache),
            ),
    };
    const staticSceneCacheMode = rendererPreviewActive
        ? 'legacy'
        : resolveGameProfileStaticSceneCache(
              firstValue(params.staticSceneCache),
          );
    const staticSceneCacheOcclusionFixture =
        staticSceneCacheMode === 'cache' &&
        resolveGameProfileStaticSceneCacheOcclusionFixture(
            firstValue(params.staticSceneCacheOcclusionFixture),
        );
    const weatherSurfaceMode = resolveGameProfileWeatherSurface(
        firstValue(params.weatherSurface),
    );
    const adaptiveHigh = resolveGameProfileAdaptiveHigh(
        firstValue(params.adaptiveHigh),
    );
    const isOperationRewardDebug =
        isOperationVisualRewardDebugProfile(mockGardenProfile);
    const quality = resolveQuality(firstValue(params.quality));
    // `temperature=` sets the air temperature of the frost modes (°C); blank
    // keeps the -5 °C default and an explicit 0 stays 0.
    const temperatureParam = firstValue(params.temperature)?.trim();
    const frostTemperature = temperatureParam ? Number(temperatureParam) : -5;
    const weather = resolveWeather(
        mode,
        Number.isFinite(frostTemperature) ? frostTemperature : -5,
    );
    const freezeTime = resolveGameProfileDate(
        firstValue(params.date),
        resolveFreezeTime(mode),
    );
    const matrixProfileSize = resolveMatrixProfileSize(
        firstValue(params.matrixProfile),
    );
    const cacheClearanceWitness = firstValue(params.staticCacheWitness) === '1';
    const sandboxEnabled = resolveGameProfileSandboxEnabled({
        controls: enableControls,
        debugHud: showDebugHud,
        hud: showHud,
        measurement:
            Boolean(matrixProfileSize || autumnLaunchSize) ||
            cacheClearanceWitness ||
            cameraProfile ||
            lifecycleProfile ||
            staticIdleProfile ||
            fixedTimeSeconds !== null ||
            closeupRaisedBedId !== null ||
            outlineProfile ||
            placementProfile ||
            operationVisuals ||
            isOperationRewardDebug ||
            staticSceneCacheOcclusionFixture,
    });
    const cameraZoom = resolveGameProfileCameraZoom(firstValue(params.zoom));
    const weatherDebug = resolveGameProfileWeatherDebug({
        hideWeather: firstValue(params.hideWeather),
        lightning: firstValue(params.lightning),
        reducedMotion: firstValue(params.reducedMotion),
        weatherInspect: firstValue(params.weatherInspect),
    });

    return (
        <main
            data-game-profile-matrix={matrixProfileSize ? '1' : undefined}
            className="relative h-screen w-screen overflow-hidden bg-game-sky"
            data-game-profile-mode={mode}
            data-game-profile-autumn-launch={
                autumnLaunchFixture
                    ? JSON.stringify(autumnLaunchFixture.stats)
                    : undefined
            }
            data-game-profile-date={serializeGameProfileDate(freezeTime)}
            data-game-profile-comparison-contract-version={
                process.env.NEXT_PUBLIC_GAME_PROFILE_COMPARISON_CONTRACT_VERSION
            }
            data-game-profile-controls={enableControls ? '1' : '0'}
            data-game-profile-details={renderDetails ? '1' : '0'}
            data-game-profile-fixed-time-seconds={fixedTimeSeconds ?? undefined}
            data-game-profile-debug-hud={showDebugHud ? '1' : '0'}
            data-game-profile-hud={showHud ? '1' : '0'}
            data-game-profile-garden-profile={mockGardenProfile}
            data-game-profile-garden-switch={gardenSwitchProfile ? '1' : '0'}
            data-game-profile-lifecycle={lifecycleProfile ? '1' : '0'}
            data-game-profile-meadow={
                debugGameFlags.enableGardenMeadowFlag ? '1' : '0'
            }
            data-game-profile-quality={quality ?? 'auto'}
            data-game-profile-adaptive-high={adaptiveHigh ? '1' : '0'}
            data-game-profile-avatar={gardenAvatar ? '1' : '0'}
            data-game-profile-closeup-raised-bed-id={
                closeupRaisedBedId ?? undefined
            }
            data-game-profile-outline={outlineProfile ? '1' : '0'}
            data-game-profile-sound={soundEnabled ? '1' : '0'}
            data-game-profile-placement={placementProfile ? '1' : '0'}
            data-game-profile-operation-visuals={operationVisuals ? '1' : '0'}
            data-game-profile-static-scene-cache={staticSceneCacheMode}
            data-game-profile-static-idle={staticIdleProfile ? '1' : '0'}
            data-game-profile-continuous-render-leases={
                continuousRenderLeasesEnabled ? '1' : '0'
            }
            data-game-profile-static-scene-cache-occlusion-fixture={
                staticSceneCacheOcclusionFixture ? '1' : '0'
            }
            data-game-profile-source-commit={
                process.env.NEXT_PUBLIC_GAME_PROFILE_SOURCE_COMMIT
            }
            data-game-profile-source-dirty={
                process.env.NEXT_PUBLIC_GAME_PROFILE_SOURCE_DIRTY
            }
            data-game-profile-weather-surface={weatherSurfaceMode}
            data-game-profile-weather-debug={
                weatherDebug ? JSON.stringify(weatherDebug) : undefined
            }
            data-game-profile-operation-visual-highlight-raised-bed-id={
                operationVisuals
                    ? highTargetOperationVisualHighlightTarget.raisedBedId
                    : undefined
            }
            data-game-profile-operation-visual-highlight-field-id={
                operationVisuals
                    ? highTargetOperationVisualHighlightTarget.fieldId
                    : undefined
            }
            data-game-profile-operation-visual-highlight-position-index={
                operationVisuals
                    ? highTargetOperationVisualHighlightTarget.positionIndex
                    : undefined
            }
        >
            <ProfileGameScene
                {...(sandboxEnabled ? { sandboxEnabled } : {})}
                matrixProfileSize={matrixProfileSize}
                cacheClearanceWitnessMode={
                    cacheClearanceWitness ? mode : undefined
                }
                cameraZoom={cameraZoom}
                adaptiveHighQuality={adaptiveHigh}
                authenticatedGardenQueriesEnabled={false}
                autumnLaunchSize={autumnLaunchSize ?? undefined}
                key={mode}
                className="h-full w-full"
                dayNightCycleDisabled={false}
                flags={debugGameFlags}
                foliageStyle={firstValue(params.foliage)}
                showFoliagePicker={
                    mockGardenProfile === 'foliage' &&
                    showLegend &&
                    enableControls
                }
                fireworks={resolveGameProfileFireworks({
                    at: firstValue(params.at),
                    count: firstValue(params.count),
                    fire: firstValue(params.fire),
                    hold: firstValue(params.hold),
                    point: firstValue(params.point),
                })}
                showFireworksPicker={showLegend}
                fixedTimeSeconds={fixedTimeSeconds ?? undefined}
                freezeTime={serializeGameProfileDate(freezeTime)}
                debugHud={showDebugHud}
                debugNewYearShowAt={newYearAt ?? undefined}
                gardenSwitchEnabled={gardenSwitchProfile}
                hideHud={!showHud}
                initialQualitySetting={quality}
                enableGameProfileController={
                    profileNativeWebGpu ||
                    Boolean(autumnLaunchSize) ||
                    adaptiveHigh ||
                    cameraProfile ||
                    gardenSwitchProfile ||
                    lifecycleProfile ||
                    staticIdleProfile ||
                    mockGardenProfile === 'fauna-heavy' ||
                    closeupRaisedBedId !== null ||
                    outlineProfile ||
                    placementProfile ||
                    operationVisuals
                }
                enableStaticOpaqueSceneCacheOcclusionFixture={
                    staticSceneCacheOcclusionFixture
                }
                continuousRenderLeasesEnabled={continuousRenderLeasesEnabled}
                mockGarden
                mockGardenProfile={mockGardenProfile}
                noControls={!enableControls}
                noSound={!soundEnabled}
                coordinateInitialReveal={deferDetails}
                renderDetails={deferDetails ? undefined : renderDetails}
                profileNativeWebGpu={profileNativeWebGpu}
                profileWebGpuStaticPackets={profileWebGpuStaticPackets}
                profileOpaqueRenderer={profileOpaqueRenderer}
                profileFaunaEffects={profileFaunaEffects}
                staticOpaqueSceneCache={staticSceneCacheMode === 'cache'}
                weather={
                    leafWind === undefined
                        ? weather
                        : { ...weather, windSpeed: leafWind }
                }
                weatherDebug={weatherDebug}
                winterMode={mode === 'snow' ? 'winter' : 'summer'}
                zoom={isOperationRewardDebug ? 'far' : 'normal'}
            />
            {isOperationRewardDebug && showLegend ? (
                <OperationRewardDebugOverlay />
            ) : null}
        </main>
    );
}
