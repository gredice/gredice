import { useThree } from '@react-three/fiber';
import { useMemo, useState } from 'react';
import { OrthographicCamera } from 'three';
import {
    type GameQualityProfile,
    resolveGameQualityProfile,
} from '../scene/gameQuality';
import { useSceneFrame } from '../scene/SceneFrameProvider';
import { useWeatherReducedMotion } from '../scene/weather/useWeatherReducedMotion';
import { resolveWeatherRoles } from '../scene/weather/weatherRoles';
import { resolveWeatherTierCaps } from '../scene/weather/weatherTierCaps';
import { resolveWeatherViewSize } from '../scene/weather/weatherView';
import { useGameState } from '../useGameState';
import type { MagicSnowFrame } from './MagicSnowFlakes';

/** No weather: the flake roles follow the time of day alone. */
const clearWeather = { cloudy: 0, rainy: 0, snowy: 0, storm: 0 };

/**
 * The weather inputs of the magic snow block's snowfall where there is no
 * `WeatherFrameProvider`: the HUD drag preview, the entity viewer and scenes
 * drawn without weather. They are worked out the way the provider does it,
 * so the flakes are the same ones (GAME_ART.md "Weather > Snow"): roles from
 * the game's time of day, caps from the scene's quality profile (or the
 * player's quality setting where the scene passes none), the shared
 * reduced-motion switch, and the view sizes from the camera and the canvas
 * (null for a perspective camera, as in the avatar views).
 */
export function useStandaloneMagicSnowFrame(
    /** The profile the scene draws with; the player's setting without one. */
    quality?: GameQualityProfile,
): MagicSnowFrame {
    const timeOfDay = useGameState((state) => state.timeOfDay);
    const qualitySetting = useGameState((state) => state.gameQualitySetting);
    const customProfile = useGameState(
        (state) => state.gameQualityCustomProfile,
    );
    const reducedMotion = useWeatherReducedMotion();
    const camera = useThree((state) => state.camera);
    const width = useThree((state) => state.size.width);
    const height = useThree((state) => state.size.height);

    // Orbit controls and camera rigs zoom the camera in place, so the zoom
    // is read on rendered frames. It sets state only when it has changed:
    // a still camera costs one comparison a frame and no React work.
    const [zoom, setZoom] = useState(camera.zoom);
    useSceneFrame(({ camera: activeCamera }) => {
        if (activeCamera.zoom !== zoom) {
            setZoom(activeCamera.zoom);
        }
    });

    const roles = useMemo(
        () => resolveWeatherRoles(timeOfDay, clearWeather),
        [timeOfDay],
    );
    const caps = useMemo(
        () =>
            resolveWeatherTierCaps(
                quality ??
                    resolveGameQualityProfile(qualitySetting, customProfile),
            ),
        [customProfile, quality, qualitySetting],
    );
    const orthographic = camera instanceof OrthographicCamera;
    const view = useMemo(
        () =>
            orthographic
                ? resolveWeatherViewSize(zoom, { width, height })
                : null,
        [height, orthographic, width, zoom],
    );

    return useMemo<MagicSnowFrame>(
        () => ({
            caps,
            reducedMotion,
            roles,
            camera: {
                observeField(write) {
                    write(view);
                    return undefined;
                },
            },
        }),
        [caps, reducedMotion, roles, view],
    );
}
