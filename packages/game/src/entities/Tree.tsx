import { useRef } from 'react';
import type { Group } from 'three';
import { useAutumnFoliageGeometry } from '../hooks/useAutumnFoliageGeometry';
import { useAutumnState } from '../hooks/useAutumnState';
import { useFoliagePreview } from '../hooks/useFoliagePreview';
import { useSeasonState, useSpringBlossom } from '../hooks/useSeasonState';
import { useRegisterAutumnSource } from '../scene/AutumnSources';
import {
    getAutumnTreeCanopyStage,
    resolveTreeFoliageColorProgress,
    treeCanopyGeometry,
} from '../scene/autumnCanopy';
import { getAutumnPaletteSeed } from '../scene/autumnPalette';
import { animated } from '../scene/sceneSpring';
import { SnowOverlay } from '../snow/SnowOverlay';
import { snowPresets } from '../snow/snowPresets';
import type { EntityInstanceProps } from '../types/runtime/EntityInstanceProps';
import { useGameState } from '../useGameState';
import { useStackHeight } from '../utils/getStackHeight';
import { useGameGLTF } from '../utils/useGameGLTF';
import {
    MeshDistortMaterial,
    MeshWobbleMaterial,
} from './helpers/AnimatedSurfaceMaterial';
import {
    resolveTimeDrivenMaterialSpeed,
    useTimeDrivenMaterialAnimation,
} from './helpers/timeDrivenMaterialAnimation';
import { useAnimatedEntityRotation } from './helpers/useAnimatedEntityRotation';
import { treeEntityScale } from './treeEntityScale';

export function Tree({
    stack,
    block,
    rotation,
    weatherDisabled,
}: EntityInstanceProps) {
    const sourceRef = useRef<Group>(null);
    useRegisterAutumnSource(block.id, sourceRef, !weatherDisabled);
    const { nodes, materials } = useGameGLTF('Tree');
    const flowering = useSpringBlossom(weatherDisabled);
    const autumn = useAutumnState();
    const season = useSeasonState();
    const visualizationDisabled = useGameState(
        (state) => state.weatherVisualizationDisabled,
    );
    const progress =
        weatherDisabled || visualizationDisabled
            ? 0
            : resolveTreeFoliageColorProgress(
                  autumn.foliageColorProgress,
                  season.season,
              );
    const canopyStage = getAutumnTreeCanopyStage(
        weatherDisabled || visualizationDisabled ? 1 : autumn.leafRetention,
        block.id,
    );
    const canopyGeometry = treeCanopyGeometry(nodes, canopyStage, flowering);
    const palette = getAutumnPaletteSeed(block.id);
    const colored = useAutumnFoliageGeometry(
        canopyGeometry,
        nodes.Tree_1_2.geometry,
        materials['Material.Leaves'].color,
        progress,
        palette,
    );
    const { geometry: leafGeometry, clustered } = useFoliagePreview(
        colored,
        'tree',
        palette,
        canopyStage,
        { blossom: flowering ? nodes.Tree_Blossom.geometry : undefined },
    );
    const sprigGeometry = useAutumnFoliageGeometry(
        nodes.Tree_1_3.geometry,
        nodes.Tree_1_2.geometry,
        materials['Material.GrassPart'].color,
        progress,
        palette,
    );
    const [animatedRotation] = useAnimatedEntityRotation(rotation);
    const currentStackHeight = useStackHeight(stack, block);
    const materialAnimationActive = useTimeDrivenMaterialAnimation();

    return (
        <animated.group
            ref={sourceRef}
            position={stack.position.clone().setY(currentStackHeight + 0.5)}
            scale={treeEntityScale}
            rotation={animatedRotation as unknown as [number, number, number]}
        >
            <mesh
                castShadow
                receiveShadow
                geometry={nodes.Tree_1_1.geometry}
                material={materials['Material.Planks']}
            />
            {canopyStage !== 'bare' && (
                <>
                    <mesh
                        name={`Autumn:Canopy:${block.id}`}
                        castShadow
                        receiveShadow
                        geometry={leafGeometry}
                    >
                        <MeshDistortMaterial
                            {...materials['Material.Leaves']}
                            color="white"
                            vertexColors
                            distort={0.1}
                            speed={resolveTimeDrivenMaterialSpeed(
                                2,
                                materialAnimationActive,
                            )}
                        />
                    </mesh>
                    <SnowOverlay
                        geometry={
                            clustered || flowering
                                ? leafGeometry
                                : canopyGeometry
                        }
                        {...snowPresets.treeCanopyInner}
                        renderOrder={2}
                    />
                </>
            )}
            {canopyStage !== 'full' && (
                <>
                    <mesh
                        name={`Autumn:Branches:${block.id}`}
                        castShadow
                        receiveShadow
                        geometry={nodes.Tree_AutumnBranches.geometry}
                        material={materials['Material.Planks']}
                    />
                    <SnowOverlay
                        geometry={nodes.Tree_AutumnBranches.geometry}
                        {...snowPresets.treeBranches}
                    />
                </>
            )}
            {!clustered && canopyStage === 'full' && (
                <mesh
                    name={`Autumn:Sprigs:${block.id}`}
                    castShadow
                    receiveShadow
                    geometry={sprigGeometry}
                >
                    <MeshWobbleMaterial
                        {...materials['Material.GrassPart']}
                        color="white"
                        vertexColors
                        factor={0.02}
                        speed={resolveTimeDrivenMaterialSpeed(
                            2,
                            materialAnimationActive,
                        )}
                    />
                </mesh>
            )}
        </animated.group>
    );
}
