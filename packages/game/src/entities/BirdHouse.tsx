import { DoubleSide } from 'three';
import { RainWetOverlay } from '../rain/RainWetOverlay';
import { animated } from '../scene/sceneSpring';
import { SnowOverlay } from '../snow/SnowOverlay';
import type { EntityInstanceProps } from '../types/runtime/EntityInstanceProps';
import { useStackHeight } from '../utils/getStackHeight';
import { useGameGLTF } from '../utils/useGameGLTF';
import {
    birdHouseRidgeColor,
    birdHouseRidgeRoughness,
    birdHouseRoofColor,
    birdHouseRoofRoughness,
} from './birdHousePalette';
import { useAnimatedEntityRotation } from './helpers/useAnimatedEntityRotation';
import { defaultGameWoodColor, gameWoodRoughness } from './woodPalette';

const birdHouseWoodMaterial = {
    color: defaultGameWoodColor,
    metalness: 0,
    roughness: gameWoodRoughness,
    side: DoubleSide,
};

// The cabin's vertex colours tint the wood: the doorway shows the shadowed
// inside and its frame is the lighter plank.
const birdHouseCabinMaterial = {
    ...birdHouseWoodMaterial,
    vertexColors: true,
};

// The shingles carry their shades as vertex colours, board by board.
const birdHouseRoofMaterial = {
    color: birdHouseRoofColor,
    metalness: 0,
    roughness: birdHouseRoofRoughness,
    side: DoubleSide,
    vertexColors: true,
};

const birdHouseRidgeMaterial = {
    color: birdHouseRidgeColor,
    metalness: 0,
    roughness: birdHouseRidgeRoughness,
    side: DoubleSide,
};

export function BirdHouse({ stack, block, rotation }: EntityInstanceProps) {
    const { nodes } = useGameGLTF('BirdHouse');
    const [animatedRotation] = useAnimatedEntityRotation(rotation + 2);
    const currentStackHeight = useStackHeight(stack, block);

    return (
        <animated.group
            position={stack.position.clone().setY(currentStackHeight)}
            rotation={animatedRotation as unknown as [number, number, number]}
        >
            <mesh
                castShadow
                receiveShadow
                geometry={nodes.Birdhouse_Angled_Supports.geometry}
            >
                <meshStandardMaterial {...birdHouseWoodMaterial} />
                <SnowOverlay
                    geometry={nodes.Birdhouse_Angled_Supports.geometry}
                    maxThickness={0.08}
                    slopeExponent={2.8}
                    noiseScale={3}
                />
                <RainWetOverlay
                    geometry={nodes.Birdhouse_Angled_Supports.geometry}
                />
            </mesh>
            <mesh
                castShadow
                receiveShadow
                geometry={nodes.Birdhouse_Center_Post.geometry}
            >
                <meshStandardMaterial {...birdHouseWoodMaterial} />
                <SnowOverlay
                    geometry={nodes.Birdhouse_Center_Post.geometry}
                    maxThickness={0.04}
                    slopeExponent={4}
                    noiseScale={3.5}
                    coverageMultiplier={0.35}
                />
                <RainWetOverlay
                    geometry={nodes.Birdhouse_Center_Post.geometry}
                />
            </mesh>
            <mesh
                castShadow
                receiveShadow
                geometry={nodes.Birdhouse_Upper_Platform.geometry}
            >
                <meshStandardMaterial {...birdHouseWoodMaterial} />
                <SnowOverlay
                    geometry={nodes.Birdhouse_Upper_Platform.geometry}
                    maxThickness={0.07}
                    slopeExponent={2.6}
                    noiseScale={3}
                />
                <RainWetOverlay
                    geometry={nodes.Birdhouse_Upper_Platform.geometry}
                />
            </mesh>
            <mesh
                castShadow
                receiveShadow
                geometry={nodes.Birdhouse_Cabin_Walls.geometry}
            >
                <meshStandardMaterial {...birdHouseCabinMaterial} />
                <SnowOverlay
                    geometry={nodes.Birdhouse_Cabin_Walls.geometry}
                    maxThickness={0.05}
                    slopeExponent={3}
                    noiseScale={3.5}
                    coverageMultiplier={0.45}
                />
                <RainWetOverlay
                    geometry={nodes.Birdhouse_Cabin_Walls.geometry}
                />
            </mesh>
            <mesh
                castShadow
                receiveShadow
                geometry={nodes.Birdhouse_Perch.geometry}
            >
                <meshStandardMaterial {...birdHouseWoodMaterial} />
                <SnowOverlay
                    geometry={nodes.Birdhouse_Perch.geometry}
                    maxThickness={0.03}
                    slopeExponent={4}
                    noiseScale={4}
                    coverageMultiplier={0.3}
                />
                <RainWetOverlay geometry={nodes.Birdhouse_Perch.geometry} />
            </mesh>
            <mesh
                castShadow
                receiveShadow
                geometry={nodes.Birdhouse_Roof_Panels.geometry}
            >
                <meshStandardMaterial {...birdHouseRoofMaterial} />
                <SnowOverlay
                    geometry={nodes.Birdhouse_Roof_Panels.geometry}
                    maxThickness={0.12}
                    slopeExponent={2.4}
                    noiseScale={2.8}
                />
                <RainWetOverlay
                    geometry={nodes.Birdhouse_Roof_Panels.geometry}
                    topSurfaceBias={2.2}
                    glossiness={0.65}
                />
            </mesh>
            <mesh
                castShadow
                receiveShadow
                geometry={nodes.Birdhouse_Ridge_Cap.geometry}
            >
                <meshStandardMaterial {...birdHouseRidgeMaterial} />
                <SnowOverlay
                    geometry={nodes.Birdhouse_Ridge_Cap.geometry}
                    maxThickness={0.08}
                    slopeExponent={2.8}
                    noiseScale={3}
                />
                <RainWetOverlay
                    geometry={nodes.Birdhouse_Ridge_Cap.geometry}
                    topSurfaceBias={2.4}
                    glossiness={0.7}
                />
            </mesh>
        </animated.group>
    );
}
