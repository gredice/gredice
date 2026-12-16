import { useMemo } from 'react';
import { Vector3 } from 'three';
import { usePlantModel } from '../hooks/usePlantModel';
import type { GLTFResult } from '../models/GameAssets';
import { animated } from '../scene/sceneSpring';
import type { EntityInstanceProps } from '../types/runtime/EntityInstanceProps';
import { useStackHeight } from '../utils/getStackHeight';
import { useAnimatedEntityRotation } from './helpers/useAnimatedEntityRotation';

type LemonadeStandNode = GLTFResult['nodes'][keyof GLTFResult['nodes']];

const lemonadeStandScale = 0.45;

function getFootprintCenterOffset(rotation: number) {
    const normalizedRotation = ((Math.round(rotation) % 2) + 2) % 2;

    return normalizedRotation === 1
        ? new Vector3(0.5, 0, 1)
        : new Vector3(1, 0, 0.5);
}

// One mesh per material and class: `LemonadeStand_Body_*` is the cart,
// `LemonadeStand_Goods_*` the lemons, cups, flowers, leaves and menu writing,
// kept apart so that snow can be given to the body alone. Neither class has a
// snow overlay. The dispenser's liquid and glass and the eight
// `LemonadeStand_plant_leaf_*` leaves (see `plantFoliage.ts`) stay single nodes.
const liquidNode = 'LemonadeStand_dispenser_liquid';
const glassNode = 'LemonadeStand_dispenser_glass_outer';

function LemonadeStandPart({
    name,
    node,
}: {
    name: string;
    node: LemonadeStandNode;
}) {
    const liquid = name === liquidNode;
    const glass = name === glassNode;

    return (
        <mesh
            castShadow
            receiveShadow
            geometry={node.geometry}
            position={node.position}
            rotation={node.rotation}
            scale={node.scale}
            material={liquid || glass ? undefined : node.material}
        >
            {liquid && (
                <meshStandardMaterial
                    color="#b09635"
                    metalness={0}
                    roughness={0.15}
                    transparent
                    opacity={0.82}
                    depthWrite={false}
                />
            )}
            {glass && (
                <meshPhysicalMaterial
                    // Cool tinted glass albedo (on screen #d4ecf4), the
                    // glass_cool role in party-pass-lights-summer.py.
                    color="#8d9da3"
                    metalness={0}
                    roughness={0.12}
                    transparent
                    opacity={0.38}
                    depthWrite={false}
                />
            )}
        </mesh>
    );
}

export function LemonadeStand({ stack, block, rotation }: EntityInstanceProps) {
    const { nodes } = usePlantModel('LemonadeStand');
    const [animatedRotation] = useAnimatedEntityRotation(rotation);
    const currentStackHeight = useStackHeight(stack, block);
    const nodeEntries = useMemo(
        () =>
            Object.entries(nodes).filter(([name]) =>
                name.startsWith('LemonadeStand_'),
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
            scale={lemonadeStandScale}
        >
            {nodeEntries.map(([name, node]) => (
                <LemonadeStandPart key={name} name={name} node={node} />
            ))}
        </animated.group>
    );
}
