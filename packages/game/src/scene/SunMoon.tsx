'use client';

import { useThree } from '@react-three/fiber';
import chroma from 'chroma-js';
import {
    useCallback,
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
} from 'react';
import * as SunCalc from 'suncalc';
import {
    AdditiveBlending,
    Color,
    DoubleSide,
    type Mesh,
    ShaderMaterial,
    Vector2,
} from 'three';
import { useSnapshotTime } from '../hooks/useSnapshotTime';
import { useGameState } from '../useGameState';
import { getMoonVisualPhase } from './moonPhase';
import { useSceneFrame } from './SceneFrameProvider';
import { isWebGpuRenderer } from './sceneRenderer';
import {
    createSkyCameraProjectionSnapshot,
    createSkyViewBasis,
    getSkyDirectionProjectionScale,
    getSunViewportTuning,
    SKY_FORWARD_DISTANCE,
    SUN_SCREEN_OFFSET_MULTIPLIER,
    updateSkyCameraProjectionSnapshot,
    updateSkyViewBasis,
} from './skyProjection';
import {
    getSolarEclipseVisualScales,
    type SolarEclipseState,
} from './solarEclipse';
import {
    altAzToScenePosition,
    degreesToRadians,
    timeOfDayToDate,
} from './sunPosition';
import { visualDayNightTimes } from './visualDayNight';
import {
    createNativeMoon,
    createNativeSolarEclipse,
    createNativeSun,
} from './webgpu/nativeCelestialMaterials';

// World-space size of the billboard planes. The visible disc is a fraction of
// this (see shader), leaving room around the disc for the soft glow to fade to
// zero before hitting the plane's square edge.
const SUN_PLANE_SIZE = 1.1;
const MOON_PLANE_SIZE = 0.85;

// Fade the body in/out near the horizon (in radians of altitude).
const HORIZON_FADE_START = -0.05;
const HORIZON_FADE_END = 0.18;

// Canvas-pixel size stays constant across zoom levels by counter-scaling the
// mesh by (REFERENCE_ZOOM / camera.zoom). REFERENCE_ZOOM matches the default
// game camera zoom so on-screen size matches the plane size at default zoom.
const SIZE_MULTIPLIER = 1.5;
const SUN_SIZE_MULTIPLIER = 0.62;
const SUN_DISC_RADIUS = 0.32;

// Near white, so the moon still glows against the light blue-violet night.
const MOON_NIGHT_COLOR = new Color('#f4f2ff');
const MOON_DAY_COLOR = new Color('#f4f2ec');

const sunColorScale = chroma
    .scale([
        chroma.temperature(2200),
        chroma.temperature(3500),
        chroma.temperature(5800),
        chroma.temperature(5800),
        chroma.temperature(3500),
        chroma.temperature(2200),
    ])
    .domain([
        visualDayNightTimes.sunrise,
        visualDayNightTimes.dawnLightEnd,
        visualDayNightTimes.dayStart,
        0.72,
        visualDayNightTimes.sunset,
        visualDayNightTimes.nightStart,
    ]);

function smoothstep(edge0: number, edge1: number, x: number) {
    const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
    return t * t * (3 - 2 * t);
}

const bodyVertex = /* glsl */ `
    varying vec2 vUv;
    void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
`;

// p is in plane-local coords where the full plane spans [-1, 1]. The disc
// occupies d < DISC_R and the soft glow fades out before reaching the plane
// edge so the square geometry never shows through.
const sunFragment = /* glsl */ `
    varying vec2 vUv;
    uniform vec3 uColor;
    uniform float uOpacity;
    uniform float uGlowScale;

    const float DISC_R = 0.32;
    const float GLOW_R = 0.9;

    void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float d = length(p);
        float disc = smoothstep(DISC_R + 0.02, DISC_R - 0.02, d);
        float glow = smoothstep(GLOW_R, DISC_R, d) * 0.1 * uGlowScale;
        float alpha = clamp(disc + glow, 0.0, 1.0) * uOpacity;
        if (alpha < 0.001) discard;
        gl_FragColor = vec4(uColor, alpha);
    }
`;

const moonFragment = /* glsl */ `
    varying vec2 vUv;
    uniform float uPhase;
    uniform float uBrightLimbAngle;
    uniform vec3 uColor;
    uniform float uOpacity;

    const float DISC_R = 0.42;
    const float GLOW_R = 0.95;
    const float TAU = 6.2831853;

    void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float d = length(p);

        // Terminator math in disc-local coords (rescale so disc edge is at 1)
        // with x aligned to the observer-relative bright limb direction.
        vec2 rp = p / DISC_R;
        float s = sin(uBrightLimbAngle);
        float c = cos(uBrightLimbAngle);
        float brightAxis = dot(rp, vec2(c, s));
        float crossAxis = dot(rp, vec2(-s, c));

        float term = cos(uPhase * TAU) * sqrt(max(0.0, 1.0 - crossAxis * crossAxis));
        float lit = smoothstep(term - 0.04, term + 0.04, brightAxis);

        float discEdge = smoothstep(DISC_R + 0.01, DISC_R - 0.01, d);
        // Glow follows the illuminated fraction so a thin crescent doesn't
        // project a full-moon halo.
        float illumFraction = 0.5 * (1.0 - cos(uPhase * TAU));
        float glow = smoothstep(GLOW_R, DISC_R, d) * 0.11 * illumFraction;

        float alpha = (lit * discEdge + glow) * uOpacity;
        if (alpha < 0.001) discard;
        gl_FragColor = vec4(uColor, alpha);
    }
`;

const solarEclipseFragment = /* glsl */ `
    varying vec2 vUv;
    uniform vec2 uMoonCenter;
    uniform float uMoonRadius;
    uniform float uOpacity;

    const float SUN_DISC_R = 0.32;
    const float EDGE_FEATHER = 0.008;

    void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float sunDisc = smoothstep(
            SUN_DISC_R + EDGE_FEATHER,
            SUN_DISC_R - EDGE_FEATHER,
            length(p)
        );
        float moonDisc = smoothstep(
            uMoonRadius + EDGE_FEATHER,
            uMoonRadius - EDGE_FEATHER,
            length(p - uMoonCenter)
        );
        float alpha = sunDisc * moonDisc * uOpacity;
        if (alpha < 0.001) discard;
        gl_FragColor = vec4(vec3(0.025, 0.035, 0.055), alpha);
    }
`;

type SunMoonProps = {
    location: { lat: number; lon: number };
    screenOffsetMultiplier?: number;
    solarEclipse?: SolarEclipseState | null;
    visibility?: number;
};

export function SunMoon({
    location,
    screenOffsetMultiplier = 1,
    solarEclipse,
    visibility = 1,
}: SunMoonProps) {
    // `Environment` decides how much cloud, fog and falling snow hide the
    // disc (`weather/sky/skyBodyVisibility.ts`: gone at cloudy 0.85, no
    // residual ghost disc); the close-up camera passes 0.
    const currentTime = useSnapshotTime();
    const timeOfDay = useGameState((state) => state.timeOfDay);
    const dayNightCycleDisabled = useGameState(
        (state) => state.dayNightCycleDisabled,
    );
    const gameCamera = useGameState((state) => state.gameCamera);
    const gardenAvatarView = useGameState((state) => state.gardenAvatarView);
    const camera = useThree((state) => state.camera);
    const nativeRenderer = useThree((state) =>
        isWebGpuRenderer(state.renderer),
    );
    const { width: viewportWidth, height: viewportHeight } = useThree(
        (state) => state.size,
    );

    const { lat, lon } = location;

    const sunMesh = useRef<Mesh>(null);
    const moonMesh = useRef<Mesh>(null);
    const solarEclipseMesh = useRef<Mesh>(null);

    const sunMaterial = useMemo(() => {
        const uniforms = {
            uColor: { value: new Color('#fff2c4') },
            uGlowScale: { value: 1 },
            uOpacity: { value: 0 },
        };
        return nativeRenderer
            ? createNativeSun(uniforms)
            : new ShaderMaterial({
                  vertexShader: bodyVertex,
                  fragmentShader: sunFragment,
                  transparent: true,
                  depthWrite: false,
                  side: DoubleSide,
                  blending: AdditiveBlending,
                  uniforms,
              });
    }, [nativeRenderer]);

    const moonMaterial = useMemo(() => {
        const uniforms = {
            uPhase: { value: 0 },
            uBrightLimbAngle: { value: 0 },
            uColor: { value: MOON_NIGHT_COLOR.clone() },
            uOpacity: { value: 0 },
        };
        return nativeRenderer
            ? createNativeMoon(uniforms)
            : new ShaderMaterial({
                  vertexShader: bodyVertex,
                  fragmentShader: moonFragment,
                  transparent: true,
                  depthWrite: false,
                  side: DoubleSide,
                  uniforms,
              });
    }, [nativeRenderer]);

    const solarEclipseMaterial = useMemo(() => {
        const uniforms = {
            uMoonCenter: { value: new Vector2() },
            uMoonRadius: { value: SUN_DISC_RADIUS },
            uOpacity: { value: 0 },
        };
        return nativeRenderer
            ? createNativeSolarEclipse(uniforms)
            : new ShaderMaterial({
                  vertexShader: bodyVertex,
                  fragmentShader: solarEclipseFragment,
                  transparent: true,
                  depthTest: true,
                  depthWrite: false,
                  side: DoubleSide,
                  uniforms,
              });
    }, [nativeRenderer]);

    useEffect(
        () => () => {
            sunMaterial.dispose();
            moonMaterial.dispose();
            solarEclipseMaterial.dispose();
        },
        [moonMaterial, solarEclipseMaterial, sunMaterial],
    );

    const sunViewportTuning = useMemo(
        () => getSunViewportTuning(viewportWidth, viewportHeight),
        [viewportHeight, viewportWidth],
    );

    const skyBasisRef = useRef(createSkyViewBasis());
    const projectionSnapshotRef = useRef(createSkyCameraProjectionSnapshot());

    const updateSunMoon = useCallback(() => {
        if (!sunMesh.current || !moonMesh.current || !solarEclipseMesh.current)
            return;

        if (!updateSkyViewBasis(camera, skyBasisRef.current)) return;

        const basis = skyBasisRef.current;
        const screenScale = basis.screenScale * SIZE_MULTIPLIER;
        sunMesh.current.scale.setScalar(
            screenScale *
                SUN_SIZE_MULTIPLIER *
                sunViewportTuning.sizeMultiplier,
        );
        moonMesh.current.scale.setScalar(screenScale);

        const date = timeOfDayToDate(currentTime, timeOfDay);
        const sun = SunCalc.getPosition(date, lat, lon);
        const moon = SunCalc.getMoonPosition(date, lat, lon);
        const moonVisualPhase = getMoonVisualPhase(date, { lat, lon });
        const sunAltitude = degreesToRadians(sun.altitude);
        const moonAltitude = degreesToRadians(moon.altitude);

        const sunOpacity =
            smoothstep(HORIZON_FADE_START, HORIZON_FADE_END, sunAltitude) *
            visibility;
        const sunDir = altAzToScenePosition(
            sun.altitude,
            sun.azimuth,
        ).normalize();
        const sunProjectionScale = getSkyDirectionProjectionScale(
            sunDir,
            basis,
        );
        if (sunOpacity > 0.001 && sunProjectionScale !== null) {
            if (gardenAvatarView === 'overview') {
                const sx = sunDir.dot(basis.right) * sunProjectionScale;
                const sy = sunDir.dot(basis.viewUp) * sunProjectionScale;
                sunMesh.current.position
                    .copy(camera.position)
                    .addScaledVector(basis.forward, SKY_FORWARD_DISTANCE)
                    .addScaledVector(
                        basis.right,
                        sx *
                            basis.skyRadius *
                            SUN_SCREEN_OFFSET_MULTIPLIER *
                            screenOffsetMultiplier *
                            sunViewportTuning.horizontalOffsetMultiplier,
                    )
                    .addScaledVector(
                        basis.viewUp,
                        sy *
                            basis.skyRadius *
                            SUN_SCREEN_OFFSET_MULTIPLIER *
                            screenOffsetMultiplier *
                            sunViewportTuning.verticalOffsetMultiplier,
                    );
            } else {
                sunMesh.current.position
                    .copy(camera.position)
                    .addScaledVector(sunDir, SKY_FORWARD_DISTANCE);
            }
            sunMesh.current.lookAt(camera.position);

            const sunRgb = sunColorScale(timeOfDay).rgb();
            (sunMaterial.uniforms.uColor.value as Color).setRGB(
                sunRgb[0] / 255,
                sunRgb[1] / 255,
                sunRgb[2] / 255,
            );
            sunMaterial.uniforms.uOpacity.value = sunOpacity;
            sunMaterial.uniforms.uGlowScale.value = getSolarEclipseVisualScales(
                solarEclipse?.obscuration ?? 0,
            ).sunGlow;
            sunMesh.current.visible = true;
        } else {
            sunMaterial.uniforms.uOpacity.value = 0;
            sunMesh.current.visible = false;
        }

        const moonHorizonOpacity = smoothstep(
            HORIZON_FADE_START,
            HORIZON_FADE_END,
            moonAltitude,
        );
        // Fade the moon down while the sun is well above the horizon so it
        // reads as a pale daytime moon rather than a competing sun.
        const moonDayFade = 1 - 0.85 * smoothstep(-0.05, 0.3, sunAltitude);
        const moonOpacity = moonHorizonOpacity * moonDayFade * visibility;
        const moonDir = altAzToScenePosition(
            moon.altitude,
            moon.azimuth,
        ).normalize();

        const solarEclipseVisible =
            solarEclipse !== null &&
            solarEclipse !== undefined &&
            solarEclipse.obscuration > 0 &&
            sunMesh.current.visible;
        if (solarEclipseVisible) {
            solarEclipseMesh.current.position.copy(sunMesh.current.position);
            solarEclipseMesh.current.quaternion.copy(
                sunMesh.current.quaternion,
            );
            solarEclipseMesh.current.scale.copy(sunMesh.current.scale);

            const moonCenter = solarEclipseMaterial.uniforms.uMoonCenter.value;
            if (
                moonCenter instanceof Vector2 &&
                solarEclipse.sunAngularRadius > 0
            ) {
                const liveSunDirection = altAzToScenePosition(
                    solarEclipse.sunPosition.altitude,
                    solarEclipse.sunPosition.azimuth,
                ).normalize();
                const liveMoonDirection = altAzToScenePosition(
                    solarEclipse.moonPosition.altitude,
                    solarEclipse.moonPosition.azimuth,
                ).normalize();
                const screenDeltaX =
                    liveMoonDirection.dot(basis.right) -
                    liveSunDirection.dot(basis.right);
                const screenDeltaY =
                    liveMoonDirection.dot(basis.viewUp) -
                    liveSunDirection.dot(basis.viewUp);
                const screenDeltaLength = Math.hypot(
                    screenDeltaX,
                    screenDeltaY,
                );
                const centerDistance =
                    (solarEclipse.angularSeparation /
                        solarEclipse.sunAngularRadius) *
                    SUN_DISC_RADIUS;
                if (screenDeltaLength > 0) {
                    moonCenter.set(
                        (screenDeltaX / screenDeltaLength) * centerDistance,
                        (screenDeltaY / screenDeltaLength) * centerDistance,
                    );
                }
            }
            solarEclipseMaterial.uniforms.uMoonRadius.value =
                SUN_DISC_RADIUS *
                (solarEclipse.moonAngularRadius /
                    solarEclipse.sunAngularRadius);
            solarEclipseMaterial.uniforms.uOpacity.value = sunOpacity;
            solarEclipseMesh.current.visible = true;
        } else {
            solarEclipseMaterial.uniforms.uOpacity.value = 0;
            solarEclipseMesh.current.visible = false;
        }

        const moonProjectionScale = getSkyDirectionProjectionScale(
            moonDir,
            basis,
        );
        if (moonOpacity > 0.001 && moonProjectionScale !== null) {
            if (gardenAvatarView === 'overview') {
                const mx = moonDir.dot(basis.right) * moonProjectionScale;
                const my = moonDir.dot(basis.viewUp) * moonProjectionScale;
                moonMesh.current.position
                    .copy(camera.position)
                    .addScaledVector(basis.forward, SKY_FORWARD_DISTANCE)
                    .addScaledVector(
                        basis.right,
                        mx * basis.skyRadius * screenOffsetMultiplier,
                    )
                    .addScaledVector(
                        basis.viewUp,
                        my * basis.skyRadius * screenOffsetMultiplier,
                    );
            } else {
                moonMesh.current.position
                    .copy(camera.position)
                    .addScaledVector(moonDir, SKY_FORWARD_DISTANCE);
            }
            moonMesh.current.lookAt(camera.position);

            moonMaterial.uniforms.uPhase.value = moonVisualPhase.phase;
            moonMaterial.uniforms.uBrightLimbAngle.value =
                moonVisualPhase.brightLimbAngle;
            moonMaterial.uniforms.uOpacity.value = moonOpacity;
            // Warm the tint toward white as the sun rises so the daytime moon
            // doesn't read as a cool blue spot against a bright sky.
            const dayBlend = dayNightCycleDisabled
                ? 1
                : smoothstep(-0.05, 0.3, sunAltitude);
            (moonMaterial.uniforms.uColor.value as Color)
                .copy(MOON_NIGHT_COLOR)
                .lerp(MOON_DAY_COLOR, dayBlend);
            moonMesh.current.visible = true;
        } else {
            moonMaterial.uniforms.uOpacity.value = 0;
            moonMesh.current.visible = false;
        }
    }, [
        camera,
        currentTime,
        dayNightCycleDisabled,
        gardenAvatarView,
        lat,
        lon,
        moonMaterial,
        screenOffsetMultiplier,
        solarEclipse,
        solarEclipseMaterial,
        sunMaterial,
        sunViewportTuning.horizontalOffsetMultiplier,
        sunViewportTuning.sizeMultiplier,
        sunViewportTuning.verticalOffsetMultiplier,
        timeOfDay,
        visibility,
    ]);

    useSceneFrame(() => {
        if (
            screenOffsetMultiplier !== 1 &&
            updateSkyCameraProjectionSnapshot(
                camera,
                projectionSnapshotRef.current,
            )
        ) {
            updateSunMoon();
        }
    });

    useLayoutEffect(() => {
        updateSunMoon();

        if (!gameCamera) {
            return;
        }

        return gameCamera.subscribe(() => updateSunMoon());
    }, [gameCamera, updateSunMoon]);

    useSceneFrame(() => {
        if (gardenAvatarView !== 'overview') {
            updateSunMoon();
        }
    });

    return (
        <>
            <mesh
                ref={sunMesh}
                name="Environment:SunBillboard"
                frustumCulled={false}
                renderOrder={-1}
                material={sunMaterial}
            >
                <planeGeometry args={[SUN_PLANE_SIZE, SUN_PLANE_SIZE]} />
            </mesh>
            <mesh
                ref={moonMesh}
                name="Environment:MoonBillboard"
                frustumCulled={false}
                renderOrder={-1}
                material={moonMaterial}
            >
                <planeGeometry args={[MOON_PLANE_SIZE, MOON_PLANE_SIZE]} />
            </mesh>
            <mesh
                ref={solarEclipseMesh}
                name="Environment:SolarEclipseOccluder"
                frustumCulled={false}
                renderOrder={0}
                material={solarEclipseMaterial}
                visible={false}
            >
                <planeGeometry args={[SUN_PLANE_SIZE, SUN_PLANE_SIZE]} />
            </mesh>
        </>
    );
}
