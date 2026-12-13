import { useMemo, useRef } from 'react';
import type { Mesh, MeshStandardMaterial } from 'three';
import { animated } from '../scene/sceneSpring';
import { seasonalEmissive, seasonalRoles } from '../scene/seasonalRoles';
import { snowPresets } from '../snow/snowPresets';
import type { EntityInstanceProps } from '../types/runtime/EntityInstanceProps';
import { useStackHeight } from '../utils/getStackHeight';
import { useGameGLTF } from '../utils/useGameGLTF';
import { GardenNightLight } from './helpers/GardenNightLight';
import { useAnimatedEntityRotation } from './helpers/useAnimatedEntityRotation';
import { WeatheredEntityPart } from './helpers/WeatheredEntityPart';

// The warm lamp glow role: its day colour on the bulbs, its emissive at night.
const lightColor = seasonalEmissive.lampWarm;
const bulb = seasonalRoles.lampWarm;
// The bulb meshes extend into their sockets. Centre the light on the exposed globe.
export const doubleGardenLightPoleBulbs = [
    { node: 'DoubleGardenLightPole_BulbLeft', position: [-0.3, 1.78, 0] },
    { node: 'DoubleGardenLightPole_BulbRight', position: [0.3, 1.78, 0] },
] as const;
const bulbHalo = { opacity: 0.55, size: 0.45 };
const poleRain = {
    darkness: 0.7,
    glossiness: 0.78,
    topSurfaceBias: 2.7,
};

export function DoubleGardenLightPole({
    stack,
    block,
    rotation,
}: EntityInstanceProps) {
    const { materials, nodes } = useGameGLTF('DoubleGardenLightPole');
    const [animatedRotation] = useAnimatedEntityRotation(rotation);
    const currentStackHeight = useStackHeight(stack, block);

    return (
        <animated.group
            position={stack.position.clone().setY(currentStackHeight)}
            rotation={animatedRotation as unknown as [number, number, number]}
        >
            <WeatheredEntityPart
                material={materials['Material.DoubleGardenLightPole.Limestone']}
                node={nodes.DoubleGardenLightPole_LimestoneBase}
                rain={poleRain}
                snow={{ ...snowPresets.stone, maxThickness: 0.035 }}
            />
            <WeatheredEntityPart
                material={materials['Material.DoubleGardenLightPole.WarmWood']}
                node={nodes.DoubleGardenLightPole_Wood}
                rain={poleRain}
                snow={{ ...snowPresets.tool, maxThickness: 0.018 }}
            />
            <WeatheredEntityPart
                material={
                    materials['Material.DoubleGardenLightPole.WarmEnamel']
                }
                node={nodes.DoubleGardenLightPole_Shades}
                rain={poleRain}
                snow={{ ...snowPresets.tool, maxThickness: 0.025 }}
            />
            <WeatheredEntityPart
                material={materials['Material.DoubleGardenLightPole.DarkMetal']}
                node={nodes.DoubleGardenLightPole_DarkMetal}
                rain={poleRain}
                snow={{ ...snowPresets.tool, maxThickness: 0.018 }}
            />
            {doubleGardenLightPoleBulbs.map(({ node, position }) => (
                <PoleBulb
                    key={node}
                    lightKey={`${node}:${block.id}`}
                    node={nodes[node]}
                    position={position}
                />
            ))}
        </animated.group>
    );
}

function PoleBulb({
    lightKey,
    node,
    position,
}: {
    lightKey: string;
    node: Mesh;
    position: readonly [number, number, number];
}) {
    const glowMaterialRef = useRef<MeshStandardMaterial>(null);
    const emissiveMaterialRefs = useMemo(() => [glowMaterialRef], []);

    return (
        <>
            <WeatheredEntityPart
                castShadow={false}
                node={node}
                receiveShadow={false}
            >
                <meshStandardMaterial
                    color={bulb.albedo}
                    emissive={lightColor}
                    emissiveIntensity={0.28}
                    metalness={0}
                    ref={glowMaterialRef}
                    roughness={bulb.roughness}
                />
            </WeatheredEntityPart>
            {/* A gentler falloff keeps the two nearby lights from washing out the post. */}
            <GardenNightLight
                color={lightColor}
                decay={1}
                distance={5}
                emissiveBaseIntensity={0.28}
                emissiveMaterialRefs={emissiveMaterialRefs}
                emissivePeakIntensity={4.6}
                halo={bulbHalo}
                lightIntensity={0.9}
                lightKey={lightKey}
                position={position}
            />
        </>
    );
}
