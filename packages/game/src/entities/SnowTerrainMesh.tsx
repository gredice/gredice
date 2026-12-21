import { type ThreeElements, useThree } from '@react-three/fiber';
import { useContext, useEffect, useLayoutEffect, useMemo } from 'react';
import type { BufferGeometry, Material } from 'three';
import { useGameFlags } from '../GameFlagsContext';
import { registerCloudShadowAttenuationMaterialCandidate } from '../scene/cloudShadowAttenuation';
import { createWeatherSurfaceMaterialWithInactiveShader } from '../scene/inactiveMaterialShader';
import { isWebGpuRenderer } from '../scene/sceneRenderer';
import { useIntegratedWeatherSurfaceAvailable } from '../scene/WeatherSurfaceUniformProvider';
import {
    supportsIntegratedWeatherSurfaceMaterial,
    type WeatherSurfaceMaterialOptions,
} from '../scene/weatherSurfaceMaterial';
import { createNativeTerrainWeather } from '../scene/webgpu/nativeTerrainWeather';
import { SnowOverlay } from '../snow/SnowOverlay';
import { snowPresets } from '../snow/snowPresets';
import {
    GroundSnowMinCoverageContext,
    groundSnowLift,
    useGroundSnowSurface,
} from '../snow/useGroundSnowSurface';
import { useLocalSnowCoverReached } from '../snow/useLocalSnowCover';
import {
    getBlockPlacementDropAnimationForBlockId,
    useGameState,
} from '../useGameState';
import { chunkInstanceKey } from './chunkedMeshGeometry';
import { useBlockFaceNeighborhood } from './GreedyBlockMesh';
import { EntityPreviewContext } from './helpers/EntityPreviewContext';
import {
    getIndividualSnowFaceCoverage,
    getSnowTileOverlayPreset,
    getWinterSnowSurfaceGeometry,
    hideSnowTileSides,
} from './winterTerrainLayout';

const inactiveRain: WeatherSurfaceMaterialOptions['rain'] = {
    enabled: false,
    bounds: { min: [-0.5, 0, -0.5], max: [0.5, 0.4, 0.5] },
    darkness: 0,
    glossiness: 0,
    topSurfaceBias: 0,
    wetnessUniform: { value: 0 },
    puddleStrengthUniform: { value: 0 },
};

export function SnowTerrainMesh({
    geometry,
    material,
    weatherDisabled,
    track,
    trackJoins,
    hiddenSides = 0,
    snowSkirts = false,
    blockId,
    terrainOrigin,
    terrainRotation = 0,
    ...mesh
}: Omit<ThreeElements['mesh'], 'geometry' | 'material'> & {
    geometry: BufferGeometry;
    material: Material | Material[];
    weatherDisabled?: boolean;
    track?: 'flat' | 'ramp';
    trackJoins?: number;
    hiddenSides?: number;
    snowSkirts?: boolean;
    blockId: string;
    terrainOrigin: [number, number, number];
    terrainRotation?: number;
}) {
    const preview = useContext(EntityPreviewContext);
    const placementMoving = useGameState((state) =>
        Boolean(
            getBlockPlacementDropAnimationForBlockId(
                state.blockPlacementDropAnimations,
                blockId,
            ),
        ),
    );
    const faceNeighbors = useBlockFaceNeighborhood()?.store;
    const [x, y, z] = terrainOrigin;
    useLayoutEffect(() => {
        if (preview || placementMoving || !faceNeighbors) return;
        const faces = getIndividualSnowFaceCoverage(
            geometry,
            x,
            y,
            z,
            terrainRotation,
        );
        if (faces.size)
            return faceNeighbors.register(chunkInstanceKey([x, y, z]), faces);
    }, [
        faceNeighbors,
        geometry,
        placementMoving,
        preview,
        terrainRotation,
        x,
        y,
        z,
    ]);
    const minCoverage = useContext(GroundSnowMinCoverageContext);
    const native = useThree((state) => isWebGpuRenderer(state.renderer));
    const { enableIntegratedWeatherSurfacesFlag } = useGameFlags();
    const integratedAvailable = useIntegratedWeatherSurfaceAvailable();
    const integratedSource =
        integratedAvailable &&
        enableIntegratedWeatherSurfacesFlag !== false &&
        !Array.isArray(material) &&
        supportsIntegratedWeatherSurfaceMaterial(material)
            ? material
            : undefined;
    const enabled = !preview && !weatherDisabled;
    const localCoverReached = useLocalSnowCoverReached();
    const surface = useGroundSnowSurface({
        snow: snowPresets.snow,
        enabled: enabled && Boolean(integratedSource),
        minCoverage,
        localCoverReached,
        lift: groundSnowLift,
        terrainTint: track !== undefined,
    });
    const snowMaterial = useMemo(() => {
        if (!surface.enabled || !integratedSource) return undefined;
        const createMaterial = native
            ? createNativeTerrainWeather
            : createWeatherSurfaceMaterialWithInactiveShader;
        return createMaterial(integratedSource, {
            rain: inactiveRain,
            snow: surface,
        });
    }, [integratedSource, native, surface]);
    useLayoutEffect(() => {
        if (snowMaterial) {
            return registerCloudShadowAttenuationMaterialCandidate(
                snowMaterial,
            );
        }
    }, [snowMaterial]);
    useEffect(() => () => snowMaterial?.dispose(), [snowMaterial]);

    return (
        <mesh
            castShadow
            receiveShadow
            {...mesh}
            geometry={
                snowMaterial
                    ? getWinterSnowSurfaceGeometry(
                          geometry,
                          hiddenSides,
                          track,
                          trackJoins,
                          snowSkirts,
                      )
                    : hideSnowTileSides(geometry, hiddenSides)
            }
            material={snowMaterial ?? material}
        >
            {enabled && !integratedSource && (
                <group position-y={groundSnowLift}>
                    <SnowOverlay
                        geometry={geometry}
                        minCoverage={minCoverage}
                        hiddenTerrainSides={snowSkirts ? 0 : hiddenSides}
                        {...getSnowTileOverlayPreset(track !== undefined)}
                    />
                </group>
            )}
        </mesh>
    );
}
