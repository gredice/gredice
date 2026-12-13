'use client';

import { useLayoutEffect, useMemo, useRef } from 'react';
import { useSceneTimeUniform } from '../SceneTime';
import type { WeatherView } from '../weather/WeatherFrameContext';
import {
    type LocalSnowField,
    resolveLocalSnowFallShift,
    resolveLocalSnowFieldGeometry,
    snowFieldStyle,
} from './snowParticles';
import { useSnowFieldUniforms, writeSnowFieldGeometry } from './useSnowField';

/** The part of the view a local snow field sizes its flakes from. */
export type LocalSnowFieldView = Pick<
    WeatherView,
    'halfHeight' | 'halfWidth' | 'pixelsPerUnit'
>;

/**
 * Uniforms of a local snow field, for the same disc and icon flakes as the
 * field that covers the view (GAME_ART.md "Weather > Snow"): a box in world
 * units that stands on the origin of the group the flakes are in, on the
 * world axes, so it stays over its patch of snow however the camera turns.
 * The field scale and pixel size come from the view (null in the avatar
 * views), so flakes keep their pixel size, fall speed and sway. There is no
 * wind drift: the flakes stay over the patch. Nothing runs per frame.
 */
export function useLocalSnowField(
    {
        reducedMotion,
        view,
    }: { reducedMotion: boolean; view: LocalSnowFieldView | null },
    {
        box: [width, height, depth],
        ceilingFade,
        edgeFade,
        landingFade,
    }: LocalSnowField,
) {
    const uniforms = useSnowFieldUniforms(useSceneTimeUniform(), {
        rate: reducedMotion ? snowFieldStyle.reducedMotionRate : 1,
        velocityX: 0,
        velocityZ: 0,
    });

    // Only the sizes of the view matter here: a camera that pans or turns
    // publishes a new view, but leaves this geometry as it is.
    const halfHeight = view?.halfHeight;
    const halfWidth = view?.halfWidth;
    const pixelsPerUnit = view?.pixelsPerUnit;
    const geometry = useMemo(
        () =>
            resolveLocalSnowFieldGeometry(
                halfHeight === undefined ||
                    halfWidth === undefined ||
                    pixelsPerUnit === undefined
                    ? null
                    : { halfHeight, halfWidth, pixelsPerUnit },
                {
                    box: [width, height, depth],
                    ceilingFade,
                    edgeFade,
                    landingFade,
                },
            ),
        [
            ceilingFade,
            depth,
            edgeFade,
            halfHeight,
            halfWidth,
            height,
            landingFade,
            pixelsPerUnit,
            width,
        ],
    );

    const scaleRef = useRef<number | null>(null);
    useLayoutEffect(() => {
        // A flake has fallen its speed × scale × seconds, and the box here
        // does not scale with the view as the weather's does. When the scale
        // changes (a zoom, a resized canvas), carry the difference over, so
        // every flake stays where it is and only its speed changes.
        if (scaleRef.current !== null) {
            uniforms.uFallShift.value += resolveLocalSnowFallShift(
                scaleRef.current,
                geometry.scale,
                uniforms.uMotionBase.value +
                    Math.max(
                        0,
                        uniforms.uTime.value - uniforms.uMotionEpoch.value,
                    ) *
                        uniforms.uMotionRate.value,
            );
        }
        scaleRef.current = geometry.scale;
        writeSnowFieldGeometry(uniforms, geometry);
        // World axes: the uniforms start on them and nothing turns them.
        uniforms.uAxisRight.value.set(1, 0, 0);
        uniforms.uAxisDepth.value.set(0, 0, 1);
        // The box lies on the world axes, a diagonal on screen; the flakes
        // still sway sideways on screen, like the weather's.
        uniforms.uViewSway.value = 1;
    }, [geometry, uniforms]);

    return uniforms;
}
