'use client';

import type { BlockData } from '@gredice/client';
import { useLayoutEffect, useMemo, useRef } from 'react';
import {
    Box3,
    Color,
    Group,
    InstancedMesh,
    Mesh,
    MeshLambertMaterial,
    Object3D,
    SphereGeometry,
    Vector3,
} from 'three';
import { useShallow } from 'zustand/react/shallow';
import { updateGameProfileMetadata } from '../../scene/gameProfileMetadata';
import { useSceneRenderRequest } from '../../scene/SceneTime';
import { useSceneFrameJob } from '../../scene/useSceneFrameJob';
import { useLocalSnowCoverReach } from '../../snow/useLocalSnowCover';
import type { CameraFrame } from '../../spatial/cameraFrame';
import { useCameraFrame } from '../../spatial/useCameraFrame';
import type { Stack } from '../../types/Stack';
import { useGameState } from '../../useGameState';
import {
    batchTerrainChunks,
    createVisibleInstances,
    terrainTileBounds,
} from './terrainBatch';
import { detailShapes } from './terrainDetailShapes';
import {
    type DetailTile,
    sameDetailTiles,
    terrainDetailChunks,
} from './terrainDetailTiles';
import type { TerrainSettings } from './terrainFeatures';
import { createMarkGeometry, createMarkMaterial } from './terrainMarks';

function resources() {
    let marks: ReturnType<typeof createMarkMaterial> | undefined;
    return {
        shape: new SphereGeometry(1, 7, 4),
        solid: new MeshLambertMaterial({ name: 'Terrain details' }),
        marks() {
            if (marks === undefined) marks = createMarkMaterial();
            return marks;
        },
        disposeMarks() {
            marks?.alphaMap?.dispose();
            marks?.dispose();
        },
    };
}

function buildPatch(
    tiles: DetailTile[],
    gardenId: number,
    density: number,
    shared: ReturnType<typeof resources>,
    batchTiles: boolean,
) {
    const group = new Group();
    group.matrixAutoUpdate = false;
    const perTile = tiles.map((tile) => detailShapes(tile, gardenId, density));
    const parts = perTile.flat();
    const capacity = parts.length;
    let solids: InstancedMesh | undefined;
    let compact: ReturnType<typeof createVisibleInstances> | undefined;
    const trianglesPerPart = (shared.shape.index?.count ?? 0) / 3;
    if (parts.length) {
        solids = new InstancedMesh(shared.shape, shared.solid, parts.length);
        const transform = new Object3D();
        const color = new Color();
        for (const [i, p] of parts.entries()) {
            transform.position.set(p.x, p.y, p.z);
            transform.rotation.set(p.tilt, p.turn, 0, 'YXZ');
            transform.scale.set(p.width, p.height, p.depth);
            transform.updateMatrix();
            solids.setMatrixAt(i, transform.matrix);
            solids.setColorAt(i, color.set(p.color));
        }
        if (batchTiles && solids.instanceColor) {
            const owners = new Uint16Array(parts.length);
            let start = 0;
            for (const [index, shapes] of perTile.entries()) {
                owners.fill(index, start, start + shapes.length);
                start += shapes.length;
            }
            compact = createVisibleInstances(
                tiles.map((tile) => terrainTileBounds(tile, 0.85, 0.7)),
                owners,
                [solids.instanceMatrix, solids.instanceColor],
            );
        }
        solids.matrixAutoUpdate = false;
        solids.frustumCulled = false;
        solids.receiveShadow = true;
        solids.raycast = () => {};
        group.add(solids);
    }
    const marks = createMarkGeometry(tiles);
    const markMaterial = marks && shared.marks();
    if (marks && markMaterial) {
        const mesh = new Mesh(marks, markMaterial);
        mesh.matrixAutoUpdate = false;
        mesh.frustumCulled = false;
        mesh.receiveShadow = true;
        mesh.raycast = () => {};
        group.add(mesh);
    }
    return {
        group,
        update(
            frame: CameraFrame,
            stats: { calls: number; triangles: number },
        ) {
            if (solids) {
                solids.count = compact?.(frame, capacity) ?? capacity;
                solids.visible = solids.count > 0;
                if (solids.visible) {
                    stats.calls++;
                    stats.triangles += solids.count * trianglesPerPart;
                }
            }
            if (marks && markMaterial) {
                stats.calls++;
                stats.triangles += (marks.index?.count ?? 0) / 3;
            }
        },
        dispose() {
            group.removeFromParent();
            solids?.dispose();
            marks?.dispose();
        },
    };
}

function patchEntry(tiles: DetailTile[]): {
    tiles: DetailTile[];
    bounds: Box3;
    counts: Record<DetailTile['feature'], number>;
    patch?: ReturnType<typeof buildPatch>;
} {
    const bounds = new Box3();
    const counts = { swamp: 0, sand: 0, soil: 0, stone: 0 };
    for (const tile of tiles) {
        counts[tile.feature]++;
        bounds.union(terrainTileBounds(tile, 0.85, 0.7));
    }
    return { tiles, bounds, counts };
}

export function TerrainDetails({
    batchTiles,
    stacks,
    blockData,
    gardenId,
    density,
    detailScale,
    snowThreshold,
    settings,
}: {
    batchTiles: boolean;
    stacks: Stack[];
    blockData: BlockData[];
    gardenId: number;
    density: number;
    detailScale: number;
    snowThreshold: number;
    settings: TerrainSettings;
}) {
    const group = useRef<Group>(null);
    const readCamera = useCameraFrame();
    const request = useSceneRenderRequest();
    const localSnow = useLocalSnowCoverReach();
    const snowCovered = useGameState(
        (s) => s.snowCoverage >= Math.max(snowThreshold, 0.12),
    );
    const lifted = useGameState(
        useShallow((s) => s.activeDragPreview?.targets.map((t) => t.blockId)),
    );
    const chunks = useMemo(() => {
        const patches = terrainDetailChunks(
            stacks,
            blockData,
            settings,
            localSnow,
            new Set(lifted),
        );
        return batchTiles ? batchTerrainChunks(patches) : patches;
    }, [stacks, blockData, settings, localSnow, lifted, batchTiles]);
    const shared = useMemo(resources, []);
    const cache = useMemo(
        () => ({
            entries: new Map<string, ReturnType<typeof patchEntry>>(),
            gardenId,
            density,
            cameraVersion: -1,
            scale: -1,
            covered: false,
            center: new Vector3(),
        }),
        [gardenId, density],
    );

    useLayoutEffect(
        () => () => {
            shared.shape.dispose();
            shared.solid.dispose();
            shared.disposeMarks();
        },
        [shared],
    );
    useLayoutEffect(
        () => () => {
            for (const entry of cache.entries.values()) entry.patch?.dispose();
            cache.entries.clear();
            updateGameProfileMetadata({ terrainDetails: undefined });
        },
        [cache],
    );
    useLayoutEffect(() => {
        for (const [key, entry] of cache.entries) {
            const next = chunks.get(key);
            if (next && sameDetailTiles(entry.tiles, next)) continue;
            entry.patch?.dispose();
            cache.entries.delete(key);
        }
        for (const [key, tiles] of chunks) {
            if (!cache.entries.has(key))
                cache.entries.set(key, patchEntry(tiles));
        }
        cache.cameraVersion = -1;
        request('terrain-change');
    }, [chunks, cache, request]);

    // The camera is shared with Meadow. Build only visible chunks, spread
    // initial uploads over frames, and do no placement work while idle.
    useSceneFrameJob(
        () => {
            if (!group.current) return;
            const frame = readCamera();
            if (
                cache.cameraVersion === frame.version &&
                cache.covered === snowCovered &&
                cache.scale === detailScale
            )
                return;
            cache.cameraVersion = frame.version;
            cache.covered = snowCovered;
            cache.scale = detailScale;
            const stats = {
                calls: 0,
                triangles: 0,
                swamp: 0,
                sand: 0,
                soil: 0,
                stone: 0,
            };
            const start = performance.now();
            let built = false;
            for (const entry of cache.entries.values()) {
                const { bounds, counts } = entry;
                const pixels =
                    frame.zoom ||
                    (frame.viewport.height * frame.projection.elements[5]) /
                        (2 *
                            Math.max(
                                1,
                                -bounds
                                    .getCenter(cache.center)
                                    .applyMatrix4(frame.view).z,
                            ));
                const visible =
                    !snowCovered &&
                    pixels * detailScale >= 25 &&
                    frame.intersectsBox(bounds);
                if (!visible) {
                    if (entry.patch) entry.patch.group.visible = false;
                    continue;
                }
                if (!entry.patch) {
                    if (built && performance.now() - start > 1.5) {
                        cache.cameraVersion = -1;
                        continue;
                    }
                    entry.patch = buildPatch(
                        entry.tiles,
                        cache.gardenId,
                        cache.density,
                        shared,
                        batchTiles,
                    );
                    group.current.add(entry.patch.group);
                    built = true;
                }
                entry.patch.group.visible = true;
                entry.patch.update(frame, stats);
                stats.swamp += counts.swamp;
                stats.sand += counts.sand;
                stats.soil += counts.soil;
                stats.stone += counts.stone;
            }
            if (cache.cameraVersion === -1) request('terrain-build');
            updateGameProfileMetadata({ terrainDetails: stats });
        },
        { priority: 90 },
    );
    return <group name="GardenTerrainDetails" ref={group} dispose={null} />;
}
