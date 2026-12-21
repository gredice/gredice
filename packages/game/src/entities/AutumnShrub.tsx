import { useMemo } from 'react';
import type { BufferGeometry, Color, Mesh } from 'three';
import { useAutumnState } from '../hooks/useAutumnState';
import { useFoliagePreview } from '../hooks/useFoliagePreview';
import { useSeasonState, useSpringBlossom } from '../hooks/useSeasonState';
import type { CanopyStage } from '../scene/autumnCanopy';
import { animated } from '../scene/sceneSpring';
import type { EntityInstanceProps } from '../types/runtime/EntityInstanceProps';
import { useGameState } from '../useGameState';
import { useStackHeight } from '../utils/getStackHeight';
import { useGameGLTF } from '../utils/useGameGLTF';
import { getAutumnShrubAppearance } from './autumnShrubAppearance';
import { useAnimatedEntityYaw } from './helpers/useAnimatedEntityRotation';
import { WeatheredEntityPart } from './helpers/WeatheredEntityPart';

function useShrubLobe(
    node: Mesh,
    stage: CanopyStage,
    blossom: BufferGeometry | undefined,
    tint: Color,
) {
    const { geometry } = useFoliagePreview(
        node.geometry,
        'shrub',
        node.name,
        stage,
        { blossom, tint },
    );
    return useMemo(() => {
        if (geometry === node.geometry) return node;
        const lobe = node.clone(false);
        lobe.geometry = geometry;
        return lobe;
    }, [node, geometry]);
}

export function AutumnShrub({
    stack,
    block,
    rotation,
    weatherDisabled,
}: EntityInstanceProps) {
    const { nodes } = useGameGLTF('AutumnShrub');
    const flowering = useSpringBlossom(weatherDisabled);
    const autumn = useAutumnState();
    const season = useSeasonState();
    const globallyDisabled = useGameState(
        (state) => state.weatherVisualizationDisabled,
    );
    const disabled = Boolean(weatherDisabled || globallyDisabled);
    const { stage, gold, russet } = useMemo(
        () =>
            getAutumnShrubAppearance({
                autumn,
                season: season.season,
                blockId: block.id,
                disabled,
            }),
        [autumn, season.season, block.id, disabled],
    );
    const blossom = flowering ? nodes.AutumnShrub_Blossom.geometry : undefined;
    const height = useStackHeight(stack, block);
    const yaw = useAnimatedEntityYaw(rotation);
    const goldLobe = useShrubLobe(
        stage === 'thinning'
            ? nodes.AutumnShrub_ThinningGold
            : stage === 'sparse'
              ? nodes.AutumnShrub_SparseGold
              : nodes.AutumnShrub_FullGold,
        stage,
        blossom,
        gold,
    );
    const russetLobe = useShrubLobe(
        stage === 'thinning'
            ? nodes.AutumnShrub_ThinningRusset
            : stage === 'sparse'
              ? nodes.AutumnShrub_SparseRusset
              : nodes.AutumnShrub_FullRusset,
        stage,
        blossom,
        russet,
    );
    const foliage = stage === 'bare' ? [] : [goldLobe, russetLobe];
    const snow = disabled
        ? false
        : { maxThickness: 0.025, coverageMultiplier: 0.45 };
    const rain = disabled ? false : { glossiness: 0.2 };
    return (
        <animated.group
            name={`AutumnShrub:${block.id}`}
            userData={{ canopyStage: stage }}
            position={stack.position.clone().setY(height)}
            rotation-y={yaw}
        >
            <WeatheredEntityPart
                node={nodes.AutumnShrub_Wood}
                material={nodes.AutumnShrub_Wood.material}
                snow={snow}
                rain={rain}
            />
            {foliage.map((node, index) => (
                <WeatheredEntityPart
                    key={node.name}
                    node={node}
                    snow={snow}
                    rain={rain}
                >
                    {/* Per-instance owned materials: no cached GLTF colour or geometry mutation. */}
                    <meshStandardMaterial
                        key={
                            node.geometry.hasAttribute('color')
                                ? 'leaves'
                                : 'plain'
                        }
                        color={index === 0 ? gold : russet}
                        vertexColors={node.geometry.hasAttribute('color')}
                        roughness={0.55}
                        metalness={0}
                    />
                </WeatheredEntityPart>
            ))}
        </animated.group>
    );
}
