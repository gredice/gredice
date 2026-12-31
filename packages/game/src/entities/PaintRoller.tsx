import { type ThreeEvent, useThree } from '@react-three/fiber';
import { type ReactNode, useLayoutEffect, useState } from 'react';
import { MeshStandardMaterial } from 'three';
import { areBlockInteractionsSuppressed } from '../controls/blockInteractionSuppression';
import { isDraggedClick } from '../controls/deferredClick';
import { useCycleGardenBackgroundPalette } from '../hooks/useCycleGardenBackgroundPalette';
import type { GLTFResult } from '../models/GameAssets';
import { RainWetOverlay } from '../rain/RainWetOverlay';
import { useSceneRenderRequest } from '../scene/SceneTime';
import { animated } from '../scene/sceneSpring';
import { SnowOverlay } from '../snow/SnowOverlay';
import { snowPresets } from '../snow/snowPresets';
import type { EntityInstanceProps } from '../types/runtime/EntityInstanceProps';
import { useGameState } from '../useGameState';
import { useStackHeight } from '../utils/getStackHeight';
import { useGameGLTF } from '../utils/useGameGLTF';
import { HoverOutline } from './helpers/HoverOutline';
import { useAnimatedEntityRotation } from './helpers/useAnimatedEntityRotation';
import {
    acquirePaintRollerMaterial,
    setPaintRollerColor,
} from './paintRollerMaterial';

type PaintRollerNodeName = Extract<
    keyof GLTFResult['nodes'],
    `PaintRoller_${string}`
>;
type PaintRollerNode = GLTFResult['nodes'][PaintRollerNodeName];

const allNodeNames = [
    'PaintRoller_Sleeve',
    'PaintRoller_Sleeve_Shadow',
    'PaintRoller_EndCap_Left',
    'PaintRoller_EndCap_Right',
    'PaintRoller_EndHub',
    'PaintRoller_Frame',
    'PaintRoller_Handle',
    'PaintRoller_Handle_Collar_Top',
    'PaintRoller_Handle_Collar_Bottom',
] satisfies PaintRollerNodeName[];

const paintRollerScale = 0.352;

function useRollerPaint(sleeve: MeshStandardMaterial) {
    const scene = useThree((state) => state.scene);
    const request = useSceneRenderRequest();
    // This is the same optimistic selection the sky uses, including rollback.
    const palette = useGameState((state) => state.backgroundPaletteIndex);
    const [paint, setPaint] = useState<MeshStandardMaterial>();
    useLayoutEffect(() => {
        const lease = acquirePaintRollerMaterial(scene, sleeve);
        if (lease.material instanceof MeshStandardMaterial) {
            setPaint(lease.material);
        }
        return lease.release;
    }, [scene, sleeve]);
    useLayoutEffect(() => {
        if (!paint) return;
        setPaintRollerColor(paint.color, sleeve.color, palette);
        request('paint-roller');
    }, [paint, palette, request, sleeve]);
    return paint;
}

function PaintRollerPart({
    children,
    material,
    node,
}: {
    children?: ReactNode;
    material?: MeshStandardMaterial;
    node: PaintRollerNode;
}) {
    return (
        <mesh
            castShadow
            receiveShadow
            geometry={node.geometry}
            material={material ?? node.material}
            position={node.position}
            rotation={node.rotation}
            scale={node.scale}
        >
            {children}
        </mesh>
    );
}

export function PaintRoller({ stack, block, rotation }: EntityInstanceProps) {
    const { nodes, materials } = useGameGLTF('PaintRoller');
    const paint = useRollerPaint(materials['Material.PaintRoller.Sleeve']);
    const [animatedRotation] = useAnimatedEntityRotation(rotation);
    const currentStackHeight = useStackHeight(stack, block);
    const cycleBackgroundPalette = useCycleGardenBackgroundPalette();
    const [hovered, setHovered] = useState(false);

    function handleClick(event: ThreeEvent<MouseEvent>) {
        event.stopPropagation();
        if (isDraggedClick(event)) return;
        // Not after a hold-release, and not while Expand owns taps.
        if (areBlockInteractionsSuppressed()) {
            return;
        }
        cycleBackgroundPalette();
    }

    function handlePointerEnter(event: ThreeEvent<PointerEvent>) {
        event.stopPropagation();
        setHovered(true);
    }

    function handlePointerLeave(event: ThreeEvent<PointerEvent>) {
        event.stopPropagation();
        setHovered(false);
    }

    return (
        <HoverOutline color="white" hovered={hovered} thickness={7}>
            <animated.group
                onClick={handleClick}
                onPointerEnter={handlePointerEnter}
                onPointerLeave={handlePointerLeave}
                position={stack.position.clone().setY(currentStackHeight)}
                rotation={
                    animatedRotation as unknown as [number, number, number]
                }
                scale={paintRollerScale}
            >
                {allNodeNames.map((nodeName) => {
                    const node = nodes[nodeName];

                    return (
                        <PaintRollerPart
                            key={nodeName}
                            node={node}
                            material={
                                nodeName === 'PaintRoller_Sleeve'
                                    ? paint
                                    : undefined
                            }
                        >
                            <SnowOverlay
                                geometry={node.geometry}
                                {...snowPresets.tool}
                            />
                            <RainWetOverlay
                                geometry={node.geometry}
                                topSurfaceBias={2.6}
                                darkness={0.78}
                                glossiness={0.88}
                            />
                        </PaintRollerPart>
                    );
                })}
            </animated.group>
        </HoverOutline>
    );
}
