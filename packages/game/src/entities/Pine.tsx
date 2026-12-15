import { usePineModel, usePineVariantsEnabled } from '../hooks/usePineModel';
import { getPineSeed } from '../scene/foliageClusters';
import { animated } from '../scene/sceneSpring';
import { SnowOverlay } from '../snow/SnowOverlay';
import { snowPresets } from '../snow/snowPresets';
import type { EntityInstanceProps } from '../types/runtime/EntityInstanceProps';
import { useStackHeight } from '../utils/getStackHeight';
import { useAnimatedEntityRotation } from './helpers/useAnimatedEntityRotation';

export function Pine({ stack, block, rotation }: EntityInstanceProps) {
    const variants = usePineVariantsEnabled();
    const { geometry, material } = usePineModel(
        variants ? getPineSeed(block.id) : undefined,
    );
    const [animatedRotation] = useAnimatedEntityRotation(rotation);
    const currentStackHeight = useStackHeight(stack, block);

    return (
        <animated.group
            position={stack.position.clone().setY(currentStackHeight + 1)}
            rotation={animatedRotation as unknown as [number, number, number]}
            scale={[0.09, 1, 0.09]}
        >
            <mesh
                castShadow
                receiveShadow
                geometry={geometry}
                material={material}
            >
                <SnowOverlay geometry={geometry} {...snowPresets.pine} />
            </mesh>
        </animated.group>
    );
}
