import { useStore } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { type BufferGeometry, type Material, Vector3 } from 'three';
import type { BlockFaceCoverage } from '../../entities/blockFaceCoverage';
import {
    type ChunkedMeshInstance,
    createChunkMatrices,
    type MeshInstanceLocalTransform,
    type MeshInstanceScale,
    meshChunkSize,
} from '../../entities/chunkedMeshGeometry';
import {
    type PreparedBlockMesh,
    useBlockFaceNeighborhood,
} from '../../entities/GreedyBlockMesh';
import { blockMaterialUvMode } from '../../entities/greedyBlockGeometry';
import { useSceneRenderRequest } from '../SceneTime';
import { getSceneRootRuntime } from '../sceneRootRuntime';
import { liftsSnowSurface } from '../weatherSurfaceMaterial';
import { recordChunkCompilerMetrics } from './chunkCompilerMetrics';
import { chunkCompilerProfileObserver } from './chunkCompilerProfile';
import { MeshCompiler } from './MeshCompiler';
import {
    meshBufferByteLength,
    type PackedMeshGeometry,
    unpackMeshGeometry,
} from './meshBuffers';
import type { FusedTerrainResult } from './meshCompiler.worker';
import {
    reserveImmediateTerrainEditCommit,
    synchronousTerrainEditTriangleCount,
} from './smallTerrainEdit';
import { getTerrainMeshCommitQueue } from './TerrainMeshCommitQueue';
import {
    type TerrainMeshOptions,
    unpackTerrainCoverage,
    unpackTerrainPlan,
} from './terrainMeshBuffers';

let shared: { compiler: MeshCompiler; users: number } | undefined;

function acquireCompiler() {
    const lease = shared ?? { compiler: new MeshCompiler(), users: 0 };
    shared = lease;
    lease.users++;
    return {
        compiler: lease.compiler,
        release: () => {
            lease.users--;
            if (lease.users !== 0) return;
            // React can remove and remount the last consumer in one commit.
            queueMicrotask(() => {
                if (lease.users !== 0 || shared !== lease) return;
                shared = undefined;
                lease.compiler.dispose();
            });
        },
    };
}

export type CompiledChunkSource = {
    geometry: BufferGeometry;
    instances: ChunkedMeshInstance[];
    localTransform: MeshInstanceLocalTransform;
    scale: MeshInstanceScale;
};

type CompiledTerrainSource = {
    chunkKey: string;
    material: Material;
    solid: boolean;
};

const minimumTerrainWorkerIndices = 1536;

function terrainIndexCount(sources: readonly CompiledChunkSource[]) {
    return sources.reduce(
        (count, { geometry, instances }) =>
            count +
            (geometry.index?.count ??
                geometry.getAttribute('position')?.count ??
                0) *
                instances.length,
        0,
    );
}

export function useCompiledChunk(
    geometry: BufferGeometry,
    instances: ChunkedMeshInstance[],
    localTransform: MeshInstanceLocalTransform,
    scale: MeshInstanceScale,
    terrainSource?: CompiledTerrainSource,
) {
    const sources = useMemo(
        () => [{ geometry, instances, localTransform, scale }],
        [geometry, instances, localTransform, scale],
    );
    return useCompiledChunkSources(sources, terrainSource);
}

/**
 * Compiles every source into one owned geometry. The `sources` array identity
 * is the request key, so callers retain it while the packet is unchanged.
 */
export function useCompiledChunkSources(
    sources: readonly CompiledChunkSource[],
    terrainSource?: CompiledTerrainSource,
) {
    const store = useStore();
    const neighborhood = useBlockFaceNeighborhood();
    const neighborhoodStore = neighborhood?.store;
    const terrainEdit = neighborhood?.terrainEdit;
    const currentEdit = useRef(terrainEdit);
    currentEdit.current = terrainEdit;
    const lastSynchronousEdit = useRef<typeof terrainEdit>(undefined);
    const chunkKey = terrainSource?.chunkKey;
    const solid = terrainSource?.solid;
    const material = terrainSource?.material;
    const uv = material ? blockMaterialUvMode(material) : undefined;
    const strips = material && liftsSnowSurface(material) ? 'lift' : 'drop';
    const terrain = useMemo(
        () =>
            chunkKey !== undefined && solid !== undefined
                ? {
                      chunkKey,
                      solid,
                      options: { uv, strips } satisfies TerrainMeshOptions,
                  }
                : undefined,
        [chunkKey, solid, uv, strips],
    );
    const { geometryUpdates } = getSceneRootRuntime(store);
    const requestRender = useSceneRenderRequest();
    const requestRenderRef = useRef(requestRender);
    requestRenderRef.current = requestRender;
    const [result, setResult] = useState<{
        sources: readonly CompiledChunkSource[];
        geometry: BufferGeometry;
        prepared?: PreparedBlockMesh;
        terrain: typeof terrain;
        durationMs: number;
        finishGeometryUpdate: (committed?: boolean) => boolean;
    }>();
    useLayoutEffect(() => {
        const lease = acquireCompiler();
        const finishGeometryUpdate = geometryUpdates.begin(
            terrain ? 'geometry' : 'prop',
        );
        const abandonGeometryUpdate = () => {
            if (finishGeometryUpdate())
                requestRenderRef.current('compiled-geometry-fallback', 1);
        };
        const edit = currentEdit.current;
        const editTriangles =
            terrain !== undefined &&
            edit !== undefined &&
            edit !== lastSynchronousEdit.current
                ? synchronousTerrainEditTriangleCount(sources)
                : undefined;
        const smallEdit = editTriangles !== undefined;
        if (smallEdit) lastSynchronousEdit.current = edit;
        let owned: BufferGeometry | undefined;
        let original: BufferGeometry | undefined;
        let neighbors: readonly BlockFaceCoverage[] = [];
        let bytes = 0;
        let cancelled = false;
        let cancel: (() => void) | undefined;
        let cancelCommit: (() => void) | undefined;
        try {
            setResult(undefined);
            const deliver = (
                packet: PackedMeshGeometry | null,
                durationMs: number,
                surface?: FusedTerrainResult,
            ) => {
                if (!packet || cancelled) {
                    abandonGeometryUpdate();
                    return;
                }
                const observer = chunkCompilerProfileObserver();
                const deliveredAt = observer ? performance.now() : 0;
                const commit = (immediateEditTriangles?: number) => {
                    try {
                        const unpackStartedAt = observer
                            ? performance.now()
                            : 0;
                        owned = unpackMeshGeometry(packet);
                        let prepared: PreparedBlockMesh | undefined;
                        if (surface) {
                            original = surface.raw
                                ? unpackMeshGeometry(surface.raw)
                                : undefined;
                            prepared = {
                                plan: unpackTerrainPlan(
                                    surface.plan,
                                    original ?? owned,
                                ),
                                geometry: owned,
                                coverage:
                                    surface.coverage &&
                                    unpackTerrainCoverage(surface.coverage),
                                neighbors,
                                hidden: new Set(surface.hidden),
                            };
                        }
                        observer?.({
                            stage:
                                immediateEditTriangles !== undefined
                                    ? 'terrain-sync-edit-commit'
                                    : surface
                                      ? 'terrain-commit'
                                      : 'unpack',
                            durationMs: performance.now() - unpackStartedAt,
                            triangles: immediateEditTriangles,
                        });
                        if (surface)
                            observer?.({
                                stage: 'terrain-ready-to-commit',
                                durationMs: unpackStartedAt - deliveredAt,
                            });
                        bytes =
                            meshBufferByteLength(packet) +
                            (surface?.raw
                                ? meshBufferByteLength(surface.raw)
                                : 0);
                        recordChunkCompilerMetrics((metrics) => {
                            metrics.liveGeometries++;
                            metrics.liveGeometryBytes += bytes;
                            metrics.peakGeometryBytes = Math.max(
                                metrics.peakGeometryBytes,
                                metrics.liveGeometryBytes,
                            );
                        });
                        setResult({
                            sources,
                            geometry: owned,
                            prepared,
                            terrain,
                            durationMs,
                            finishGeometryUpdate,
                        });
                    } catch (error) {
                        abandonGeometryUpdate();
                        throw error;
                    }
                };
                if (!terrain) {
                    commit();
                    return;
                }
                if (
                    edit !== undefined &&
                    editTriangles !== undefined &&
                    reserveImmediateTerrainEditCommit(
                        store,
                        edit,
                        editTriangles,
                    )
                ) {
                    commit(editTriangles);
                    return;
                }
                const [x, z] = terrain.chunkKey.split(':').map(Number);
                const center = new Vector3(
                    (x + 0.5) * meshChunkSize,
                    0,
                    (z + 0.5) * meshChunkSize,
                ).project(store.getState().camera);
                const distance = center.x * center.x + center.y * center.y;
                cancelCommit = getTerrainMeshCommitQueue(store).enqueue(
                    Number.isFinite(distance) ? distance : 0,
                    commit,
                );
            };
            if (
                terrain &&
                !smallEdit &&
                terrainIndexCount(sources) >= minimumTerrainWorkerIndices
            ) {
                cancel = lease.compiler.requestTerrain(
                    sources,
                    terrain.options,
                    terrain.solid,
                    () => {
                        neighbors =
                            neighborhoodStore?.get(terrain.chunkKey) ?? [];
                        return neighbors;
                    },
                    deliver,
                );
            } else {
                const preparationStartedAt = performance.now();
                const preparedSources = sources.map(
                    ({ geometry, instances, localTransform, scale }) => ({
                        geometry,
                        matrices: createChunkMatrices(
                            instances,
                            localTransform,
                            scale,
                        ),
                    }),
                );
                const preparationMs = performance.now() - preparationStartedAt;
                chunkCompilerProfileObserver()?.({
                    stage: 'prepare',
                    durationMs: preparationMs,
                    instances: sources.reduce(
                        (count, source) => count + source.instances.length,
                        0,
                    ),
                    sources: sources.length,
                });
                recordChunkCompilerMetrics((metrics) => {
                    metrics.matrixPreparationMs += preparationMs;
                    metrics.matrixPreparationMaxMs = Math.max(
                        metrics.matrixPreparationMaxMs,
                        preparationMs,
                    );
                    metrics.matrixPreparationInstances += sources.reduce(
                        (count, source) => count + source.instances.length,
                        0,
                    );
                    metrics.matrixPreparationBatches++;
                });
                cancel = lease.compiler.request(
                    preparedSources,
                    deliver,
                    smallEdit,
                );
            }
        } catch (error) {
            abandonGeometryUpdate();
            lease.release();
            throw error;
        }
        return () => {
            cancelled = true;
            cancel?.();
            cancelCommit?.();
            abandonGeometryUpdate();
            original?.dispose();
            if (owned) {
                owned.dispose();
                recordChunkCompilerMetrics((metrics) => {
                    metrics.liveGeometries--;
                    metrics.liveGeometryBytes -= bytes;
                    metrics.disposedGeometries++;
                });
            }
            lease.release();
        };
    }, [geometryUpdates, neighborhoodStore, sources, store, terrain]);
    const current =
        result?.sources === sources && result.terrain === terrain
            ? result
            : undefined;
    useLayoutEffect(() => {
        if (current?.finishGeometryUpdate(true))
            requestRenderRef.current('compiled-geometry-ready', 1);
    }, [current]);
    return useMemo(
        () =>
            current
                ? {
                      sources: current.sources,
                      geometry: current.geometry,
                      prepared: current.prepared,
                      durationMs: current.durationMs,
                  }
                : undefined,
        [current],
    );
}
