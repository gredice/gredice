import { usePlantModel } from '../hooks/usePlantModel';
import { animated } from '../scene/sceneSpring';
import { SnowOverlay } from '../snow/SnowOverlay';
import { snowPresets } from '../snow/snowPresets';
import type { EntityInstanceProps } from '../types/runtime/EntityInstanceProps';
import { useStackHeight } from '../utils/getStackHeight';
import { MeshWobbleMaterial } from './helpers/AnimatedSurfaceMaterial';
import {
    resolveTimeDrivenMaterialSpeed,
    useTimeDrivenMaterialAnimation,
} from './helpers/timeDrivenMaterialAnimation';
import { useAnimatedEntityRotation } from './helpers/useAnimatedEntityRotation';
import { tulipBouquetStems } from './tulipBouquet';

export function Tulip({ stack, block, rotation }: EntityInstanceProps) {
    const { nodes, materials } = usePlantModel('Tulip');
    const leaf = nodes.Tulip_Leaves;
    const leafMaterial = Array.isArray(leaf.material)
        ? materials['Material.GrassPart']
        : leaf.material;
    const [animatedRotation] = useAnimatedEntityRotation(rotation);
    const currentStackHeight = useStackHeight(stack, block);
    const materialAnimationActive = useTimeDrivenMaterialAnimation();

    return (
        <animated.group
            position={stack.position.clone().setY(currentStackHeight)}
            rotation={animatedRotation as unknown as [number, number, number]}
        >
            {tulipBouquetStems.map((stem) => (
                <group
                    key={stem.key}
                    position={stem.position}
                    rotation={stem.rotation}
                    scale={stem.scale}
                >
                    <mesh
                        castShadow
                        receiveShadow
                        geometry={nodes.Tulip.geometry}
                        material={materials['Material.ColorPaletteMain']}
                    >
                        <SnowOverlay
                            geometry={nodes.Tulip.geometry}
                            {...snowPresets.flower}
                        />
                    </mesh>
                    <mesh castShadow receiveShadow geometry={leaf.geometry}>
                        <MeshWobbleMaterial
                            {...materials['Material.GrassPart']}
                            vertexColors={leafMaterial.vertexColors}
                            side={leafMaterial.side}
                            factor={0.015}
                            speed={resolveTimeDrivenMaterialSpeed(
                                2,
                                materialAnimationActive,
                            )}
                        />
                        <SnowOverlay
                            geometry={leaf.geometry}
                            {...snowPresets.flower}
                        />
                    </mesh>
                </group>
            ))}
        </animated.group>
    );
}
