import { useMemo } from 'react';
import type { Mesh } from 'three';
import { animated } from '../scene/sceneSpring';
import type { EntityInstanceProps } from '../types/runtime/EntityInstanceProps';
import { useStackHeight } from '../utils/getStackHeight';
import { useGameGLTF } from '../utils/useGameGLTF';
import { sheepModelScale } from './farmAnimals/farmAnimalModelScales';
import { useAnimatedEntityRotation } from './helpers/useAnimatedEntityRotation';

export function Sheep({ stack, block, rotation }: EntityInstanceProps) {
    const gltf = useGameGLTF('Sheep');
    const currentStackHeight = useStackHeight(stack, block);
    const [animatedRotation] = useAnimatedEntityRotation(rotation);
    const model = useMemo(() => {
        const clone = gltf.scene.clone(true);
        clone.traverse((object) => {
            if ('isMesh' in object && object.isMesh) {
                const mesh = object as Mesh;
                mesh.castShadow = false;
                mesh.receiveShadow = true;
            }
        });
        return clone.getObjectByName('Sheep_Root') ?? clone;
    }, [gltf.scene]);

    return (
        <animated.group
            position={stack.position.clone().setY(currentStackHeight + 0.025)}
            rotation={animatedRotation as unknown as [number, number, number]}
            scale={sheepModelScale}
        >
            <primitive object={model} />
        </animated.group>
    );
}
