import { useThree } from '@react-three/fiber';
import { type ReactNode, useCallback } from 'react';
import { useDeferredSingleClick } from '../controls/useDeferredSingleClick';
import type { GameAssetName } from '../data/models';
import { useBlockVariant } from '../hooks/useBlockVariant';
import { useCurrentGarden } from '../hooks/useCurrentGarden';
import { usePlantModel } from '../hooks/usePlantModel';
import type { GLTFResult } from '../models/GameAssets';
import { RainWetOverlay } from '../rain/RainWetOverlay';
import { useSceneRenderRequest } from '../scene/SceneTime';
import { animated, useSpring } from '../scene/sceneSpring';
import { SnowOverlay } from '../snow/SnowOverlay';
import type { EntityInstanceProps } from '../types/runtime/EntityInstanceProps';
import { useGameState } from '../useGameState';
import { useStackHeight } from '../utils/getStackHeight';

import {
    type FenceGateBlockName,
    isFenceGateBlockName,
} from './fenceConnections';
import {
    getToggledFenceGateVariant,
    getWhiteGatePosts,
    isFenceGateOpen,
} from './fenceGateState';
import { AutumnGateDecor } from './helpers/AutumnGateDecor';
import { FenceGatePostsPart } from './helpers/FenceGatePostsPart';
import { useAnimatedEntityRotation } from './helpers/useAnimatedEntityRotation';
import { useEntityNeighbors } from './helpers/useEntityNeighbors';

type FenceGateNodeName = Extract<
    keyof GLTFResult['nodes'],
    `${FenceGateBlockName}_${string}`
>;

const gateHalfWidth = 0.43;

function WhiteGatePosts({
    block,
    children,
    rotation,
    stack,
}: EntityInstanceProps & { children: ReactNode }) {
    const fences = useEntityNeighbors(
        stack,
        block,
        (name) => name === 'WhiteFence',
    );
    const { hinge, latch } = getWhiteGatePosts(fences, rotation);
    return (
        <>
            {hinge && <group position-x={-gateHalfWidth}>{children}</group>}
            {latch && <group position-x={gateHalfWidth}>{children}</group>}
        </>
    );
}

const fenceGateConfigs = {
    WinterGate: {
        assetName: 'WinterGate',
        leafNodeNames: ['WinterGate_Leaf'],
        postsNodeNames: ['WinterGate_Model'],
        snowThickness: 0.07,
    },
    AutumnFenceGate: {
        assetName: 'AutumnFenceGate',
        leafNodeNames: [
            'AutumnFenceGate_Leaf_Mesh',
            'AutumnFenceGate_Leaf_Mesh_1',
        ],
        postsNodeNames: ['AutumnFenceGate_Posts'],
        snowThickness: 0.07,
    },
    FenceGate: {
        assetName: 'FenceGate',
        leafNodeNames: ['FenceGate_Leaf_Mesh', 'FenceGate_Leaf_Mesh_1'],
        postsNodeNames: ['FenceGate_Posts'],
        snowThickness: 0.07,
    },
    WhiteFenceGate: {
        assetName: 'WhiteFenceGate',
        leafNodeNames: [
            'WhiteFenceGate_Leaf_Mesh',
            'WhiteFenceGate_Leaf_Mesh_1',
        ],
        postsNodeNames: ['WhiteFenceGate_Posts'],
        snowThickness: 0.035,
    },
    StoneFenceGate: {
        assetName: 'StoneFenceGate',
        leafNodeNames: [
            'StoneFenceGate_Leaf_Mesh',
            'StoneFenceGate_Leaf_Mesh_1',
            'StoneFenceGate_Leaf_Mesh_2',
        ],
        postsNodeNames: [
            'StoneFenceGate_Posts_Mesh',
            'StoneFenceGate_Posts_Mesh_1',
            'StoneFenceGate_Posts_Mesh_2',
        ],
        snowThickness: 0.05,
    },
    PolishedStoneFenceGate: {
        assetName: 'PolishedStoneFenceGate',
        leafNodeNames: ['PolishedStoneFenceGate_Leaf'],
        postsNodeNames: ['PolishedStoneFenceGate_Posts'],
        snowThickness: 0.04,
    },
} satisfies Record<
    FenceGateBlockName,
    {
        assetName: GameAssetName;
        leafNodeNames: readonly FenceGateNodeName[];
        postsNodeNames: readonly FenceGateNodeName[];
        snowThickness: number;
    }
>;

function getFenceGateConfig(name: string) {
    return isFenceGateBlockName(name)
        ? fenceGateConfigs[name]
        : fenceGateConfigs.FenceGate;
}

export function FenceGate({ stack, block, rotation }: EntityInstanceProps) {
    const config = getFenceGateConfig(block.name);
    const { nodes } = usePlantModel(config.assetName);
    const gl = useThree((state) => state.gl);
    const requestRender = useSceneRenderRequest();
    const { data: garden } = useCurrentGarden();
    const { isPending, mutate: updateVariant } = useBlockVariant(garden);
    const hasActiveDragPreview = useGameState((state) =>
        Boolean(state.activeDragPreview),
    );
    const currentStackHeight = useStackHeight(stack, block);
    const covered = stack.blocks
        .slice(stack.blocks.indexOf(block) + 1)
        .some((above) => above.name.startsWith('Block_'));
    const [animatedRotation] = useAnimatedEntityRotation(rotation);
    const open = isFenceGateOpen(block);
    const requestAnimatedShadowRefresh = useCallback(() => {
        if (!gl.shadowMap.enabled) {
            return;
        }
        gl.shadowMap.needsUpdate = true;
        requestRender('fence-gate-shadow');
    }, [gl, requestRender]);
    const { rotation: leafRotation } = useSpring({
        initial: { rotation: [0, open ? -Math.PI / 2 : 0, 0] },
        config: {
            friction: 22,
            mass: 0.34,
            tension: 210,
        },
        onChange: requestAnimatedShadowRefresh,
        onRest: requestAnimatedShadowRefresh,
        rotation: [0, open ? -Math.PI / 2 : 0, 0],
    });
    const canToggle = Boolean(garden) && !hasActiveDragPreview;
    const handleClick = useDeferredSingleClick(() => {
        const belongsToCurrentGarden = garden?.stacks.some((gardenStack) =>
            gardenStack.blocks.some(
                (gardenBlock) => gardenBlock.id === block.id,
            ),
        );
        if (!canToggle || !belongsToCurrentGarden || isPending) {
            return;
        }
        updateVariant({
            blockId: block.id,
            variant: getToggledFenceGateVariant(block),
        });
    });

    return (
        <animated.group
            name={`FenceGate:${block.id}`}
            onClick={canToggle ? handleClick : undefined}
            position={stack.position.clone().setY(currentStackHeight)}
            rotation={animatedRotation as unknown as [number, number, number]}
        >
            {config.postsNodeNames.map((nodeName) => {
                const node = nodes[nodeName];
                const posts = (
                    <FenceGatePostsPart
                        key={nodeName}
                        node={node}
                        nodeName={nodeName}
                        blockId={block.id}
                        covered={covered}
                        snowThickness={config.snowThickness}
                    />
                );
                if (nodeName !== 'WhiteFenceGate_Posts') return posts;
                return (
                    <WhiteGatePosts
                        key={nodeName}
                        block={block}
                        rotation={rotation}
                        stack={stack}
                    >
                        {posts}
                    </WhiteGatePosts>
                );
            })}
            {block.name === 'AutumnFenceGate' && (
                <AutumnGateDecor node={nodes.AutumnFenceGate_Decor} />
            )}
            <animated.group
                name={`FenceGate:leaf:${block.id}`}
                position={[
                    block.name === 'WinterGate' ? -0.3 : -gateHalfWidth,
                    0,
                    0,
                ]}
                rotation={leafRotation as unknown as [number, number, number]}
            >
                {config.leafNodeNames.map((nodeName) => {
                    const node = nodes[nodeName];
                    return (
                        <mesh
                            key={nodeName}
                            castShadow
                            receiveShadow
                            geometry={node.geometry}
                            material={node.material}
                            position-x={block.name === 'WinterGate' ? 0.3 : 0}
                        >
                            <SnowOverlay
                                geometry={node.geometry}
                                maxThickness={config.snowThickness}
                                slopeExponent={2.9}
                                noiseScale={3.3}
                            />
                            <RainWetOverlay geometry={node.geometry} />
                        </mesh>
                    );
                })}
            </animated.group>
        </animated.group>
    );
}
