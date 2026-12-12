'use client';

import { useLayoutEffect } from 'react';
import { useSceneFrame } from '../SceneFrameProvider';
import {
    useSceneContinuousRenderReader,
    useSceneRenderRequest,
    useSceneTimeUniform,
} from '../SceneTime';
import { useFrostSurfaceUniforms } from '../WeatherSurfaceUniformProvider';
import { useWeatherReducedMotion } from '../weather/useWeatherReducedMotion';

/**
 * Drives the twinkle of the frost sparkles the way `SnowSparkles` drives
 * its own: no render lease, so frost on a still, clear day keeps no frame
 * loop running. The clock copies the scene time only on frames the scene
 * renders at a steady rate anyway (fauna, plant sway, falling snow or any
 * other lease); when nothing else renders the sparkles hold still. Reduced
 * motion hides them (GAME_ART.md "Weather > Reduced motion").
 */
export function FrostSparkleClock() {
    const { sparkleAmount, sparkleTime } = useFrostSurfaceUniforms();
    const timeUniform = useSceneTimeUniform();
    const readContinuousRender = useSceneContinuousRenderReader();
    const requestRender = useSceneRenderRequest();
    const reducedMotion = useWeatherReducedMotion();

    useLayoutEffect(() => {
        sparkleTime.value = timeUniform.value;
    }, [sparkleTime, timeUniform]);

    useLayoutEffect(() => {
        sparkleAmount.value = reducedMotion ? 0 : 1;
        requestRender('frost-sparkle-motion');
        return () => {
            sparkleAmount.value = 1;
        };
    }, [reducedMotion, requestRender, sparkleAmount]);

    useSceneFrame(() => {
        if (readContinuousRender()) {
            sparkleTime.value = timeUniform.value;
        }
    });

    return null;
}
