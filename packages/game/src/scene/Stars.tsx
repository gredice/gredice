import { useThree } from '@react-three/fiber';
import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
} from 'react';
import {
    AdditiveBlending,
    InstancedBufferAttribute,
    InstancedBufferGeometry,
    type Object3D,
    type OrthographicCamera,
    PlaneGeometry,
    Vector3,
} from 'three';
import { defaultGameCameraZoom } from '../gameCamera';
import { useGameState } from '../useGameState';
import { useSceneFrame } from './SceneFrameProvider';
import {
    useSceneFixedTimeSeconds,
    useSceneTimeInvalidation,
    useSceneTimeUniform,
} from './SceneTime';
import { isWebGpuRenderer } from './sceneRenderer';
import { mulberry32 } from './weather/sky/cloudBand';
import { createNativeStars } from './webgpu/nativeCelestialMaterials';

const STAR_VISIBILITY = {
    min: 0,
    max: 1,
    minVisibleCount: 12,
};

const STAR_FIELD = {
    count: 120,
    radiusBase: 10,
    radiusRange: 10,
    // 1 = centered straight ahead, 0 = edge of the forward hemisphere.
    minForwardDot: 0,
    // Probability falloff applied near the edge of the forward hemisphere so
    // the count fades out smoothly instead of cutting off.
    edgeFadeStart: 0.15,
    // The overview gathers the cap toward the view, so about 28 stars show
    // on a clear 1280 × 800 night (GAME_ART.md "Weather > Clear"); the
    // whole cap put only about 11 on screen.
    overviewSpread: 0.62,
};

const STAR_BRIGHTNESS = {
    base: 0.35,
    range: 0.65,
};

const STAR_COLOR = {
    toneBase: 0.7,
    toneRange: 0.3,
    greenLift: 0.02,
    blueLift: 0.08,
};

const STAR_TWINKLE = {
    activeChance: 0.35,
    speedBase: 0.7,
    speedRange: 2.4,
    offsetRange: Math.PI * 2,
    opacityBase: 0.2,
    // Keep cloudy-sky stars subtle while making a fully clear sky readable
    // (0.85 at full visibility).
    opacityVisibilityFactor: 0.65,
    intensityBase: 0.15,
    intensityRange: 0.45,
};

const STAR_TWINKLE_COLOR = {
    minFactor: 0.8,
    maxFactor: 1.3,
};

const STAR_RENDERING = {
    renderOrder: -1,
    positionStride: 3,
    // CSS-pixel target; the shader receives the drawing-buffer pixel size.
    // Small but readable: 2 to 3 px stars like the target's.
    pointSize: 2.8,
};

// Capture fixtures can reproduce a sky without seeding unrelated scene randomness.
export const StarFieldSeedContext = createContext<number | undefined>(
    undefined,
);

type StarsProps = {
    visibility?: number;
};

export function Stars({ visibility = 1 }: StarsProps) {
    const native = useThree((state) => isWebGpuRenderer(state.renderer));
    const fieldRef = useRef<Object3D>(null);
    const setField = useCallback((field: Object3D | null) => {
        fieldRef.current = field;
    }, []);
    const camera = useThree((state) => state.camera);
    const pixelRatio = useThree((state) => state.viewport.dpr);
    const gameCamera = useGameState((state) => state.gameCamera);
    const gardenAvatarView = useGameState((state) => state.gardenAvatarView);
    const fixedTimeSeconds = useSceneFixedTimeSeconds();
    const timeUniform = useSceneTimeUniform();
    const cameraForwardRef = useRef(new Vector3());
    const clampedVisibility = Math.min(
        STAR_VISIBILITY.max,
        Math.max(STAR_VISIBILITY.min, visibility),
    );

    const seed = useContext(StarFieldSeedContext);
    const starField = useMemo(() => {
        const random = seed === undefined ? Math.random : mulberry32(seed);
        const stars = Array.from({ length: STAR_FIELD.count }, () => {
            const radius =
                STAR_FIELD.radiusBase + random() * STAR_FIELD.radiusRange;
            const theta = random() * Math.PI * 2;
            // Uniform area distribution on a camera-facing spherical cap:
            // sample the forward dot product uniformly so stars stay centered
            // in view instead of clustering toward screen-top.
            let forwardDot =
                STAR_FIELD.minForwardDot +
                random() * (1 - STAR_FIELD.minForwardDot);
            // Soft edge fade: thin the population near the edge of the view.
            if (forwardDot < STAR_FIELD.edgeFadeStart) {
                const edgeT = Math.max(
                    0,
                    (forwardDot - STAR_FIELD.minForwardDot) /
                        (STAR_FIELD.edgeFadeStart - STAR_FIELD.minForwardDot),
                );
                if (random() > edgeT) {
                    // Re-roll toward the center of the view to fade gracefully.
                    forwardDot =
                        STAR_FIELD.edgeFadeStart +
                        random() * (1 - STAR_FIELD.edgeFadeStart);
                }
            }
            const edgeRadius = Math.sqrt(
                Math.max(0, 1 - forwardDot * forwardDot),
            );
            const brightness =
                STAR_BRIGHTNESS.base + random() * STAR_BRIGHTNESS.range;
            const tone =
                STAR_COLOR.toneBase + brightness * STAR_COLOR.toneRange;
            const twinkleStrength =
                random() <= STAR_TWINKLE.activeChance
                    ? STAR_TWINKLE.intensityBase +
                      random() * STAR_TWINKLE.intensityRange
                    : 0;
            const direction = new Vector3(
                Math.cos(theta) * edgeRadius,
                Math.sin(theta) * edgeRadius,
                -forwardDot,
            );
            const worldY = random() * 2 - 1;
            const worldRadius = Math.sqrt(Math.max(0, 1 - worldY * worldY));
            const worldTheta = random() * Math.PI * 2;

            const baseColor = {
                r: tone,
                g: Math.min(STAR_VISIBILITY.max, tone + STAR_COLOR.greenLift),
                b: Math.min(STAR_VISIBILITY.max, tone + STAR_COLOR.blueLift),
            };

            return {
                baseColor,
                brightness,
                x: direction.x * radius * STAR_FIELD.overviewSpread,
                y: direction.y * radius * STAR_FIELD.overviewSpread,
                z: direction.z * radius,
                twinkleColor: {
                    r:
                        STAR_TWINKLE_COLOR.minFactor +
                        random() *
                            (STAR_TWINKLE_COLOR.maxFactor -
                                STAR_TWINKLE_COLOR.minFactor),
                    g:
                        STAR_TWINKLE_COLOR.minFactor +
                        random() *
                            (STAR_TWINKLE_COLOR.maxFactor -
                                STAR_TWINKLE_COLOR.minFactor),
                    b:
                        STAR_TWINKLE_COLOR.minFactor +
                        random() *
                            (STAR_TWINKLE_COLOR.maxFactor -
                                STAR_TWINKLE_COLOR.minFactor),
                },
                twinkleOffset: random() * STAR_TWINKLE.offsetRange,
                twinkleSpeed:
                    STAR_TWINKLE.speedBase + random() * STAR_TWINKLE.speedRange,
                twinkleStrength,
                worldX: Math.cos(worldTheta) * worldRadius * radius,
                worldY: worldY * radius,
                worldZ: Math.sin(worldTheta) * worldRadius * radius,
            };
        }).sort((left, right) => right.brightness - left.brightness);

        const values = new Float32Array(
            STAR_FIELD.count * STAR_RENDERING.positionStride,
        );
        const colors = new Float32Array(
            STAR_FIELD.count * STAR_RENDERING.positionStride,
        );
        const twinkleColors = new Float32Array(
            STAR_FIELD.count * STAR_RENDERING.positionStride,
        );
        const twinkleParams = new Float32Array(
            STAR_FIELD.count * STAR_RENDERING.positionStride,
        );
        const worldPositions = new Float32Array(
            STAR_FIELD.count * STAR_RENDERING.positionStride,
        );

        for (let i = 0; i < STAR_FIELD.count; i += 1) {
            const star = stars[i];
            const attributeOffset = i * STAR_RENDERING.positionStride;

            values[attributeOffset] = star.x;
            values[attributeOffset + 1] = star.y;
            values[attributeOffset + 2] = star.z;
            worldPositions[attributeOffset] = star.worldX;
            worldPositions[attributeOffset + 1] = star.worldY;
            worldPositions[attributeOffset + 2] = star.worldZ;
            colors[attributeOffset] = star.baseColor.r;
            colors[attributeOffset + 1] = star.baseColor.g;
            colors[attributeOffset + 2] = star.baseColor.b;
            twinkleColors[attributeOffset] = star.twinkleColor.r;
            twinkleColors[attributeOffset + 1] = star.twinkleColor.g;
            twinkleColors[attributeOffset + 2] = star.twinkleColor.b;
            twinkleParams[attributeOffset] = star.twinkleSpeed;
            twinkleParams[attributeOffset + 1] = star.twinkleOffset;
            twinkleParams[attributeOffset + 2] = star.twinkleStrength;
        }

        return {
            colors,
            positions: values,
            twinkleColors,
            twinkleParams,
            worldPositions,
        };
    }, [seed]);

    const visibleCount = useMemo(() => {
        if (clampedVisibility <= STAR_VISIBILITY.min) {
            return 0;
        }

        return Math.max(
            STAR_VISIBILITY.minVisibleCount,
            Math.round(STAR_FIELD.count * clampedVisibility),
        );
    }, [clampedVisibility]);
    useSceneTimeInvalidation(
        'star-twinkle',
        visibleCount > 0 && fixedTimeSeconds === undefined,
    );

    const visiblePositions = useMemo(() => {
        const positions =
            gardenAvatarView === 'overview'
                ? starField.positions
                : starField.worldPositions;
        return positions.subarray(
            0,
            visibleCount * STAR_RENDERING.positionStride,
        );
    }, [gardenAvatarView, starField, visibleCount]);
    const visibleColors = useMemo(
        () =>
            starField.colors.subarray(
                0,
                visibleCount * STAR_RENDERING.positionStride,
            ),
        [starField, visibleCount],
    );
    const visibleTwinkleColors = useMemo(
        () =>
            starField.twinkleColors.subarray(
                0,
                visibleCount * STAR_RENDERING.positionStride,
            ),
        [starField, visibleCount],
    );
    const visibleTwinkleParams = useMemo(
        () =>
            starField.twinkleParams.subarray(
                0,
                visibleCount * STAR_RENDERING.positionStride,
            ),
        [starField, visibleCount],
    );
    const starUniforms = useMemo(
        () => ({
            uOpacity: { value: 0 },
            uPointSize: { value: 0 },
            uTime: timeUniform,
            uVisibility: { value: 0 },
        }),
        [timeUniform],
    );
    // Fiber copies JSX uniform values. Pass the original uniforms to the
    // constructor so both renderers read the live clock and visibility.
    const shaderParameters = useMemo(
        () => ({ uniforms: starUniforms }),
        [starUniforms],
    );
    const nativeGeometry = useMemo(() => {
        if (!native) return null;
        const plane = new PlaneGeometry(1, 1);
        const geometry = new InstancedBufferGeometry();
        geometry.index = plane.index;
        geometry.setAttribute('position', plane.getAttribute('position'));
        const centers =
            gardenAvatarView === 'overview'
                ? starField.positions
                : starField.worldPositions;
        for (const [name, data] of Object.entries({
            starCenter: centers,
            starColor: starField.colors,
            twinkleColor: starField.twinkleColors,
            twinkleParams: starField.twinkleParams,
        })) {
            geometry.setAttribute(
                name,
                new InstancedBufferAttribute(
                    data,
                    STAR_RENDERING.positionStride,
                ),
            );
        }
        return geometry;
    }, [native, gardenAvatarView, starField]);
    const nativeMaterial = useMemo(
        () => (native ? createNativeStars(starUniforms) : null),
        [native, starUniforms],
    );
    useEffect(() => () => nativeGeometry?.dispose(), [nativeGeometry]);
    useEffect(() => () => nativeMaterial?.dispose(), [nativeMaterial]);
    useLayoutEffect(() => {
        starUniforms.uOpacity.value =
            STAR_TWINKLE.opacityBase +
            clampedVisibility * STAR_TWINKLE.opacityVisibilityFactor;
        starUniforms.uPointSize.value = STAR_RENDERING.pointSize * pixelRatio;
        starUniforms.uVisibility.value = clampedVisibility;
        if (nativeGeometry) nativeGeometry.instanceCount = visibleCount;
    }, [
        clampedVisibility,
        pixelRatio,
        starUniforms,
        nativeGeometry,
        visibleCount,
    ]);

    const updateCameraFacing = useCallback(() => {
        if (!fieldRef.current) {
            return;
        }

        if (gardenAvatarView !== 'overview') {
            fieldRef.current.scale.setScalar(1);
            fieldRef.current.position.copy(camera.position);
            fieldRef.current.quaternion.identity();
            return;
        }

        const orthographic = camera as OrthographicCamera;
        fieldRef.current.scale.setScalar(
            orthographic.isOrthographicCamera
                ? defaultGameCameraZoom / orthographic.zoom
                : 1,
        );
        camera.getWorldDirection(cameraForwardRef.current);
        fieldRef.current.position
            .copy(camera.position)
            .addScaledVector(
                cameraForwardRef.current,
                STAR_FIELD.radiusBase + STAR_FIELD.radiusRange,
            );
        fieldRef.current.quaternion.copy(camera.quaternion);
    }, [camera, gardenAvatarView]);

    useLayoutEffect(() => {
        if (!gameCamera) {
            updateCameraFacing();
            return;
        }

        return gameCamera.subscribe(() => updateCameraFacing());
    }, [gameCamera, updateCameraFacing]);

    useSceneFrame(() => {
        if (gardenAvatarView !== 'overview') {
            updateCameraFacing();
        }
    });

    if (nativeGeometry && nativeMaterial) {
        return (
            <mesh
                ref={setField}
                name={`Environment:Stars:count:${visibleCount}`}
                frustumCulled={false}
                geometry={nativeGeometry}
                material={nativeMaterial}
                renderOrder={STAR_RENDERING.renderOrder}
                visible={visibleCount > 0}
            />
        );
    }

    return (
        <points
            ref={setField}
            name={`Environment:Stars:count:${visibleCount}`}
            frustumCulled={false}
            renderOrder={STAR_RENDERING.renderOrder}
            visible={visibleCount > 0}
        >
            <bufferGeometry>
                <bufferAttribute
                    attach="attributes-position"
                    args={[visiblePositions, STAR_RENDERING.positionStride]}
                    count={visibleCount}
                />
                <bufferAttribute
                    attach="attributes-color"
                    args={[visibleColors, STAR_RENDERING.positionStride]}
                    count={visibleCount}
                />
                <bufferAttribute
                    attach="attributes-twinkleColor"
                    args={[visibleTwinkleColors, STAR_RENDERING.positionStride]}
                    count={visibleCount}
                />
                <bufferAttribute
                    attach="attributes-twinkleParams"
                    args={[visibleTwinkleParams, STAR_RENDERING.positionStride]}
                    count={visibleCount}
                />
            </bufferGeometry>
            <shaderMaterial
                args={[shaderParameters]}
                vertexShader={
                    /* glsl */ `
                    attribute vec3 color;
                    attribute vec3 twinkleColor;
                    attribute vec3 twinkleParams;

                    uniform float uPointSize;
                    uniform float uTime;
                    uniform float uVisibility;

                    varying vec3 vColor;

                    void main() {
                        float twinkle = twinkleParams.z > 0.0
                            ? ((sin(uTime * twinkleParams.x + twinkleParams.y) + 1.0) * 0.5) *
                                twinkleParams.z *
                                uVisibility
                            : 0.0;

                        vColor = min(
                            vec3(1.0),
                            color * (1.0 + twinkle * twinkleColor)
                        );
                        gl_PointSize = uPointSize;
                        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                        // Stars belong to the sky, regardless of their camera-relative distance.
                        gl_Position.z = gl_Position.w;
                    }
                `
                }
                fragmentShader={
                    /* glsl */ `
                    uniform float uOpacity;
                    varying vec3 vColor;

                    void main() {
                        vec2 pointUv = gl_PointCoord - vec2(0.5);
                        float pointAlpha = smoothstep(0.5, 0.16, length(pointUv));
                        if (pointAlpha <= 0.01) {
                            discard;
                        }

                        gl_FragColor = vec4(vColor, pointAlpha * uOpacity);
                        #include <colorspace_fragment>
                    }
                `
                }
                transparent
                depthTest
                depthWrite={false}
                blending={AdditiveBlending}
            />
        </points>
    );
}
