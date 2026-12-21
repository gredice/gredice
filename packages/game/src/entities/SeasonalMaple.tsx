import { useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import type { Group } from 'three';
import { useAutumnState } from '../hooks/useAutumnState';
import {
    useFoliagePreview,
    useFoliagePreviewSettings,
} from '../hooks/useFoliagePreview';
import { useSeasonState, useSpringBlossom } from '../hooks/useSeasonState';
import { RainWetOverlay } from '../rain/RainWetOverlay';
import { useRegisterAutumnSource } from '../scene/AutumnSources';
import { getAutumnCanopyStage } from '../scene/autumnCanopy';
import { createAutumnFoliageGeometry } from '../scene/autumnFoliageGeometry';
import { getAutumnPaletteSeed } from '../scene/autumnPalette';
import { animated } from '../scene/sceneSpring';
import { SnowOverlay } from '../snow/SnowOverlay';
import type { EntityInstanceProps } from '../types/runtime/EntityInstanceProps';
import { useGameState } from '../useGameState';
import { useStackHeight } from '../utils/getStackHeight';
import { useGameGLTF } from '../utils/useGameGLTF';
import { useAnimatedEntityYaw } from './helpers/useAnimatedEntityRotation';
import { WeatheredEntityPart } from './helpers/WeatheredEntityPart';
import { mapleOverviewMesh, usesMapleOverview } from './seasonalMapleOverview';

const subscribeStaticCamera = () => () => {};

export function SeasonalMaple({
    stack,
    block,
    rotation,
    weatherDisabled,
}: EntityInstanceProps) {
    const { nodes, materials } = useGameGLTF('SeasonalMaple');
    const flowering = useSpringBlossom(weatherDisabled);
    const autumn = useAutumnState();
    const season = useSeasonState();
    const globalDisabled = useGameState(
        (state) => state.weatherVisualizationDisabled,
    );
    const disabled = Boolean(weatherDisabled || globalDisabled);
    const stage = getAutumnCanopyStage(
        disabled ? 1 : autumn.leafRetention,
        block.id,
    );
    const camera = useThree((state) => state.camera);
    const gameCamera = useGameState((state) => state.gameCamera);
    const overview = useSyncExternalStore(
        gameCamera?.subscribe ?? subscribeStaticCamera,
        () => usesMapleOverview(camera),
    );
    const reduced = overview && stage === 'full';
    const wood = reduced
        ? mapleOverviewMesh(nodes.SeasonalMaple_Wood)
        : nodes.SeasonalMaple_Wood;
    // The overview only changes indices. Keep one colour source across
    // zooms so the procedural crown and its own LODs stay mounted.
    const { foliagePreview, detail } = useFoliagePreviewSettings();
    const source =
        reduced && !(foliagePreview === 'clusters' && detail)
            ? mapleOverviewMesh(nodes.SeasonalMaple_Full)
            : stage === 'full'
              ? nodes.SeasonalMaple_Full
              : stage === 'thinning'
                ? nodes.SeasonalMaple_Thinning
                : nodes.SeasonalMaple_Sparse;
    const full = nodes.SeasonalMaple_Full.geometry;
    const color = materials['Material.SeasonalMaple.Leaves'].color;
    const progress =
        disabled || season.season === 'spring'
            ? 0
            : autumn.foliageColorProgress;
    const freshness = disabled ? 0 : autumn.springFreshness;
    const seed = getAutumnPaletteSeed(block.id);
    const colored = useMemo(
        () =>
            createAutumnFoliageGeometry(
                source.geometry,
                full,
                color,
                progress,
                seed,
                undefined,
                freshness,
            ),
        [source, full, color, progress, seed, freshness],
    );
    useEffect(() => () => colored.dispose(), [colored]);
    const { geometry, clustered } = useFoliagePreview(
        colored,
        'maple',
        seed,
        stage,
        {
            blossom: flowering
                ? nodes.SeasonalMaple_Blossom.geometry
                : undefined,
        },
    );
    const sourceRef = useRef<Group>(null);
    useRegisterAutumnSource(block.id, sourceRef, !disabled, 'maple');
    const height = useStackHeight(stack, block);
    const yaw = useAnimatedEntityYaw(rotation);
    return (
        <animated.group
            name={`SeasonalMaple:${block.id}`}
            userData={{ canopyStage: stage }}
            position={stack.position.clone().setY(height)}
            rotation-y={yaw}
        >
            {/* The shared falling-leaf sampler expects a support-plane plus 0.5 origin. */}
            <group ref={sourceRef} position-y={0.5} />
            <WeatheredEntityPart
                node={wood}
                material={wood.material}
                snow={
                    disabled
                        ? false
                        : { maxThickness: 0.025, coverageMultiplier: 0.45 }
                }
                rain={disabled ? false : { glossiness: 0.15 }}
            />
            <mesh
                name="SeasonalMaple_Canopy"
                geometry={geometry}
                castShadow
                receiveShadow
            >
                <meshStandardMaterial
                    color="white"
                    vertexColors
                    roughness={0.55}
                />
                {!disabled && (
                    <SnowOverlay
                        geometry={
                            clustered || flowering ? geometry : source.geometry
                        }
                        maxThickness={0.025}
                        coverageMultiplier={0.45}
                    />
                )}
                {!disabled && (
                    <RainWetOverlay
                        geometry={
                            clustered || flowering ? geometry : source.geometry
                        }
                        glossiness={0.15}
                    />
                )}
            </mesh>
        </animated.group>
    );
}
