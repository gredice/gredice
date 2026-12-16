import { useContext, useMemo, useRef } from 'react';
import {
    AdditiveBlending,
    DoubleSide,
    type Group,
    type MeshStandardMaterial,
} from 'three';
import type { GLTFResult } from '../models/GameAssets';
import { RainWetOverlay } from '../rain/RainWetOverlay';
import { useSceneFrame } from '../scene/SceneFrameProvider';
import {
    useSceneFixedTimeSeconds,
    useSceneTimeInvalidation,
} from '../scene/SceneTime';
import { animated } from '../scene/sceneSpring';
import { seasonalEmissive, seasonalRoles } from '../scene/seasonalRoles';
import { SnowOverlay } from '../snow/SnowOverlay';
import { snowPresets } from '../snow/snowPresets';
import type { EntityInstanceProps } from '../types/runtime/EntityInstanceProps';
import { useGameState } from '../useGameState';
import { useStackHeight } from '../utils/getStackHeight';
import { useGameGLTF } from '../utils/useGameGLTF';
import { EntityPreviewContext } from './helpers/EntityPreviewContext';
import { GardenNightLight } from './helpers/GardenNightLight';
import { getGardenLightHaloTexture } from './helpers/gardenLightHalo';
import {
    getNightGardenGlowAmount,
    getNightGardenLightPhase,
} from './helpers/nightGardenLight';
import { useAnimatedEntityRotation } from './helpers/useAnimatedEntityRotation';
import { WeatheredEntityPart } from './helpers/WeatheredEntityPart';

type FireflyJarNodeName = Extract<
    keyof GLTFResult['nodes'],
    `FireflyJar_${string}`
>;

const glassNodeNames = [
    'FireflyJar_Glass_Jar',
    'FireflyJar_Glass_Base_Thickness',
    'FireflyJar_Glass_Top_Rim',
] satisfies FireflyJarNodeName[];

const fireflyBodyNodeNames = [
    'FireflyJar_Firefly_Body',
    'FireflyJar_Firefly_Wings',
] satisfies FireflyJarNodeName[];

const fireflyJarScale = 1.55;
const fireflyCenter = [0, 0.19, 0] as const;
// Centres of the three abdomens from jar_fireflies, in the moving group's space.
const fireflyHalos = [
    [-0.0713, 0.193, -0.0269],
    [0.0295, 0.141, -0.0653],
    [0.0421, 0.163, 0.0295],
] as const;
const glowColor = seasonalRoles.halloweenLime.screen;
const glowSource = seasonalRoles.lampWarm;
const bodyColor = '#3c476a';
const wingColor = '#b3c2c9';
const lidMetalMaterial = {
    color: '#9c241b',
    metalness: 0,
    roughness: 0.35,
    side: DoubleSide,
};

export function FireflyJar({ stack, block, rotation }: EntityInstanceProps) {
    const { nodes } = useGameGLTF('FireflyJar');
    const [animatedRotation] = useAnimatedEntityRotation(rotation);
    const currentStackHeight = useStackHeight(stack, block);
    const preview = useContext(EntityPreviewContext);
    const glow = useGameState((state) =>
        getNightGardenGlowAmount(state.timeOfDay),
    );
    const fireflyGroupRef = useRef<Group>(null);
    const glowMaterialRef = useRef<MeshStandardMaterial>(null);
    const emissiveMaterialRefs = useMemo(() => [glowMaterialRef], []);
    const fixedTimeSeconds = useSceneFixedTimeSeconds();
    const phaseKey = `${block.name}:${stack.position.x}:${stack.position.z}`;
    const phase = useMemo(() => getNightGardenLightPhase(phaseKey), [phaseKey]);
    useSceneTimeInvalidation(
        'firefly-jar-animation',
        fixedTimeSeconds === undefined,
    );

    useSceneFrame(({ elapsed: frameElapsed }) => {
        const elapsed = (fixedTimeSeconds ?? frameElapsed) + phase;
        const fireflyGroup = fireflyGroupRef.current;
        if (fireflyGroup) {
            // The wing tips and the tufts leave a small space for hovering.
            fireflyGroup.position.set(
                Math.sin(elapsed * 0.23) * 0.009,
                Math.sin(elapsed * 0.16 + 0.8) * 0.018,
                Math.cos(elapsed * 0.19 + 1.9) * 0.009,
            );
            fireflyGroup.rotation.y = Math.sin(elapsed * 0.21 + 0.7) * 0.45;
        }
    });

    return (
        <animated.group
            position={stack.position.clone().setY(currentStackHeight)}
            rotation={animatedRotation as unknown as [number, number, number]}
            scale={fireflyJarScale}
        >
            {glassNodeNames.map((nodeName) => {
                const node = nodes[nodeName];

                return (
                    <WeatheredEntityPart
                        castShadow={false}
                        key={nodeName}
                        node={node}
                        receiveShadow={false}
                    >
                        <meshStandardMaterial
                            color="#d7f4ff"
                            depthWrite={false}
                            metalness={0}
                            opacity={
                                nodeName === 'FireflyJar_Glass_Jar'
                                    ? 0.19
                                    : 0.34
                            }
                            roughness={0.12}
                            side={DoubleSide}
                            transparent
                        />
                    </WeatheredEntityPart>
                );
            })}
            <WeatheredEntityPart node={nodes.FireflyJar_Lid}>
                <meshStandardMaterial {...lidMetalMaterial} />
                <SnowOverlay
                    geometry={nodes.FireflyJar_Lid.geometry}
                    {...snowPresets.tool}
                />
                <RainWetOverlay
                    geometry={nodes.FireflyJar_Lid.geometry}
                    topSurfaceBias={2.8}
                    darkness={0.82}
                    glossiness={0.88}
                />
            </WeatheredEntityPart>
            <WeatheredEntityPart
                material={nodes.FireflyJar_Grass.material}
                node={nodes.FireflyJar_Grass}
            />
            {/* Draw the emissive centres after the tinted glass, before the
                halos. They still write depth so meadow flowers stay behind. */}
            <group ref={fireflyGroupRef} renderOrder={1}>
                {fireflyBodyNodeNames.map((nodeName) => {
                    const node = nodes[nodeName];
                    const isWing = nodeName === 'FireflyJar_Firefly_Wings';
                    return (
                        <WeatheredEntityPart
                            castShadow={false}
                            key={nodeName}
                            node={node}
                            receiveShadow={false}
                        >
                            <meshStandardMaterial
                                color={isWing ? wingColor : bodyColor}
                                depthWrite={!isWing}
                                metalness={0}
                                opacity={isWing ? 0.58 : 1}
                                roughness={isWing ? 0.15 : 0.55}
                                side={DoubleSide}
                                transparent={isWing}
                            />
                        </WeatheredEntityPart>
                    );
                })}
                <WeatheredEntityPart
                    castShadow={false}
                    node={nodes.FireflyJar_Firefly_Glow_Abdomen}
                    receiveShadow={false}
                >
                    <meshStandardMaterial
                        color={glowSource.albedo}
                        transparent
                        emissive={glowColor}
                        emissiveIntensity={0.35}
                        metalness={0}
                        ref={glowMaterialRef}
                        roughness={glowSource.roughness}
                    />
                </WeatheredEntityPart>
                {!preview &&
                    glow > 0 &&
                    fireflyHalos.map((position) => (
                        <sprite
                            key={position[0]}
                            position={position}
                            renderOrder={2}
                            scale={0.115}
                        >
                            <spriteMaterial
                                blending={AdditiveBlending}
                                color={glowColor}
                                depthWrite={false}
                                fog={false}
                                map={getGardenLightHaloTexture()}
                                opacity={0.59 * glow}
                                transparent
                            />
                        </sprite>
                    ))}
            </group>
            <GardenNightLight
                color={seasonalEmissive.lampWarm}
                decay={1.25}
                distance={1.4}
                emissiveBaseIntensity={0.35}
                emissiveMaterialRefs={emissiveMaterialRefs}
                emissivePeakIntensity={42}
                halo={false}
                lightIntensity={0.215}
                lightKey={`FireflyJar:${block.id}`}
                position={fireflyCenter}
            />
        </animated.group>
    );
}
