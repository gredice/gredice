import { useStore, useThree } from '@react-three/fiber';
import {
    createContext,
    memo,
    type ReactNode,
    useContext,
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
    useSyncExternalStore,
} from 'react';
import { type BufferGeometry, InstancedMesh, type Material } from 'three';
import { writeMeshInstanceMatrices } from '../../entities/chunkedMeshGeometry';
import {
    BlockFaceNeighborsProvider,
    GreedyBlockMesh,
} from '../../entities/GreedyBlockMesh';
import {
    placementAnimationProfileNow,
    recordPlacementAnimationChunkRebuild,
    shouldRecordPlacementAnimationChunkRebuild,
} from '../../entities/placementAnimationProfileMetrics';
import type { Stack } from '../../types/Stack';
import { useGardenPacketFallbackResources } from '../gardenPacketFallbackResources';
import { useSceneRenderRequest } from '../SceneTime';
import {
    StaticOpaqueSceneCacheBoundary,
    type StaticOpaqueSceneCacheGroup,
    useStaticOpaqueSceneCacheContent,
} from '../StaticOpaqueSceneCache';
import { isWebGpuRenderer } from '../sceneRenderer';
import { getSceneRootRuntime } from '../sceneRootRuntime';
import { StaticPacketPreviewContext } from '../webgpu/staticPacketPreviewContext';
import { groupStaticRenderPacketsForCache } from './staticRenderPacketCacheGroups';
import {
    recordStaticRenderPacketCompile,
    recordStaticRenderPacketFallbackComponent,
    recordStaticRenderPacketFallbackMesh,
    type StaticRenderPacket,
    type StaticRenderPacketContribution,
    type StaticRenderPacketFallbackReason,
    StaticRenderPacketRegistry,
} from './staticRenderPackets';
import {
    createNativeStaticRenderPacketMeshes,
    createStaticRenderPacketVisibilityMeshes,
    guardStaticRenderPacketDrawRanges,
    StaticRenderPacketDrawRanges,
    supportsNativeStaticRenderPacket,
} from './staticRenderPacketVisibility';
import { useCompiledChunkSources } from './useCompiledChunk';

const StaticRenderPacketContext =
    createContext<StaticRenderPacketRegistry | null>(null);
export function useStaticRenderPacketRegistry() {
    return useContext(StaticRenderPacketContext);
}

/**
 * Batches the stable merged chunks of every participating descendant into
 * shared chunk render packets. Participants must render in this provider's
 * coordinate space, which holds for garden-space entity instances.
 */
export function StaticRenderPacketBatchProvider({
    children,
    terrainEdit,
}: {
    children: ReactNode;
    terrainEdit?: readonly Stack[];
}) {
    const [registry] = useState(() => new StaticRenderPacketRegistry());
    return (
        <StaticRenderPacketContext.Provider value={registry}>
            <BlockFaceNeighborsProvider terrainEdit={terrainEdit}>
                {children}
                <StaticRenderPackets registry={registry} />
            </BlockFaceNeighborsProvider>
        </StaticRenderPacketContext.Provider>
    );
}

let nextOwnerId = 0;

/** Stable id that prefixes one owner's contribution ids. */
export function useStaticRenderPacketOwnerId() {
    const [ownerId] = useState(() => {
        nextOwnerId += 1;
        return `owner-${nextOwnerId.toString(36).padStart(6, '0')}`;
    });
    return ownerId;
}

/**
 * Registers one owner's contributions while `contributions` is defined and
 * reports why an eligible merged-chunk component stayed on its own path.
 */
export function useStaticRenderPacketContributions(
    ownerId: string,
    contributions: readonly StaticRenderPacketContribution[] | undefined,
    fallbackReason: StaticRenderPacketFallbackReason | undefined,
) {
    const registry = useStaticRenderPacketRegistry();

    useLayoutEffect(() => {
        if (!registry) return;
        if (contributions) registry.set(ownerId, contributions);
        else registry.delete(ownerId);
    }, [contributions, ownerId, registry]);
    useLayoutEffect(() => {
        if (!registry) return;
        return () => registry.delete(ownerId);
    }, [ownerId, registry]);
    useEffect(() => {
        if (!registry || !fallbackReason) return;
        recordStaticRenderPacketFallbackComponent(fallbackReason, 1);
        return () =>
            recordStaticRenderPacketFallbackComponent(fallbackReason, -1);
    }, [fallbackReason, registry]);
}

function useRetainedGroups(packets: readonly StaticRenderPacket[]) {
    const previous = useRef(new Map<string, StaticRenderPacket[]>());
    return useMemo(() => {
        const next = groupStaticRenderPacketsForCache(
            packets,
            previous.current,
        );
        previous.current = next;
        return next;
    }, [packets]);
}

function StaticRenderPackets({
    registry,
}: {
    registry: StaticRenderPacketRegistry;
}) {
    const packets = useSyncExternalStore(
        registry.subscribe,
        registry.getSnapshot,
        registry.getSnapshot,
    );
    const groups = useRetainedGroups(packets);
    const staticPacketPreview = useContext(StaticPacketPreviewContext);
    useLayoutEffect(() => {
        if (!staticPacketPreview || packets.length === 0) return;
        staticPacketPreview.markTopologyChanged();
        return staticPacketPreview.markTopologyChanged;
    }, [packets, staticPacketPreview]);
    const gl = useThree((state) => state.gl);
    const [drawRanges] = useState(() => new StaticRenderPacketDrawRanges());
    useLayoutEffect(
        () => guardStaticRenderPacketDrawRanges(gl, drawRanges),
        [drawRanges, gl],
    );

    return [...groups].map(([key, groupPackets]) => (
        <StaticRenderPacketGroup
            key={key}
            group={groupPackets[0]?.cacheGroup}
            packets={groupPackets}
            drawRanges={drawRanges}
        />
    ));
}

const StaticRenderPacketGroup = memo(function StaticRenderPacketGroup({
    group,
    packets,
    drawRanges,
}: {
    group: StaticOpaqueSceneCacheGroup | undefined;
    packets: StaticRenderPacket[];
    drawRanges: StaticRenderPacketDrawRanges;
}) {
    const counts = useMemo(
        () =>
            packets.reduce(
                (total, packet) => ({
                    instanceCount: total.instanceCount + packet.instanceCount,
                    triangleCount: total.triangleCount + packet.triangleCount,
                }),
                { instanceCount: 0, triangleCount: 0 },
            ),
        [packets],
    );

    return (
        <StaticOpaqueSceneCacheBoundary
            contentKey={packets}
            measureMeshCounts={Boolean(
                packets[0]?.contributions[0]?.blockSurface,
            )}
            group={group}
            instanceCount={counts.instanceCount}
            submissionCount={packets.length}
            triangleCount={counts.triangleCount}
        >
            {packets.map((packet) => (
                <StaticRenderPacketMesh
                    key={packet.key}
                    packet={packet}
                    drawRanges={drawRanges}
                />
            ))}
        </StaticOpaqueSceneCacheBoundary>
    );
});

const StaticRenderPacketMesh = memo(function StaticRenderPacketMesh({
    packet,
    drawRanges,
}: {
    packet: StaticRenderPacket;
    drawRanges: StaticRenderPacketDrawRanges;
}) {
    const singleton = packet.contributions[0];
    if (supportsNativeStaticRenderPacket(packet))
        return (
            <StaticRenderPacketNativeMesh
                packet={packet}
                drawRanges={drawRanges}
            />
        );
    if (
        packet.contributions.length === 1 &&
        singleton?.sourceBoundsCulling &&
        singleton.originalVisibilityMode === 'instanced'
    )
        return (
            <StaticRenderPacketInstancedMesh
                contribution={singleton}
                recordPlacementChanges
                geometry={singleton.geometry}
                material={singleton.material}
                debugName={`StaticRenderPacket:${packet.chunkKey}:${packet.material.name || packet.material.type}:sources:1:count:${packet.instanceCount}:singleton`}
            />
        );
    // A separate child owns compilation so a singleton never queues a job or
    // allocates a merged buffer. Rejoining a group mounts a fresh compile lease.
    return (
        <StaticRenderPacketCompiledMesh
            packet={packet}
            drawRanges={drawRanges}
        />
    );
});

const StaticRenderPacketNativeMesh = memo(
    function StaticRenderPacketNativeMesh({
        packet,
        drawRanges,
    }: {
        packet: StaticRenderPacket;
        drawRanges: StaticRenderPacketDrawRanges;
    }) {
        const geometryUpdates = getSceneRootRuntime(useStore()).geometryUpdates;
        const webgpu = useThree((state) => isWebGpuRenderer(state.renderer));
        const requestRender = useSceneRenderRequest();
        const meshes = useMemo(
            () =>
                createNativeStaticRenderPacketMeshes(
                    packet,
                    `StaticRenderPacket:${packet.chunkKey}:${packet.material.name || packet.material.type}:sources:${packet.contributions.length}:count:${packet.instanceCount}`,
                    drawRanges,
                    webgpu,
                ),
            [drawRanges, packet, webgpu],
        );
        useStaticOpaqueSceneCacheContent(
            meshes,
            packet.cacheGroup !== undefined,
        );
        useLayoutEffect(() => {
            geometryUpdates.begin(
                packet.contributions[0]?.blockSurface ? 'geometry' : 'prop',
            )(true);
            requestRender('native-static-packet-ready', 1);
            return () => {
                for (const mesh of meshes) mesh.dispose();
            };
        }, [geometryUpdates, meshes, packet, requestRender]);
        return meshes.map((mesh) => (
            <primitive key={mesh.uuid} object={mesh} />
        ));
    },
);

const StaticRenderPacketCompiledMesh = memo(
    function StaticRenderPacketCompiledMesh({
        packet,
        drawRanges,
    }: {
        packet: StaticRenderPacket;
        drawRanges: StaticRenderPacketDrawRanges;
    }) {
        const blockSurface = packet.contributions[0]?.blockSurface;
        const build = useCompiledChunkSources(
            packet.sources,
            blockSurface
                ? {
                      chunkKey: packet.chunkKey,
                      solid: blockSurface === 'solid',
                      material: packet.material,
                  }
                : undefined,
        );
        useStaticOpaqueSceneCacheContent(
            build?.geometry,
            packet.cacheGroup !== undefined,
        );
        const previousBuild = useRef<StaticRenderPacket | undefined>(undefined);
        const recordedBuild = useRef<typeof build>(undefined);
        useEffect(() => {
            if (!build) return;
            const previous = previousBuild.current;
            previousBuild.current = packet;
            if (recordedBuild.current === build) return;
            recordedBuild.current = build;
            recordStaticRenderPacketCompile(build.durationMs);
            if (
                previous &&
                (packet.placementContributions ?? packet.contributions).some(
                    (contribution) => {
                        const old = (
                            previous.placementContributions ??
                            previous.contributions
                        ).find(({ id }) => id === contribution.id);
                        return shouldRecordPlacementAnimationChunkRebuild({
                            currentInstances: contribution.instances,
                            currentPlacementSignature:
                                contribution.placementSignature ?? '',
                            previousInstances: old?.instances,
                            previousPlacementSignature:
                                old?.placementSignature ?? '',
                        });
                    },
                )
            )
                recordPlacementAnimationChunkRebuild({
                    durationMs: build.durationMs,
                    transformedInstanceCount: packet.instanceCount,
                });
        }, [build, packet]);
        const debugName = `StaticRenderPacket:${packet.chunkKey}:${packet.material.name || packet.material.type}:sources:${packet.contributions.length}:count:${packet.instanceCount}`;
        const sourceBoundsCulling = packet.contributions.every(
            ({ sourceBoundsCulling }) => sourceBoundsCulling,
        );
        const meshes = useMemo(
            () =>
                sourceBoundsCulling && build?.geometry.getAttribute('position')
                    ? createStaticRenderPacketVisibilityMeshes(
                          packet,
                          build.geometry,
                          drawRanges,
                          debugName,
                      )
                    : [],
            [build, debugName, drawRanges, packet, sourceBoundsCulling],
        );
        useLayoutEffect(
            () => () => {
                // Primitives retain borrowed geometry/material ownership, but
                // each identity instance owns a GPU matrix buffer.
                for (const mesh of meshes)
                    if (mesh instanceof InstancedMesh) mesh.dispose();
            },
            [meshes],
        );
        if (!build)
            return packet.contributions.map((contribution) => (
                <StaticRenderPacketInstancedFallback
                    key={contribution.id}
                    contribution={contribution}
                    debugName={`${debugName}:fallback:${contribution.id}`}
                />
            ));
        if (!build.geometry.getAttribute('position')) return null;
        if (blockSurface)
            return (
                <GreedyBlockMesh
                    chunkKey={packet.chunkKey}
                    solid={blockSurface === 'solid'}
                    geometry={build.geometry}
                    prepared={build.prepared}
                    material={packet.material}
                    name={debugName}
                    castShadow={packet.castShadow}
                    receiveShadow={packet.receiveShadow}
                    renderOrder={packet.renderOrder}
                />
            );
        // Packet placements are already baked into geometry or instance
        // matrices. Only the parent's world transform can change.
        if (sourceBoundsCulling)
            return meshes.map((mesh) => (
                <primitive
                    key={mesh.uuid}
                    object={mesh}
                    matrixAutoUpdate={false}
                />
            ));
        return (
            <mesh
                name={debugName}
                matrixAutoUpdate={false}
                castShadow={packet.castShadow}
                receiveShadow={packet.receiveShadow}
                renderOrder={packet.renderOrder}
                geometry={build.geometry}
                material={packet.material}
            />
        );
    },
);

const StaticRenderPacketInstancedFallback = memo(
    function StaticRenderPacketInstancedFallback({
        contribution,
        debugName,
    }: {
        contribution: StaticRenderPacketContribution;
        debugName: string;
    }) {
        // Eligible clones release fallback-only GPU buffers and programs when
        // ready. Borrowed originals never reach a pending frame.
        const sourceGeometry =
            contribution.fallbackGeometry ?? contribution.geometry;
        const sourceMaterial =
            contribution.fallbackMaterial ?? contribution.material;
        const resources = useGardenPacketFallbackResources(
            sourceGeometry,
            sourceMaterial,
            sourceMaterial !== contribution.material &&
                Boolean(contribution.sourceBoundsCulling),
        );
        const geometry = resources?.geometry;
        const material = resources?.material;

        useLayoutEffect(() => {
            recordStaticRenderPacketFallbackMesh(1);
            return () => recordStaticRenderPacketFallbackMesh(-1);
        }, []);
        if (!geometry || !material) return null;
        return (
            <StaticRenderPacketInstancedMesh
                contribution={contribution}
                debugName={debugName}
                geometry={geometry}
                material={material}
            />
        );
    },
);

const StaticRenderPacketInstancedMesh = memo(
    function StaticRenderPacketInstancedMesh({
        contribution,
        debugName,
        geometry,
        material,
        recordPlacementChanges = false,
    }: {
        contribution: StaticRenderPacketContribution;
        debugName: string;
        geometry: BufferGeometry;
        material: Material;
        recordPlacementChanges?: boolean;
    }) {
        const previous = useRef<StaticRenderPacketContribution | undefined>(
            undefined,
        );
        const meshRef = useRef<InstancedMesh<BufferGeometry, Material> | null>(
            null,
        );
        const { instances, localTransform, scale } = contribution;
        useLayoutEffect(() => {
            const startedAt = placementAnimationProfileNow();
            const mesh = meshRef.current;
            if (
                !mesh ||
                mesh.geometry !== geometry ||
                mesh.material !== material
            )
                return;
            writeMeshInstanceMatrices(
                instances,
                localTransform,
                scale,
                (matrix, index) => {
                    mesh.setMatrixAt(index, matrix);
                },
            );
            mesh.count = instances.length;
            mesh.instanceMatrix.needsUpdate = true;
            mesh.computeBoundingBox();
            mesh.computeBoundingSphere();
            const old = previous.current;
            previous.current = contribution;
            if (
                recordPlacementChanges &&
                shouldRecordPlacementAnimationChunkRebuild({
                    currentInstances: instances,
                    currentPlacementSignature:
                        contribution.placementSignature ?? '',
                    previousInstances: old?.instances,
                    previousPlacementSignature: old?.placementSignature ?? '',
                })
            )
                recordPlacementAnimationChunkRebuild({
                    durationMs: placementAnimationProfileNow() - startedAt,
                    transformedInstanceCount: instances.length,
                });
        }, [
            contribution,
            geometry,
            instances,
            localTransform,
            material,
            recordPlacementChanges,
            scale,
        ]);
        return (
            <instancedMesh
                ref={meshRef}
                name={debugName}
                matrixAutoUpdate={false}
                args={[geometry, material, instances.length]}
                castShadow={contribution.castShadow}
                receiveShadow={contribution.receiveShadow}
                renderOrder={contribution.renderOrder}
            />
        );
    },
);
