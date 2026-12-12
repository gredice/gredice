'use client';

import { useThree } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import { type IUniform, Vector2, Vector3 } from 'three';
import { useSceneTimeUniform } from '../SceneTime';
import { useSceneFrameJob } from '../useSceneFrameJob';
import {
    useWeatherField,
    type WeatherFrame,
} from '../weather/WeatherFrameContext';
import { resolveSnowDrift, resolveWindVector } from '../weather/windClass';
import {
    advanceSnowFieldMotion,
    createSnowFieldMotion,
    resolveSnowFieldGeometry,
    type SnowFieldGeometry,
    type SnowFieldMotion,
    snowFieldStyle,
} from './snowParticles';

export type SnowFieldUniforms = {
    uTime: IUniform<number>;
    uMotionEpoch: IUniform<number>;
    uMotionBase: IUniform<number>;
    uMotionRate: IUniform<number>;
    uDriftBase: IUniform<Vector2>;
    uDriftVelocity: IUniform<Vector2>;
    uFieldBox: IUniform<Vector3>;
    uFieldScale: IUniform<number>;
    uFieldLift: IUniform<number>;
    uFadeFloor: IUniform<Vector2>;
    uFadeCeiling: IUniform<number>;
    uFadeEdge: IUniform<number>;
    uFallSpeed: IUniform<number>;
    /** Extra fall, in field-scale seconds: a local field's scale changes. */
    uFallShift: IUniform<number>;
    /** 1 sways the flakes sideways on screen instead of along the box. */
    uViewSway: IUniform<number>;
    uAxisRight: IUniform<Vector3>;
    uAxisDepth: IUniform<Vector3>;
    uUnitsPerPixel: IUniform<number>;
    uPerspective: IUniform<number>;
};

/**
 * Horizontal right and depth (away from the camera) axes from a camera's
 * right and forward directions.
 */
function writeHorizontalAxes(
    rightX: number,
    rightZ: number,
    forwardX: number,
    forwardZ: number,
    right: Vector3,
    depth: Vector3,
) {
    right.set(rightX, 0, rightZ);
    depth.set(forwardX, 0, forwardZ);
    if (right.lengthSq() < 1e-8) right.set(1, 0, 0);
    if (depth.lengthSq() < 1e-8) depth.set(0, 0, 1);
    right.normalize();
    depth.normalize();
}

/** Axes of a camera from its world matrix (it looks down its −z). */
function writeCameraAxes(
    elements: ArrayLike<number>,
    right: Vector3,
    depth: Vector3,
) {
    writeHorizontalAxes(
        elements[0] ?? 1,
        elements[2] ?? 0,
        -(elements[8] ?? 0),
        -(elements[10] ?? 1),
        right,
        depth,
    );
}

/**
 * The uniforms of one snow field, shared by its disc and icon flakes. They
 * start as the field that covers the view; `writeSnowFieldGeometry` and
 * `useSnowFieldMotion` fill them in.
 */
export function useSnowFieldUniforms() {
    const timeUniform = useSceneTimeUniform();
    return useMemo<SnowFieldUniforms>(
        () => ({
            uTime: timeUniform,
            uMotionEpoch: { value: timeUniform.value },
            uMotionBase: { value: 0 },
            uMotionRate: { value: 1 },
            uDriftBase: { value: new Vector2() },
            uDriftVelocity: { value: new Vector2() },
            uFieldBox: { value: new Vector3(14, 10, 10) },
            uFieldScale: { value: 1 },
            uFieldLift: { value: snowFieldStyle.fieldLift },
            uFadeFloor: {
                value: new Vector2(...snowFieldStyle.fieldFadeFloor),
            },
            uFadeCeiling: { value: snowFieldStyle.fieldFadeCeiling },
            uFadeEdge: { value: 0 },
            uFallSpeed: { value: snowFieldStyle.fallSpeed },
            uFallShift: { value: 0 },
            uViewSway: { value: 0 },
            uAxisRight: { value: new Vector3(1, 0, 0) },
            uAxisDepth: { value: new Vector3(0, 0, 1) },
            uUnitsPerPixel: { value: 0.01 },
            uPerspective: { value: 0 },
        }),
        [timeUniform],
    );
}

/**
 * The field's motion clock: rebased when its rate (reduced motion) or its
 * wind drift changes, so flakes never jump.
 */
export function useSnowFieldMotion(
    uniforms: SnowFieldUniforms,
    {
        rate,
        velocityX,
        velocityZ,
    }: { rate: number; velocityX: number; velocityZ: number },
) {
    const motionRef = useRef<SnowFieldMotion | null>(null);

    useLayoutEffect(() => {
        const now = uniforms.uTime.value;
        const motion = advanceSnowFieldMotion(
            motionRef.current ?? createSnowFieldMotion(now),
            now,
            { rate, velocityX, velocityZ },
        );
        motionRef.current = motion;
        uniforms.uMotionEpoch.value = motion.epoch;
        uniforms.uMotionBase.value = motion.base;
        uniforms.uMotionRate.value = motion.rate;
        uniforms.uDriftBase.value.set(motion.driftX, motion.driftZ);
        uniforms.uDriftVelocity.value.set(motion.velocityX, motion.velocityZ);
    }, [rate, uniforms, velocityX, velocityZ]);
}

/** Copies a field's box, scale, pixel size and fade bands to its uniforms. */
export function writeSnowFieldGeometry(
    uniforms: SnowFieldUniforms,
    geometry: SnowFieldGeometry,
) {
    uniforms.uFieldBox.value.set(...geometry.box);
    uniforms.uFieldScale.value = geometry.scale;
    uniforms.uFieldLift.value = geometry.lift;
    uniforms.uFadeFloor.value.set(...geometry.fadeFloor);
    uniforms.uFadeCeiling.value = geometry.fadeCeiling;
    uniforms.uFadeEdge.value = geometry.fadeEdge;
    uniforms.uUnitsPerPixel.value = geometry.unitsPerPixel;
    uniforms.uPerspective.value = geometry.perspective ? 1 : 0;
}

/**
 * Uniforms of the snow field that covers the view: the motion clock
 * (rebased when the wind or reduced motion changes, so flakes never jump),
 * the field box sized to the view, and the camera's horizontal axes.
 * Nothing runs per frame in the orthographic view; the avatar views follow
 * their moving camera.
 */
export function useSnowField(frame: WeatherFrame) {
    const camera = useThree((state) => state.camera);
    const uniforms = useSnowFieldUniforms();

    const drift = resolveSnowDrift(frame.amounts.windClass);
    const wind = resolveWindVector(frame.amounts.windDirection);
    useSnowFieldMotion(uniforms, {
        rate: frame.reducedMotion ? snowFieldStyle.reducedMotionRate : 1,
        velocityX: drift * wind.x,
        velocityZ: drift * wind.z,
    });

    const view = useWeatherField(frame);
    const geometry = useMemo(() => resolveSnowFieldGeometry(view), [view]);

    useLayoutEffect(() => {
        writeSnowFieldGeometry(uniforms, geometry);
        if (view) {
            const { forward, right } = view.basis;
            writeHorizontalAxes(
                right.x,
                right.z,
                forward.x,
                forward.z,
                uniforms.uAxisRight.value,
                uniforms.uAxisDepth.value,
            );
        } else {
            camera.updateMatrixWorld();
            writeCameraAxes(
                camera.matrixWorld.elements,
                uniforms.uAxisRight.value,
                uniforms.uAxisDepth.value,
            );
        }
    }, [camera, geometry, uniforms, view]);

    // The avatar camera moves without a new orthographic view, so its axes
    // follow it on each rendered frame (snowfall already renders each frame).
    const avatar = geometry.perspective;
    useSceneFrameJob(
        ({ camera: activeCamera }) => {
            if (!avatar) {
                return;
            }
            writeCameraAxes(
                activeCamera.matrixWorld.elements,
                uniforms.uAxisRight.value,
                uniforms.uAxisDepth.value,
            );
        },
        { priority: 90 },
    );

    return uniforms;
}
