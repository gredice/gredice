import type { ThreeEvent } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import type { Group } from 'three';
import { usePlantDetail } from '../hooks/useFoliagePreview';
import { usePlantModel } from '../hooks/usePlantModel';
import type { GLTFResult } from '../models/GameAssets';
import { sunflowerScale } from '../scene/plantFoliage';
import { useSceneFrame } from '../scene/SceneFrameProvider';
import {
    useSceneFixedTimeSeconds,
    useSceneTimeInvalidation,
} from '../scene/SceneTime';
import { animated } from '../scene/sceneSpring';
import { getSunflowerHead } from '../scene/sunflowerHead';
import type { EntityInstanceProps } from '../types/runtime/EntityInstanceProps';
import { useGameState } from '../useGameState';
import { useStackHeight } from '../utils/getStackHeight';
import { useGameGLTF } from '../utils/useGameGLTF';
import { useAnimatedEntityRotation } from './helpers/useAnimatedEntityRotation';

type SunflowerNodeName = Extract<
    keyof GLTFResult['nodes'],
    `Sunflower_${string}`
>;

const plantParts = [
    'Sunflower_Stem',
    'Sunflower_Leaves',
    'Sunflower_Leaves_Dark',
] satisfies SunflowerNodeName[];

const headParts = [
    'Sunflower_Calyx',
    'Sunflower_Petals',
    'Sunflower_Petals_Shadow',
    'Sunflower_Center',
    'Sunflower_Seeds',
] satisfies SunflowerNodeName[];

// The plant meshes share the base origin. All head meshes share the
// authored pivot, so the same local geometry also fits a standalone reward.
function SunflowerParts({
    nodes,
    parts,
}: {
    nodes: GLTFResult['nodes'];
    parts: SunflowerNodeName[];
}) {
    return (
        <>
            {parts.map((name) => (
                <mesh
                    key={name}
                    name={name}
                    castShadow
                    receiveShadow
                    geometry={nodes[name].geometry}
                    material={nodes[name].material}
                />
            ))}
        </>
    );
}

function SunflowerHead({ nodes }: { nodes: GLTFResult['nodes'] }) {
    const detail = usePlantDetail('sunflower');
    if (!detail) return <SunflowerParts nodes={nodes} parts={headParts} />;
    const head = getSunflowerHead(nodes.Sunflower_Center.geometry);
    return (
        <mesh
            name="Sunflower_Head"
            castShadow
            receiveShadow
            geometry={head.geometry}
            material={head.material}
        />
    );
}

function getHeadRotation(timeOfDay: number) {
    const daylight = Math.max(0, Math.sin(((timeOfDay - 0.2) / 0.6) * Math.PI));
    const dayProgress = Math.min(1, Math.max(0, (timeOfDay - 0.2) / 0.6));
    const nightAmount = 1 - daylight;

    return {
        pitch:
            -0.18 - nightAmount * 0.62 + Math.sin(dayProgress * Math.PI) * 0.08,
        roll: Math.sin(timeOfDay * Math.PI * 2) * 0.035,
        yaw: (dayProgress - 0.5) * 0.54 * daylight,
    };
}

export function SunflowerHeadModel({
    onClick,
    position,
    rotation,
    scale = 1,
}: {
    onClick?: (event: ThreeEvent<MouseEvent>) => void;
    position?: [number, number, number];
    rotation?: [number, number, number];
    scale?: number;
}) {
    const { nodes } = useGameGLTF('Sunflower');

    return (
        // biome-ignore lint/a11y/noStaticElementInteractions: Three.js group uses raycast picking for the collectible model.
        <group
            onClick={onClick}
            position={position}
            rotation={rotation}
            scale={scale}
        >
            <SunflowerHead nodes={nodes} />
        </group>
    );
}

export function Sunflower({ stack, block, rotation }: EntityInstanceProps) {
    const { nodes } = usePlantModel('Sunflower');
    const [animatedRotation] = useAnimatedEntityRotation(rotation);
    const currentStackHeight = useStackHeight(stack, block);
    const timeOfDay = useGameState((state) => state.timeOfDay);
    const target = getHeadRotation(timeOfDay);
    const headRef = useRef<Group>(null);
    const fixedTimeSeconds = useSceneFixedTimeSeconds();
    const phase = useMemo(() => {
        let hash = 0;
        const key = `${block.id}:${stack.position.x}:${stack.position.z}`;
        for (let index = 0; index < key.length; index += 1) {
            hash = (hash * 31 + key.charCodeAt(index)) % 100_000;
        }
        return (hash / 100_000) * Math.PI * 2;
    }, [block.id, stack.position.x, stack.position.z]);
    useSceneTimeInvalidation(
        'sunflower-head-animation',
        fixedTimeSeconds === undefined,
    );

    useSceneFrame(({ elapsed: frameElapsed }) => {
        const head = headRef.current;
        if (!head) {
            return;
        }

        const elapsedTime = fixedTimeSeconds ?? frameElapsed;
        const breeze = Math.sin(elapsedTime * 0.7 + phase) * 0.025;
        if (fixedTimeSeconds !== undefined) {
            head.rotation.set(target.pitch + breeze, target.yaw, target.roll);
            return;
        }
        head.rotation.x += (target.pitch + breeze - head.rotation.x) * 0.06;
        head.rotation.y += (target.yaw - head.rotation.y) * 0.06;
        head.rotation.z += (target.roll - head.rotation.z) * 0.06;
    });

    return (
        <animated.group
            position={stack.position.clone().setY(currentStackHeight)}
            rotation-y={animatedRotation?.to((_, y) => y)}
            scale={sunflowerScale}
        >
            <SunflowerParts nodes={nodes} parts={plantParts} />
            <group ref={headRef} position={nodes.Sunflower_Center.position}>
                <SunflowerHead nodes={nodes} />
            </group>
        </animated.group>
    );
}
