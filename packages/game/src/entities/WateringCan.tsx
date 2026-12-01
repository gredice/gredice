import type { ReactNode } from 'react';
import { DoubleSide } from 'three';
import type { GLTFResult } from '../models/GameAssets';
import { RainWetOverlay } from '../rain/RainWetOverlay';
import { animated } from '../scene/sceneSpring';
import { seasonalRoles } from '../scene/seasonalRoles';
import { SnowOverlay } from '../snow/SnowOverlay';
import { snowPresets } from '../snow/snowPresets';
import type { EntityInstanceProps } from '../types/runtime/EntityInstanceProps';
import { useStackHeight } from '../utils/getStackHeight';
import { useGameGLTF } from '../utils/useGameGLTF';
import { useAnimatedEntityRotation } from './helpers/useAnimatedEntityRotation';
import { WaterSurfaceMaterial } from './helpers/WaterSurfaceMaterial';

type WateringCanNodeName = Extract<
    keyof GLTFResult['nodes'],
    `WateringCan_${string}`
>;
type WateringCanNode = GLTFResult['nodes'][WateringCanNodeName];

function wateringCanMaterial(color: string, roughness: number) {
    return { color, metalness: 0, roughness, side: DoubleSide };
}

// Linear albedo in sRGB hex: the scene lights a sunlit face to about 3.2
// times its albedo (assets/scripts/party-pass-props.py). The roles are in
// GAME_ART.md: the drum is galvanised zinc, which shows #bfd2b0, and the
// wooden grip dark timber, #dc8427; the brass rose and its iron holes are
// the holiday gold and iron seasonal roles.
const zincMaterial = wateringCanMaterial('#747f6b', 0.4);
const brassMaterial = wateringCanMaterial(
    seasonalRoles.holidayGold.albedo,
    seasonalRoles.holidayGold.roughness,
);
const gripMaterial = wateringCanMaterial('#855224', 0.55);
const roseHoleMaterial = wateringCanMaterial(
    seasonalRoles.iron.albedo,
    seasonalRoles.iron.roughness,
);

/**
 * The can's lit parts, one mesh per colour. WateringCan below and the
 * instanced renderer in AdditionalEntityInstances.tsx both draw this list.
 */
export const wateringCanParts = [
    // Drum, hood, spout and carrying arch.
    { nodeName: 'WateringCan_Body', material: zincMaterial },
    { nodeName: 'WateringCan_Handle_Grip', material: gripMaterial },
    { nodeName: 'WateringCan_Rose_Head', material: brassMaterial },
    { nodeName: 'WateringCan_Rose_Face_Dots', material: roseHoleMaterial },
] satisfies {
    nodeName: WateringCanNodeName;
    material: ReturnType<typeof wateringCanMaterial>;
}[];

export const wateringCanScale = 0.35;

function WateringCanPart({
    children,
    node,
}: {
    children: ReactNode;
    node: WateringCanNode;
}) {
    return (
        <mesh
            castShadow
            receiveShadow
            geometry={node.geometry}
            position={node.position}
            rotation={node.rotation}
            scale={node.scale}
        >
            {children}
        </mesh>
    );
}

export function WateringCan({ stack, block, rotation }: EntityInstanceProps) {
    const { nodes } = useGameGLTF('WateringCan');
    const [animatedRotation] = useAnimatedEntityRotation(rotation);
    const currentStackHeight = useStackHeight(stack, block);

    return (
        <animated.group
            position={stack.position.clone().setY(currentStackHeight)}
            rotation={animatedRotation as unknown as [number, number, number]}
            scale={wateringCanScale}
        >
            {wateringCanParts.map(({ nodeName, material }) => {
                const node = nodes[nodeName];

                return (
                    <WateringCanPart key={nodeName} node={node}>
                        <meshStandardMaterial {...material} />
                        <SnowOverlay
                            geometry={node.geometry}
                            {...snowPresets.tool}
                        />
                        <RainWetOverlay
                            geometry={node.geometry}
                            topSurfaceBias={2.8}
                            darkness={0.82}
                            glossiness={0.88}
                        />
                    </WateringCanPart>
                );
            })}
            <WateringCanPart node={nodes.WateringCan_Water}>
                <WaterSurfaceMaterial />
            </WateringCanPart>
        </animated.group>
    );
}
