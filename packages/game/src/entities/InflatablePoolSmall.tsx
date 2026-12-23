import { DoubleSide } from 'three';
import type { GLTFResult } from '../models/GameAssets';
import { RainWetOverlay } from '../rain/RainWetOverlay';
import { animated } from '../scene/sceneSpring';
import { SnowOverlay } from '../snow/SnowOverlay';
import type { EntityInstanceProps } from '../types/runtime/EntityInstanceProps';
import { useStackHeight } from '../utils/getStackHeight';
import { useGameGLTF } from '../utils/useGameGLTF';
import { MeshDistortMaterial } from './helpers/AnimatedSurfaceMaterial';
import {
    resolveTimeDrivenMaterialSpeed,
    useTimeDrivenMaterialAnimation,
} from './helpers/timeDrivenMaterialAnimation';
import { useAnimatedEntityRotation } from './helpers/useAnimatedEntityRotation';

type InflatablePoolSmallNodeName = Extract<
    keyof GLTFResult['nodes'],
    `InflatablePoolSmall_${string}`
>;
type InflatablePoolSmallNode = GLTFResult['nodes'][InflatablePoolSmallNodeName];

const inflatablePoolSmallScale = 0.33;

const solidNodeNames = [
    'InflatablePoolSmall_OuterRingBottom',
    'InflatablePoolSmall_OuterRingMiddle',
    'InflatablePoolSmall_OuterRingTop',
    'InflatablePoolSmall_InnerWall',
] satisfies InflatablePoolSmallNodeName[];

function InflatablePoolSmallPart({ node }: { node: InflatablePoolSmallNode }) {
    return (
        <mesh
            castShadow
            receiveShadow
            geometry={node.geometry}
            material={node.material}
            position={node.position}
            rotation={node.rotation}
            scale={node.scale}
        >
            <SnowOverlay
                geometry={node.geometry}
                maxThickness={0.035}
                slopeRange={ringTopSlopeRange}
                noiseInfluence={0}
                noiseScale={3.4}
                coverageMultiplier={0.42}
            />
            <RainWetOverlay
                geometry={node.geometry}
                topSurfaceBias={2.8}
                glossiness={0.68}
            />
        </mesh>
    );
}

// Snow lies along the top of each round ring in one even band.
const ringTopSlopeRange = [0.6, 0.9] as const;

export function InflatablePoolSmall({
    stack,
    block,
    rotation,
}: EntityInstanceProps) {
    const { nodes } = useGameGLTF('InflatablePoolSmall');
    const [animatedRotation] = useAnimatedEntityRotation(rotation);
    const currentStackHeight = useStackHeight(stack, block);
    const position = stack.position.clone().setY(currentStackHeight + 0.015);
    const materialAnimationActive = useTimeDrivenMaterialAnimation();

    return (
        <animated.group
            position={position}
            rotation={animatedRotation as unknown as [number, number, number]}
            scale={inflatablePoolSmallScale}
        >
            {solidNodeNames.map((nodeName) => (
                <InflatablePoolSmallPart
                    key={nodeName}
                    node={nodes[nodeName]}
                />
            ))}
            <mesh
                geometry={nodes.InflatablePoolSmall_Water.geometry}
                position={nodes.InflatablePoolSmall_Water.position}
                rotation={nodes.InflatablePoolSmall_Water.rotation}
                scale={nodes.InflatablePoolSmall_Water.scale}
            >
                <MeshDistortMaterial
                    color="#2c678d"
                    depthWrite={false}
                    distort={0.1}
                    // Both faces of the thin disc are lit alike, so the
                    // order they are drawn in does not show.
                    forceSinglePass
                    metalness={0}
                    opacity={0.72}
                    roughness={0.15}
                    side={DoubleSide}
                    speed={resolveTimeDrivenMaterialSpeed(
                        1.2,
                        materialAnimationActive,
                    )}
                    transparent
                />
            </mesh>
        </animated.group>
    );
}
