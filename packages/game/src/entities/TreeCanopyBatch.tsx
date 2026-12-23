import { useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { useAutumnFoliageGeometry } from '../hooks/useAutumnFoliageGeometry';
import { useAutumnState } from '../hooks/useAutumnState';
import { useFoliagePreview } from '../hooks/useFoliagePreview';
import { useSeasonState } from '../hooks/useSeasonState';
import {
    getAutumnTreeCanopyStage,
    type LeafyStage,
    resolveTreeFoliageColorProgress,
    treeCanopyGeometry,
} from '../scene/autumnCanopy';
import { getAutumnPaletteSeed } from '../scene/autumnPalette';
import { useIdleBreathingUniforms } from '../scene/IdleBreathingMotion';
import { bindIdleBreathingMaterial } from '../scene/idleBreathing';
import { isWebGpuRenderer } from '../scene/sceneRenderer';
import { nativeGarden } from '../scene/webgpu/nativeGarden';
import { useSnowOverlayVisible } from '../snow/SnowOverlay';
import { snowPresets } from '../snow/snowPresets';
import { useLocalSnowCoverCapsAny } from '../snow/useLocalSnowCover';
import { useGameState } from '../useGameState';
import { useGameGLTF } from '../utils/useGameGLTF';
import {
    type EntityBlockInstance,
    EntityInstancesGeometry,
} from './EntityInstancesBlock';
import { treeEntityScale } from './treeEntityScale';

export function TreeCanopyBatch({
    instances,
    palette,
    stage,
    renderSnow,
    flowering,
    snowOverlayMinCoverage,
}: {
    instances: EntityBlockInstance[];
    palette: string;
    stage: LeafyStage;
    flowering: boolean;
    renderSnow: boolean;
    snowOverlayMinCoverage: number;
}) {
    const { nodes, materials } = useGameGLTF('Tree');
    const webgpu = useThree((state) => isWebGpuRenderer(state.renderer));
    const autumn = useAutumnState();
    const disabled = useGameState(
        (state) => state.weatherVisualizationDisabled,
    );
    const season = useSeasonState();
    const progress = disabled
        ? 0
        : resolveTreeFoliageColorProgress(
              autumn.foliageColorProgress,
              season.season,
          );
    const selected = useMemo(
        () =>
            instances.filter(
                (instance) =>
                    getAutumnPaletteSeed(instance.block.id) === palette &&
                    // A bare tree has no crown, so it is in no batch.
                    getAutumnTreeCanopyStage(
                        disabled ? 1 : autumn.leafRetention,
                        instance.block.id,
                    ) === stage,
            ),
        [instances, palette, stage, disabled, autumn.leafRetention],
    );
    const snowLoaded = useSnowOverlayVisible({
        coverageMultiplier: snowPresets.treeCanopyInner.coverageMultiplier,
        minCoverage: snowOverlayMinCoverage,
    });
    // Local snow cover (the magic snow block) loads the crowns that wear a cap
    // of it; the batch breathes as one, so then all of it holds still.
    const localSnowLoaded = useLocalSnowCoverCapsAny(selected);
    // Crown and sprigs share one pivot and phase so they breathe together.
    // Snow overlays do not breathe, so a snowy crown holds still.
    const breathing = useIdleBreathingUniforms(
        'canopy',
        nodes.Tree_1_2.geometry,
        !(renderSnow && (snowLoaded || localSnowLoaded)),
    );
    const material = useMemo(() => {
        const source = materials['Material.Leaves'];
        const value = webgpu
            ? nativeGarden().createNativeIdleBreathingMaterial(
                  source,
                  breathing,
              )
            : source.clone();
        value.color.set('white');
        value.vertexColors = true;
        if (!webgpu) bindIdleBreathingMaterial(value, breathing);
        return value;
    }, [materials, breathing, webgpu]);
    useEffect(() => () => material.dispose(), [material]);
    const sprigMaterial = useMemo(() => {
        if (stage !== 'full') return null;
        const source = materials['Material.GrassPart'];
        const value = webgpu
            ? nativeGarden().createNativeIdleBreathingMaterial(
                  source,
                  breathing,
              )
            : source.clone();
        value.color.set('white');
        value.vertexColors = true;
        if (!webgpu) bindIdleBreathingMaterial(value, breathing);
        return value;
    }, [materials, stage, breathing, webgpu]);
    useEffect(() => () => sprigMaterial?.dispose(), [sprigMaterial]);
    const colored = useAutumnFoliageGeometry(
        treeCanopyGeometry(nodes, stage, flowering),
        nodes.Tree_1_2.geometry,
        materials['Material.Leaves'].color,
        progress,
        palette,
    );
    const { geometry, clustered } = useFoliagePreview(
        colored,
        'tree',
        palette,
        stage,
        {
            enabled: selected.length > 0,
            blossom: flowering ? nodes.Tree_Blossom.geometry : undefined,
        },
    );
    const sprigGeometry = useAutumnFoliageGeometry(
        nodes.Tree_1_3.geometry,
        nodes.Tree_1_2.geometry,
        materials['Material.GrassPart'].color,
        progress,
        palette,
    );
    return (
        <>
            <EntityInstancesGeometry
                instanceKey={`Tree:canopy:${palette}:${stage}`}
                instances={selected}
                geometry={geometry}
                material={material}
                scale={treeEntityScale}
                castShadow
                receiveShadow
                renderSnow={renderSnow}
                snow={snowPresets.treeCanopyInner}
                snowLift={0.002}
                snowOverlayMinCoverage={snowOverlayMinCoverage}
            />
            {!clustered && sprigMaterial && (
                <EntityInstancesGeometry
                    instanceKey={`Tree:sprigs:${palette}`}
                    instances={selected}
                    geometry={sprigGeometry}
                    material={sprigMaterial}
                    scale={treeEntityScale}
                    castShadow
                    receiveShadow
                />
            )}
        </>
    );
}
