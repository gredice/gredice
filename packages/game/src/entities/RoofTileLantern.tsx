import { useMemo, useRef } from 'react';
import type { MeshStandardMaterial } from 'three';
import { animated } from '../scene/sceneSpring';
import { seasonalEmissive, seasonalRoles } from '../scene/seasonalRoles';
import { snowPresets } from '../snow/snowPresets';
import type { EntityInstanceProps } from '../types/runtime/EntityInstanceProps';
import { useStackHeight } from '../utils/getStackHeight';
import { useGameGLTF } from '../utils/useGameGLTF';
import { GardenNightLight } from './helpers/GardenNightLight';
import { useAnimatedEntityRotation } from './helpers/useAnimatedEntityRotation';
import { WeatheredEntityPart } from './helpers/WeatheredEntityPart';

// The lantern glow role: its day colour on the ember, its emissive at night.
const roofTileGlowColor = seasonalEmissive.lanternGlow;
const roofTileSource = seasonalRoles.lanternGlow;
const roofTileLightPosition = [0, 0.23, 0] as const;
const tileRain = {
    darkness: 0.82,
    glossiness: 0.68,
    topSurfaceBias: 2.2,
};

export function RoofTileLantern({
    stack,
    block,
    rotation,
}: EntityInstanceProps) {
    const { materials, nodes } = useGameGLTF('RoofTileLantern');
    const [animatedRotation] = useAnimatedEntityRotation(rotation);
    const currentStackHeight = useStackHeight(stack, block);
    const glowMaterialRef = useRef<MeshStandardMaterial>(null);
    const emissiveMaterialRefs = useMemo(() => [glowMaterialRef], []);

    return (
        <animated.group
            position={stack.position.clone().setY(currentStackHeight)}
            rotation={animatedRotation as unknown as [number, number, number]}
        >
            <WeatheredEntityPart
                material={materials['Material.RoofTileLantern.Terracotta']}
                node={nodes.RoofTileLantern_Tiles}
                rain={tileRain}
                snow={{ ...snowPresets.stone, maxThickness: 0.035 }}
            />
            <WeatheredEntityPart
                material={materials['Material.RoofTileLantern.Limestone']}
                node={nodes.RoofTileLantern_LimestoneCore}
                rain={tileRain}
                snow={{ ...snowPresets.stone, maxThickness: 0.025 }}
            />
            <WeatheredEntityPart
                castShadow={false}
                node={nodes.RoofTileLantern_Glow}
                receiveShadow={false}
            >
                <meshStandardMaterial
                    color={roofTileSource.albedo}
                    emissive={roofTileGlowColor}
                    emissiveIntensity={0.3}
                    metalness={0}
                    ref={glowMaterialRef}
                    roughness={roofTileSource.roughness}
                />
            </WeatheredEntityPart>
            {/* The light sits a hand's width from the tiles' hollows. Keep it
                faint so the clay reads warm terracotta at night, not white. */}
            <GardenNightLight
                color={roofTileGlowColor}
                decay={1.4}
                distance={3}
                emissiveBaseIntensity={0.3}
                emissiveMaterialRefs={emissiveMaterialRefs}
                emissivePeakIntensity={4.6}
                lightIntensity={0.04}
                lightKey={`RoofTileLantern:${block.id}`}
                position={roofTileLightPosition}
            />
        </animated.group>
    );
}
