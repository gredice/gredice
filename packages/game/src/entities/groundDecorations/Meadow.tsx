'use client';

import type { BlockData } from '@gredice/client';
import { useThree } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { Box3, type Group, Mesh, Vector3 } from 'three';
import {
    type ActiveDragPreviewTransform,
    getActiveDragPreviewTargetPositionOffset,
} from '../../dragPreviewIdentity';
import { updateGameProfileMetadata } from '../../scene/gameProfileMetadata';
import {
    sceneFrameRates,
    useSceneFixedTimeSeconds,
    useSceneRenderRequest,
    useSceneTimeInvalidation,
    useSceneTimeUniform,
} from '../../scene/SceneTime';
import { isWebGpuRenderer } from '../../scene/sceneRenderer';
import { useSceneFrameJob } from '../../scene/useSceneFrameJob';
import {
    useOptionalWeatherSurfaceUniformRegistry,
    useSnowSurfaceAmountUniform,
} from '../../scene/WeatherSurfaceUniformProvider';
import { useWeatherReducedMotion } from '../../scene/weather/useWeatherReducedMotion';
import {
    getPlantWind,
    subscribePlantWindMotion,
} from '../../scene/weather/wind/plantWind';
import {
    resolveWindSway,
    windClassThresholds,
} from '../../scene/weather/windClass';
import { useCameraFrame } from '../../spatial/useCameraFrame';
import type { GardenStack } from '../../types/Stack';
import { useGameState } from '../../useGameState';
import { useTerrainVerges } from '../terrainRim/TerrainVergeInstances';
import {
    createMeadowGeometry,
    type MeadowLevel,
    meadowGrowth,
    meadowLevel,
} from './meadowGeometry';
import { createMeadowMaterial } from './meadowMaterial';
import { type MeadowTile, meadowChunks, sameMeadowTiles } from './meadowTiles';
import { batchTerrainChunks } from './terrainBatch';

function windy() {
    return getPlantWind().windClass > windClassThresholds.rainSlant;
}

type Patch = ReturnType<typeof createMeadowGeometry> & {
    mesh: Mesh;
    level: MeadowLevel;
    tiles: MeadowTile[];
};

function createPatch(
    tiles: MeadowTile[],
    gardenId: number,
    material: ReturnType<typeof createMeadowMaterial>['material'],
    batchTiles: boolean,
): Patch {
    const geometry = createMeadowGeometry(
        tiles,
        gardenId,
        batchTiles && !tiles[0].lifted,
    );
    const mesh = new Mesh(geometry.geometry, material);
    mesh.matrixAutoUpdate = tiles[0].lifted;
    mesh.name = 'GardenMeadow';
    mesh.receiveShadow = true;
    mesh.raycast = () => {};
    // The shared camera frame tests the expanded world bounds once per patch.
    mesh.frustumCulled = false;
    return { ...geometry, mesh, tiles, level: 0 };
}

export function Meadow({
    batchTiles,
    stacks,
    blockData,
    gardenId,
    density,
    detailScale,
    snowThreshold,
    drag,
}: {
    batchTiles: boolean;
    stacks: GardenStack[];
    blockData: BlockData[] | null | undefined;
    gardenId: number | undefined;
    density: number;
    detailScale: number;
    snowThreshold: number;
    drag: ActiveDragPreviewTransform | null | undefined;
}) {
    const group = useRef<Group>(null);
    const native = useThree((state) => isWebGpuRenderer(state.renderer));
    const { material, weather, tint } = useMemo(
        () => createMeadowMaterial(native),
        [native],
    );
    const readCamera = useCameraFrame();
    const time = useSceneTimeUniform();
    const fixed = useSceneFixedTimeSeconds();
    const requestRender = useSceneRenderRequest();
    const osReduced = useWeatherReducedMotion();
    const moving = useSyncExternalStore(
        subscribePlantWindMotion,
        windy,
        () => false,
    );
    const registry = useOptionalWeatherSurfaceUniformRegistry();
    const snow = useSnowSurfaceAmountUniform({
        coverageMultiplier: 1,
        overrideSnow: undefined,
    });
    const season = useGameState((state) => state.seasonState.season);
    const targets = drag?.targets;
    const verges = useTerrainVerges();
    const chunks = useMemo(() => {
        const patches = meadowChunks(stacks, blockData, targets, verges);
        return batchTiles ? batchTerrainChunks(patches) : patches;
    }, [blockData, stacks, targets, batchTiles, verges]);
    const field = useMemo(
        () => ({
            gardenId: gardenId ?? 0,
            patches: new Map<string, Patch>(),
            pending: new Map<string, MeadowTile[]>(),
            box: new Box3(),
            center: new Vector3(),
            clumps: -1,
            triangles: -1,
            visible: -1,
        }),
        [gardenId],
    );
    const snowCovered = useGameState(
        (state) =>
            state.snowCoverage >= snowThreshold &&
            meadowGrowth(state.snowCoverage) === 0,
    );
    useSceneTimeInvalidation(
        'meadow-wind',
        moving && fixed === undefined && !snowCovered && chunks.size > 0,
        sceneFrameRates.ambient,
    );

    useLayoutEffect(
        () => () => {
            for (const patch of field.patches.values()) {
                patch.mesh.removeFromParent();
                patch.geometry.dispose();
            }
            field.patches.clear();
            field.pending.clear();
            // A suspended scene can resume with this same field and the
            // same counts. Publish them again after clearing the HUD.
            field.visible = -1;
            updateGameProfileMetadata({
                meadowEnabled: false,
                meadowVisibleChunks: 0,
                meadowVisibleClumps: 0,
                meadowTriangles: 0,
            });
        },
        [field],
    );
    useLayoutEffect(() => () => material.dispose(), [material]);
    useLayoutEffect(() => {
        field.pending.clear();
        for (const [key, patch] of field.patches) {
            const tiles = chunks.get(key);
            if (tiles && sameMeadowTiles(patch.tiles, tiles)) {
                patch.tiles = tiles;
                patch.mesh.material = material;
                continue;
            }
            patch.mesh.removeFromParent();
            patch.geometry.dispose();
            field.patches.delete(key);
        }
        for (const [key, tiles] of chunks) {
            if (!field.patches.has(key)) field.pending.set(key, tiles);
        }
        requestRender('meadow-change');
    }, [chunks, field, material, requestRender]);

    useSceneFrameJob(
        () => {
            if (!group.current) return;
            const frame = readCamera();
            const wind = getPlantWind();
            const strength = windy()
                ? resolveWindSway(
                      wind.windClass,
                      wind.reducedMotion ?? osReduced,
                  )
                : 0;
            const angle = (wind.directionDegrees * Math.PI) / 180;
            const growth =
                snow.value >= snowThreshold ? meadowGrowth(snow.value) : 1;
            weather.set(
                Math.sin(angle) * strength,
                -Math.cos(angle) * strength,
                growth,
                time.value,
            );
            const rain = registry?.rainIntensityUniform.value ?? 0;
            tint.set(
                season === 'autumn' ? 1.13 : 1,
                season === 'spring' ? 1.05 : 1,
                season === 'winter' ? 1.16 : 1,
            ).multiplyScalar(1 - 0.12 * rain);

            // A large new garden must not monopolize a frame. A drag reuses its
            // small detached patch as the pointer moves, with no instance uploads.
            if (growth > 0 && field.pending.size) {
                const start = performance.now();
                for (const [key, tiles] of field.pending) {
                    const patch = createPatch(
                        tiles,
                        field.gardenId,
                        material,
                        batchTiles,
                    );
                    field.patches.set(key, patch);
                    field.pending.delete(key);
                    group.current.add(patch.mesh);
                    if (performance.now() - start > 1.5) break;
                }
                if (field.pending.size) requestRender('meadow-build');
            }
            let visible = 0,
                clumps = 0,
                triangles = 0;
            for (const patch of field.patches.values()) {
                const { mesh, geometry, bounds, tiles } = patch;
                const tile = tiles[0];
                if (tile.lifted) {
                    const offset = getActiveDragPreviewTargetPositionOffset(
                        {
                            blockId: tile.top.block.id,
                            blockIndex: tile.top.blockIndex,
                            stackPosition: tile,
                        },
                        drag,
                    );
                    mesh.position.set(
                        offset?.x ?? 0,
                        offset?.y ?? 0,
                        offset?.z ?? 0,
                    );
                }
                const box = field.box.copy(bounds).translate(mesh.position);
                mesh.visible = false;
                if (growth <= 0 || !frame.intersectsBox(box)) continue;
                const pixels =
                    frame.zoom ||
                    (frame.viewport.height * frame.projection.elements[5]) /
                        (2 *
                            Math.max(
                                1,
                                -box
                                    .getCenter(field.center)
                                    .applyMatrix4(frame.view).z,
                            ));
                const level = meadowLevel(
                    pixels * detailScale,
                    density,
                    patch.level,
                );
                patch.level = level;
                if (
                    !level ||
                    !patch.localSnow(registry?.localSnowCover, mesh.position)
                )
                    continue;
                const count = patch.visibleCount(frame, level);
                if (count === 0) continue;
                geometry.instanceCount = count;
                geometry.setDrawRange(
                    level === 64 ? 9 : 0,
                    level === 64 ? 27 : 9,
                );
                mesh.visible = true;
                visible++;
                clumps += count;
                triangles += count * (level === 64 ? 9 : 3);
            }
            if (
                field.clumps !== clumps ||
                field.triangles !== triangles ||
                field.visible !== visible
            ) {
                field.clumps = clumps;
                field.triangles = triangles;
                field.visible = visible;
                updateGameProfileMetadata({
                    meadowEnabled: true,
                    meadowVisibleChunks: visible,
                    meadowVisibleClumps: clumps,
                    meadowTriangles: triangles,
                });
            }
        },
        { priority: 90 },
    );

    return <group name="GardenMeadowChunks" ref={group} dispose={null} />;
}
