import { useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { useAutumnFoliageGeometry } from '../hooks/useAutumnFoliageGeometry';
import { useAutumnState } from '../hooks/useAutumnState';
import { useFoliagePreview } from '../hooks/useFoliagePreview';
import { getAutumnCanopyStage, type LeafyStage } from '../scene/autumnCanopy';
import { getAutumnPaletteSeed } from '../scene/autumnPalette';
import { bushTextureColor } from '../scene/bushFoliage';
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

export function BushCanopyBatch({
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
    const { nodes, materials } = useGameGLTF('Bush');
    const webgpu = useThree((state) => isWebGpuRenderer(state.renderer));
    const autumn = useAutumnState();
    const disabled = useGameState(
        (state) => state.weatherVisualizationDisabled,
    );
    const progress = disabled ? 0 : autumn.foliageColorProgress;
    const selected = useMemo(
        () =>
            instances.filter(
                (instance) =>
                    getAutumnPaletteSeed(instance.block.id) === palette &&
                    getAutumnCanopyStage(
                        disabled ? 1 : autumn.leafRetention,
                        instance.block.id,
                    ) === stage,
            ),
        [instances, palette, stage, disabled, autumn.leafRetention],
    );
    // Sprigs collect snow before the mound does.
    const snowLoaded = useSnowOverlayVisible({
        coverageMultiplier: Math.max(
            snowPresets.bushCore.coverageMultiplier,
            snowPresets.bushFoliage.coverageMultiplier,
        ),
        minCoverage: snowOverlayMinCoverage,
    });
    // Local snow cover (the magic snow block) loads the bushes that wear a cap
    // of it; the batch breathes as one, so then all of it holds still.
    const localSnowLoaded = useLocalSnowCoverCapsAny(selected);
    // Mound and sprigs share one pivot and phase so they breathe together.
    // Snow overlays do not breathe, so a snowy bush holds still.
    const breathing = useIdleBreathingUniforms(
        'shrub',
        nodes.Bush_1_1.geometry,
        !(renderSnow && (snowLoaded || localSnowLoaded)),
    );
    const material = useMemo(() => {
        const source = materials['Material.ColorPaletteMain'];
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
        stage === 'full'
            ? nodes.Bush_1_1.geometry
            : stage === 'thinning'
              ? nodes.Bush_AutumnThinning.geometry
              : nodes.Bush_AutumnSparse.geometry,
        nodes.Bush_1_1.geometry,
        materials['Material.ColorPaletteMain'].color,
        progress,
        palette,
        bushTextureColor,
    );
    const { geometry, clustered } = useFoliagePreview(
        colored,
        'bush',
        palette,
        stage,
        {
            enabled: selected.length > 0,
            blossom: flowering ? nodes.Bush_Blossom.geometry : undefined,
            tint: bushTextureColor,
        },
    );
    const sprigGeometry = useAutumnFoliageGeometry(
        nodes.Bush_1_2.geometry,
        nodes.Bush_1_1.geometry,
        materials['Material.GrassPart'].color,
        progress,
        palette,
    );
    return (
        <>
            <EntityInstancesGeometry
                instanceKey={`Bush:canopy:${palette}:${stage}`}
                instances={selected}
                geometry={geometry}
                material={material}
                scale={[0.5, 0.5, 0.5]}
                castShadow
                receiveShadow
                renderSnow={renderSnow}
                snow={snowPresets.bushCore}
                snowLift={0.002}
                snowOverlayMinCoverage={snowOverlayMinCoverage}
            />
            {!clustered && sprigMaterial && (
                <EntityInstancesGeometry
                    instanceKey={`Bush:sprigs:${palette}`}
                    instances={selected}
                    geometry={sprigGeometry}
                    material={sprigMaterial}
                    scale={[0.5, 0.5, 0.5]}
                    castShadow
                    receiveShadow
                    renderSnow={renderSnow}
                    snow={snowPresets.bushFoliage}
                    snowLift={0.002}
                    snowOverlayMinCoverage={snowOverlayMinCoverage}
                />
            )}
        </>
    );
}
