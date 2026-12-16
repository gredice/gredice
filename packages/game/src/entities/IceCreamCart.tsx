import { useMemo } from 'react';
import { Vector3 } from 'three';
import { animated } from '../scene/sceneSpring';
import type { EntityInstanceProps } from '../types/runtime/EntityInstanceProps';
import { useStackHeight } from '../utils/getStackHeight';
import { useGameGLTF } from '../utils/useGameGLTF';
import { useAnimatedEntityRotation } from './helpers/useAnimatedEntityRotation';

const iceCreamCartScale = 0.45;

function getFootprintCenterOffset(rotation: number) {
    const normalizedRotation = ((Math.round(rotation) % 2) + 2) % 2;

    return normalizedRotation === 1
        ? new Vector3(0.5, 0, 1)
        : new Vector3(1, 0, 0.5);
}

export function IceCreamCart({ stack, block, rotation }: EntityInstanceProps) {
    const { nodes } = useGameGLTF('IceCreamCart');
    const [animatedRotation] = useAnimatedEntityRotation(rotation);
    const currentStackHeight = useStackHeight(stack, block);
    // One mesh per material and class: `IceCreamCart_Body_*` is the cart,
    // `IceCreamCart_Treats_*` the ice cream, cones, bottles and menu writing,
    // kept apart so that snow can be given to the body alone. Neither class
    // has a snow overlay.
    const nodeEntries = useMemo(
        () =>
            Object.entries(nodes).filter(([name]) =>
                name.startsWith('IceCreamCart_'),
            ),
        [nodes],
    );
    const position = stack.position
        .clone()
        .add(getFootprintCenterOffset(rotation))
        .setY(currentStackHeight + 0.05);

    return (
        <animated.group
            position={position}
            rotation={animatedRotation as unknown as [number, number, number]}
            scale={iceCreamCartScale}
        >
            {nodeEntries.map(([name, node]) => (
                <mesh
                    key={name}
                    castShadow
                    receiveShadow
                    geometry={node.geometry}
                    material={node.material}
                    position={node.position}
                    rotation={node.rotation}
                    scale={node.scale}
                />
            ))}
        </animated.group>
    );
}
