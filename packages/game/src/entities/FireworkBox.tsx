import { type ThreeEvent, useThree } from '@react-three/fiber';
import { useCallback, useContext, useRef, useState } from 'react';
import { AdditiveBlending, type Mesh, type MeshStandardMaterial } from 'three';
import { getPickupPointerMoveCancelDistance } from '../controls/instancedBlockInteractionCore';
import { useDeferredSingleClick } from '../controls/useDeferredSingleClick';
import {
    type FireworkBoxName,
    getFireworkBox,
} from '../fireworkBoxes/fireworkBoxes';
import { useFireworkBoxFiring } from '../fireworkBoxes/fireworkBoxLaunchStore';
import {
    canLightFireworkBoxes,
    fireworkBoxMouthHeights,
    lightFireworkBox,
} from '../fireworkBoxes/lightFireworkBox';
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion';
import type { GLTFResult } from '../models/GameAssets';
import { useNewYearShowActive } from '../newYear/newYearShowStore';
import { useSceneFrame } from '../scene/SceneFrameProvider';
import {
    useSceneFixedTimeSeconds,
    useSceneRenderRequest,
    useSceneTimeInvalidation,
    useSceneTimeUniform,
} from '../scene/SceneTime';
import { animated, useSpring } from '../scene/sceneSpring';
import { seasonalEmissive, seasonalRoles } from '../scene/seasonalRoles';
import { SnowOverlay } from '../snow/SnowOverlay';
import { snowPresets } from '../snow/snowPresets';
import type { EntityInstanceProps } from '../types/runtime/EntityInstanceProps';
import { useGameState, useGameStateStore } from '../useGameState';
import { useStackHeight } from '../utils/getStackHeight';
import { useGameGLTF } from '../utils/useGameGLTF';
import { EntityPreviewContext } from './helpers/EntityPreviewContext';
import { getGardenLightHaloTexture } from './helpers/gardenLightHalo';
import { HoverOutline } from './helpers/HoverOutline';
import { getNightGardenGlowAmount } from './helpers/nightGardenLight';
import { useAnimatedEntityYaw } from './helpers/useAnimatedEntityRotation';
import { WeatheredEntityPart } from './helpers/WeatheredEntityPart';

// Past upright, so the tubes show from the front and the picture on the lid
// from the back.
const openLidAngle = (-105 * Math.PI) / 180;
const sparkGlow = 3.2;

/** The spark's size and glow, a quick uneven flicker around 1. */
export function getFuseFlicker(seconds: number) {
    return (
        1 + 0.14 * Math.sin(seconds * 23) + 0.1 * Math.sin(seconds * 37 + 1.3)
    );
}

/** Above the deepest snow, which lies about 0.1 high on grass and sand. */
const groundGlowHeight = 0.13;

/**
 * The light of a firing box at night, painted: a glow over the tubes and a
 * warm pool on the ground. A real lamp would change the number of lights,
 * and then every lit material in the garden compiles again. That froze a
 * phone for a second at the tap.
 */
function PaintedNightLight({ height }: { height: number }) {
    const night = useGameState((state) =>
        getNightGardenGlowAmount(state.timeOfDay),
    );
    if (night <= 0.001) return null;
    const material = {
        blending: AdditiveBlending,
        color: seasonalEmissive.lampWarm,
        depthWrite: false,
        fog: false,
        map: getGardenLightHaloTexture(),
        transparent: true,
    };
    return (
        <>
            <sprite
                position={[0, height, 0]}
                raycast={() => {}}
                renderOrder={2}
                scale={0.9}
            >
                <spriteMaterial {...material} opacity={night * 0.5} />
            </sprite>
            <mesh
                position={[0, groundGlowHeight, 0]}
                raycast={() => {}}
                renderOrder={2}
                rotation-x={-Math.PI / 2}
            >
                <planeGeometry args={[2.4, 2.4]} />
                <meshBasicMaterial {...material} opacity={night * 0.26} />
            </mesh>
        </>
    );
}

/** What shows only while the box fires: the mouths of the tubes and the fuse. */
function FiringGlow({
    name,
    nodes,
}: {
    name: FireworkBoxName;
    nodes: GLTFResult['nodes'];
}) {
    const spark = useRef<Mesh>(null);
    const sparkMaterial = useRef<MeshStandardMaterial>(null);
    const clock = useSceneTimeUniform();
    const still = usePrefersReducedMotion();
    const frozen = useSceneFixedTimeSeconds() !== undefined;
    const flickers = !still && !frozen;
    useSceneTimeInvalidation('firework-box-fuse', flickers, 20);
    useSceneFrame(() => {
        if (!spark.current || !sparkMaterial.current) return;
        const flicker = flickers ? getFuseFlicker(clock.value) : 1;
        spark.current.scale.setScalar(flicker);
        spark.current.rotation.y = flickers ? clock.value * 9 : 0;
        sparkMaterial.current.emissiveIntensity = sparkGlow * flicker;
    });
    const glowNode = nodes[`${name}_Glow`];
    const sparkNode = nodes[`${name}_Spark`];
    return (
        <>
            <mesh name={glowNode.name} geometry={glowNode.geometry}>
                <meshStandardMaterial
                    color={seasonalRoles.lampWarm.albedo}
                    emissive={seasonalEmissive.lampWarm}
                    emissiveIntensity={1.6}
                    roughness={seasonalRoles.lampWarm.roughness}
                />
            </mesh>
            <mesh
                ref={spark}
                name={sparkNode.name}
                geometry={sparkNode.geometry}
                position={sparkNode.position}
            >
                <meshStandardMaterial
                    ref={sparkMaterial}
                    color={seasonalRoles.lampWarm.albedo}
                    emissive={seasonalEmissive.lampWarm}
                    emissiveIntensity={sparkGlow}
                    roughness={seasonalRoles.lampWarm.roughness}
                />
            </mesh>
            <PaintedNightLight height={fireworkBoxMouthHeights[name] + 0.12} />
        </>
    );
}

export function FireworkBox({
    stack,
    block,
    rotation,
    weatherDisabled,
}: EntityInstanceProps) {
    const name = getFireworkBox(block.name)?.name ?? 'FireworkBoxPeony';
    const { nodes } = useGameGLTF(name);
    const gameStore = useGameStateStore();
    const gl = useThree((state) => state.gl);
    const requestRender = useSceneRenderRequest();
    const preview = useContext(EntityPreviewContext);
    const height = useStackHeight(stack, block);
    const yaw = useAnimatedEntityYaw(rotation);
    const still = usePrefersReducedMotion();
    const weatherOff = useGameState(
        (state) => state.weatherVisualizationDisabled,
    );
    const showPlaying = useNewYearShowActive();
    const canLight =
        useGameState(canLightFireworkBoxes) && !preview && !showPlaying;
    const firing = useFireworkBoxFiring(block.id) && !preview;
    const [hovered, setHovered] = useState(false);

    // The lid casts a shadow, and the shadow map is drawn only when asked.
    const refreshShadow = useCallback(() => {
        if (!gl.shadowMap.enabled) return;
        gl.shadowMap.needsUpdate = true;
        requestRender('firework-box-shadow');
    }, [gl, requestRender]);
    const lidAngle = firing ? openLidAngle : 0;
    const { lid } = useSpring({
        initial: { lid: lidAngle },
        config: { mass: 0.18, tension: 260, friction: 14 },
        immediate: still,
        lid: lidAngle,
        onChange: refreshShadow,
        onRest: refreshShadow,
    });

    // A second tap within the delay turns the box instead of lighting it.
    const lightAfterTap = useDeferredSingleClick(() => {
        lightFireworkBox({
            block,
            gameStore,
            stackHeight: height,
            stackPosition: stack.position,
        });
    });
    // A quick drag pans the garden. The box stays under the pointer, so the
    // release arrives as a click. A browser that does not name the pointer
    // gets the wider limit of a finger.
    function handleClick(event: ThreeEvent<MouseEvent>) {
        const { nativeEvent } = event;
        const pointerType =
            nativeEvent instanceof PointerEvent
                ? nativeEvent.pointerType
                : 'touch';
        if (event.delta > getPickupPointerMoveCancelDistance(pointerType)) {
            event.stopPropagation();
            return;
        }
        lightAfterTap(event);
    }
    function handlePointerEnter(event: ThreeEvent<PointerEvent>) {
        event.stopPropagation();
        setHovered(true);
    }

    const snow =
        weatherOff || weatherDisabled ? false : snowPresets.fireworkBox;
    const body = nodes[`${name}_Body`];
    const lidNode = nodes[`${name}_Lid`];

    return (
        <HoverOutline
            color="#f8fafc"
            hovered={hovered && canLight && !firing}
            thickness={7}
        >
            <animated.group
                name={`${name}:${block.id}`}
                onClick={canLight ? handleClick : undefined}
                onPointerEnter={canLight ? handlePointerEnter : undefined}
                onPointerLeave={() => setHovered(false)}
                position={stack.position.clone().setY(height)}
                rotation-y={yaw}
            >
                <WeatheredEntityPart
                    node={body}
                    material={body.material}
                    snow={snow}
                />
                <group position={lidNode.position}>
                    <animated.mesh
                        castShadow
                        receiveShadow
                        geometry={lidNode.geometry}
                        material={lidNode.material}
                        name={lidNode.name}
                        rotation-x={lid}
                    >
                        {snow && !preview && (
                            <SnowOverlay
                                geometry={lidNode.geometry}
                                {...snow}
                            />
                        )}
                    </animated.mesh>
                </group>
                {firing && <FiringGlow name={name} nodes={nodes} />}
            </animated.group>
        </HoverOutline>
    );
}
