'use client';

import { useThree } from '@react-three/fiber';
import {
    createContext,
    type PropsWithChildren,
    useContext,
    useEffect,
    useMemo,
    useSyncExternalStore,
} from 'react';
import { OrthographicCamera } from 'three';
import type { GardenStack } from '../../types/Stack';
import { useGameStateStore } from '../../useGameState';
import { resolveIslandFoggy } from '../atmosphereLighting';
import type { GameQualityProfile } from '../gameQuality';
import { SceneBlockDataContext } from '../SceneBlockDataContext';
import { type EnvironmentWeather, resolveWeatherStorm } from '../weatherBlend';
import { resolveMistRollAmount } from './fog/mistRollLayout';
import {
    createGardenFootprintBlockLookup,
    projectGardenFootprint,
    resolveGardenFootprintVolumes,
} from './gardenFootprint';
import { layoutSky } from './skyLayout';
import {
    useWeatherReducedMotion,
    WeatherReducedMotionOverrideContext,
} from './useWeatherReducedMotion';
import { createWeatherCamera } from './weatherCamera';
import {
    isWeatherHiddenLayer,
    type WeatherDebugOptions,
    type WeatherHiddenLayer,
    type WeatherLightningDebug,
} from './weatherDebug';
import { createWeatherProjection } from './weatherProjection';
import { type ResolvedWeatherRoles, resolveWeatherRoles } from './weatherRoles';
import {
    resolveViewAreaScale,
    resolveWeatherTierCaps,
    type WeatherTierCaps,
} from './weatherTierCaps';
import { resolveWindClass, resolveWindDirectionDegrees } from './windClass';

/** Blended weather amounts every layer reads. */
export type WeatherFrameAmounts = {
    cloudy: number;
    foggy: number;
    rainy: number;
    snowy: number;
    /** Discrete thunder flag: the bolt starts and stops at once. */
    thundery: number;
    /** Damped storm amount, 0 to 1: the violet storm tint follows it. */
    storm: number;
    /** The one wind scale, class 0 to 4 (`windClass.ts`). */
    windClass: number;
    /** Wind direction in degrees (`resolveWindVector` for a vector). */
    windDirection: number;
    /** Snow lying on the ground, 0 to 1 (from accumulation, not snowfall). */
    snowCover: number;
};

export { resolveWeatherViewBasis, type WeatherView } from './weatherCamera';

export type WeatherFrame = {
    amounts: WeatherFrameAmounts;
    roles: ResolvedWeatherRoles;
    caps: WeatherTierCaps;
    reducedMotion: boolean;
    /** Visual time of day, 0 to 1. */
    timeOfDay: number;
    /**
     * `avatar` is the third- and first-person perspective view: sky props
     * and the band are off there; particles and ground effects stay.
     */
    cameraMode: 'orthographic' | 'avatar';
    /** The canvas pixel area over 1280 × 800, for particle counts. */
    viewAreaScale: number;
    camera: ReturnType<typeof createWeatherCamera>;
    readProjection: ReturnType<typeof createWeatherProjection>;
    debug: {
        hidden: ReadonlySet<WeatherHiddenLayer>;
        lightning: WeatherLightningDebug | null;
    };
};

const WeatherFrameContext = createContext<WeatherFrame | null>(null);

/** The weather frame; only inside `WeatherFrameProvider`. */
export function useWeatherFrame() {
    const frame = useContext(WeatherFrameContext);
    if (frame === null) {
        throw new Error('Missing WeatherFrameProvider in the tree');
    }
    return frame;
}

/** The weather frame, or null outside `WeatherFrameProvider`. */
export function useOptionalWeatherFrame() {
    return useContext(WeatherFrameContext);
}

export function isWeatherLayerHidden(
    frame: Pick<WeatherFrame, 'debug'>,
    layer: WeatherHiddenLayer,
) {
    return frame.debug.hidden.has(layer);
}

/** Only zoom and axis changes affect the field uniforms. */
export function useWeatherField(frame: WeatherFrame) {
    const store = useGameStateStore();
    return useSyncExternalStore(
        store.subscribe,
        frame.camera.readField,
        frame.camera.readField,
    );
}

type WeatherFrameProviderProps = PropsWithChildren<{
    debug?: WeatherDebugOptions;
    quality: GameQualityProfile;
    /** Snow lying on the ground, 0 to 1. */
    snowCover: number;
    stacks: readonly GardenStack[] | undefined;
    timeOfDay: number;
    /** Blended weather (`useBlendedWeather`). */
    weather: EnvironmentWeather | undefined;
}>;

/**
 * One frame of shared weather state for every weather layer: blended
 * amounts, roles, tier caps, reduced motion, the view, the garden footprint
 * and the sky layout. Everything is memoised on its inputs, so a still
 * camera and settled weather cost nothing per frame.
 */
export function WeatherFrameProvider({
    debug,
    ...props
}: WeatherFrameProviderProps) {
    return (
        <WeatherReducedMotionOverrideContext.Provider
            value={debug?.reducedMotion ?? null}
        >
            <WeatherFrameValueProvider debug={debug} {...props} />
        </WeatherReducedMotionOverrideContext.Provider>
    );
}

function WeatherFrameValueProvider({
    children,
    debug,
    quality,
    snowCover,
    stacks,
    timeOfDay,
    weather,
}: WeatherFrameProviderProps) {
    const camera = useThree((state) => state.camera);
    const width = useThree((state) => state.size.width);
    const height = useThree((state) => state.size.height);
    const store = useGameStateStore();
    const weatherCamera = useMemo(
        () =>
            createWeatherCamera(
                camera,
                { width, height },
                () => store.getState().gameCameraSnapshot,
            ),
        [camera, height, store, width],
    );
    const blockData = useContext(SceneBlockDataContext)?.data;
    const reducedMotion = useWeatherReducedMotion();

    const cloudy = weather?.cloudy ?? 0;
    const foggy = weather?.foggy ?? 0;
    const rainy = weather?.rainy ?? 0;
    const snowy = weather?.snowy ?? 0;
    const thundery = weather?.thundery ?? 0;
    const storm = resolveWeatherStorm(weather);
    const windClass = resolveWindClass(weather);
    const windDirection = resolveWindDirectionDegrees(weather?.windDirection);

    const amounts = useMemo<WeatherFrameAmounts>(
        () => ({
            cloudy,
            foggy,
            rainy,
            snowy,
            thundery,
            storm,
            windClass,
            windDirection,
            snowCover,
        }),
        [
            cloudy,
            foggy,
            rainy,
            snowy,
            snowCover,
            storm,
            thundery,
            windClass,
            windDirection,
        ],
    );

    const roles = useMemo(
        () => resolveWeatherRoles(timeOfDay, { cloudy, rainy, snowy, storm }),
        [cloudy, rainy, snowy, storm, timeOfDay],
    );

    const { rainParticleMultiplier, shadows, snowParticleMultiplier, tier } =
        quality;
    const caps = useMemo(
        () =>
            resolveWeatherTierCaps({
                rainParticleMultiplier,
                shadows,
                snowParticleMultiplier,
                tier,
            }),
        [rainParticleMultiplier, shadows, snowParticleMultiplier, tier],
    );

    const volumes = useMemo(
        () =>
            resolveGardenFootprintVolumes(
                stacks,
                createGardenFootprintBlockLookup(blockData),
            ),
        [blockData, stacks],
    );

    const thunder = thundery > 0;
    const mistVisible =
        resolveMistRollAmount(resolveIslandFoggy(amounts)) > 0.01;
    const mistSkyRollCap = caps.mistSkyRolls;
    const readProjection = useMemo(
        () =>
            createWeatherProjection({
                readView: weatherCamera.readView,
                volumes,
                cloudy,
                thunder,
                windClass,
                storm,
                mistVisible,
                mistSkyRollCap,
            }),
        [
            weatherCamera,
            volumes,
            cloudy,
            thunder,
            windClass,
            storm,
            mistVisible,
            mistSkyRollCap,
        ],
    );

    // Keyed by value: the debug options may arrive as fresh objects.
    const hiddenKey = [...(debug?.hide ?? [])].sort().join(',');
    const lightningMode = debug?.lightning?.mode ?? null;
    const lightningSeconds =
        debug?.lightning?.mode === 'at' ? debug.lightning.seconds : null;
    const debugValue = useMemo(() => {
        const hidden = new Set<WeatherHiddenLayer>();
        for (const name of hiddenKey.split(',')) {
            if (isWeatherHiddenLayer(name)) hidden.add(name);
        }
        const lightning: WeatherLightningDebug | null =
            lightningMode === 'off'
                ? { mode: 'off' }
                : lightningMode === 'at' && lightningSeconds !== null
                  ? { mode: 'at', seconds: lightningSeconds }
                  : null;
        return { hidden, lightning };
    }, [hiddenKey, lightningMode, lightningSeconds]);

    const viewAreaScale = resolveViewAreaScale(width, height);
    const value = useMemo<WeatherFrame>(
        () => ({
            amounts,
            roles,
            caps,
            reducedMotion,
            timeOfDay,
            cameraMode:
                camera instanceof OrthographicCamera
                    ? 'orthographic'
                    : 'avatar',
            camera: weatherCamera,
            viewAreaScale,
            readProjection,
            debug: debugValue,
        }),
        [
            amounts,
            caps,
            debugValue,
            readProjection,
            reducedMotion,
            roles,
            camera,
            weatherCamera,
            timeOfDay,
            viewAreaScale,
        ],
    );

    const inspect = Boolean(debug?.inspect);
    const inspected = useSyncExternalStore(
        store.subscribe,
        () => (inspect ? readProjection() : null),
        () => null,
    );
    useEffect(() => {
        if (!inspected || typeof window === 'undefined') {
            return;
        }
        const { view, footprint, skyLayout, skyProps, timings } = inspected;
        // Debug only: time a camera change (projection and layout) warm,
        // averaged, since one call is below the timer's resolution.
        let cameraChangeMs: number | null = null;
        if (view) {
            const runs = 50;
            const started = performance.now();
            for (let run = 0; run < runs; run += 1) {
                layoutSky({
                    cloudy: value.amounts.cloudy,
                    obstacles: projectGardenFootprint(volumes, view.basis),
                    thunder: value.amounts.thundery > 0,
                    view,
                    windClass: value.amounts.windClass,
                });
            }
            cameraChangeMs = (performance.now() - started) / runs;
        }
        Reflect.set(window, '__grediceWeatherFrame', {
            amounts: value.amounts,
            caps: value.caps,
            cameraMode: value.cameraMode,
            debug: {
                hidden: [...value.debug.hidden],
                lightning: value.debug.lightning,
            },
            footprint,
            reducedMotion: value.reducedMotion,
            skyLayout,
            skyProps,
            timings: { ...timings, cameraChangeMs },
            view,
        });
    }, [inspected, value, volumes]);

    return (
        <WeatherFrameContext.Provider value={value}>
            {children}
        </WeatherFrameContext.Provider>
    );
}
