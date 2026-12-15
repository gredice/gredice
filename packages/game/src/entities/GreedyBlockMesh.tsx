import { useStore } from '@react-three/fiber';
import {
    createContext,
    type ReactNode,
    useCallback,
    useContext,
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
    useSyncExternalStore,
} from 'react';
import {
    type BufferGeometry,
    type Material,
    type Mesh,
    MeshStandardMaterial,
} from 'three';
import { chunkCompilerProfileObserver } from '../scene/compiler/chunkCompilerProfile';
import { queueGardenTerrainShader } from '../scene/gardenStartupShaderPrewarm';
import { useSceneRenderRequest } from '../scene/SceneTime';
import { useStaticOpaqueSceneCacheContent } from '../scene/StaticOpaqueSceneCache';
import { liftsSnowSurface } from '../scene/weatherSurfaceMaterial';
import type { Stack } from '../types/Stack';
import { type BlockFaceCoverage, indexBlockFaces } from './blockFaceCoverage';
import { BlockFaceNeighbors } from './blockFaceNeighbors';
import {
    blockMaterialUvMode,
    meshBlockSurfaces,
    prepareBlockGeometry,
    trackHiddenBlockFaces,
} from './greedyBlockGeometry';

const Context = createContext<{
    store: BlockFaceNeighbors;
    terrainEdit?: readonly Stack[];
} | null>(null);
const empty: readonly BlockFaceCoverage[] = [];
const noop = () => {};

export function BlockFaceNeighborsProvider({
    children,
    terrainEdit,
}: {
    children: ReactNode;
    terrainEdit?: readonly Stack[];
}) {
    const parent = useContext(Context);
    const [store] = useState(() => parent?.store ?? new BlockFaceNeighbors());
    const value = useMemo(() => ({ store, terrainEdit }), [store, terrainEdit]);
    return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useBlockFaceNeighborhood() {
    return useContext(Context);
}

export type PreparedBlockMesh = {
    plan: ReturnType<typeof prepareBlockGeometry>;
    geometry: BufferGeometry;
    coverage?: BlockFaceCoverage;
    neighbors: readonly BlockFaceCoverage[];
    hidden: ReadonlySet<number>;
};

function sameOffsets(left: ReadonlySet<number>, right: ReadonlySet<number>) {
    if (left === right) return true;
    if (left.size !== right.size) return false;
    for (const offset of left) if (!right.has(offset)) return false;
    return true;
}

function useBlockFaceNeighbors(key: string) {
    const store = useContext(Context)?.store;
    return useSyncExternalStore(
        useCallback(
            (listener) => store?.subscribe(key, listener) ?? noop,
            [key, store],
        ),
        useCallback(() => store?.get(key) ?? empty, [key, store]),
        () => empty,
    );
}

function useMeshedBlockGeometry(
    chunkKey: string,
    plan: ReturnType<typeof prepareBlockGeometry>,
    solid: boolean,
    prepared?: PreparedBlockMesh,
) {
    const store = useContext(Context)?.store;
    const own = useMemo(
        () =>
            prepared
                ? prepared.coverage
                : solid
                  ? indexBlockFaces(plan.boundaries.values())
                  : undefined,
        [solid, plan, prepared],
    );
    useLayoutEffect(
        () => (own?.size ? store?.register(chunkKey, own) : undefined),
        [chunkKey, own, store],
    );
    const neighbors = useBlockFaceNeighbors(chunkKey);
    const resolveHidden = useMemo(
        () =>
            trackHiddenBlockFaces(
                plan,
                prepared && {
                    neighbors: own?.size
                        ? [...prepared.neighbors, own]
                        : prepared.neighbors,
                    hidden: prepared.hidden,
                },
            ),
        [plan, own, prepared],
    );
    const hidden = useMemo(() => {
        if (prepared) {
            const peers = neighbors.filter((faces) => faces !== own);
            if (
                peers.length === prepared.neighbors.length &&
                peers.every(
                    (faces, index) => faces === prepared.neighbors[index],
                )
            )
                return prepared.hidden;
        }
        const observer = prepared ? chunkCompilerProfileObserver() : undefined;
        const startedAt = observer ? performance.now() : 0;
        const offsets = resolveHidden(
            own?.size && !neighbors.includes(own)
                ? [...neighbors, own]
                : neighbors,
        );
        observer?.({
            stage: 'terrain-sync-neighbors',
            durationMs: performance.now() - startedAt,
        });
        return offsets;
    }, [resolveHidden, neighbors, own, prepared]);
    const result = useMemo(() => {
        if (!prepared) return meshBlockSurfaces(plan, hidden);
        const observer = chunkCompilerProfileObserver();
        if (sameOffsets(hidden, prepared.hidden)) {
            observer?.({ stage: 'terrain-worker-draw', durationMs: 0 });
            return prepared.geometry;
        }
        const startedAt = observer ? performance.now() : 0;
        const corrected = meshBlockSurfaces(plan, hidden);
        observer?.({
            stage: 'terrain-sync-remesh',
            durationMs: performance.now() - startedAt,
        });
        return corrected;
    }, [plan, prepared, hidden]);
    useEffect(
        () => () => {
            if (result !== plan.source && result !== prepared?.geometry)
                result.dispose();
        },
        [result, plan, prepared],
    );
    return result;
}

// Water can be hidden by an opaque bank. It never registers as a solid
// blocker: the shallow end is transparent and the ground beneath must draw.
export function useMeshedWaterGeometry(
    key: string,
    plan: ReturnType<typeof prepareBlockGeometry>,
) {
    const result = useMeshedBlockGeometry(key, plan, false);
    useEffect(() => () => plan.source.dispose(), [plan]);
    return result;
}

// Displaced vertices and masked or blended surfaces cannot prove coverage
// from their undeformed triangles.
export function canMeshBlockMaterial(
    material: Material | Material[] | undefined,
): material is MeshStandardMaterial {
    return (
        material instanceof MeshStandardMaterial &&
        !material.displacementMap &&
        !material.transparent &&
        !material.alphaTest &&
        !material.alphaHash &&
        !material.clippingPlanes?.length
    );
}

export function GreedyBlockMesh({
    geometry,
    material,
    chunkKey,
    solid,
    prepared,
    ...meshProps
}: {
    geometry: BufferGeometry;
    material: Material;
    chunkKey: string;
    solid: boolean;
    prepared?: PreparedBlockMesh;
    name: string;
    castShadow: boolean;
    receiveShadow: boolean;
    renderOrder?: number;
}) {
    // Ground moves its vertices only to lift snow. Without it the
    // zero-area strips draw nothing at all.
    const uv = blockMaterialUvMode(material);
    const strips = liftsSnowSurface(material) ? 'lift' : 'drop';
    const plan = useMemo(
        () => prepared?.plan ?? prepareBlockGeometry(geometry, { uv, strips }),
        [geometry, prepared, strips, uv],
    );
    const result = useMeshedBlockGeometry(chunkKey, plan, solid, prepared);
    const store = useStore();
    const meshRef = useRef<Mesh>(null);
    const hasGeometry = result.getAttribute('position').count > 0;
    // biome-ignore lint/correctness/useExhaustiveDependencies: a newly mounted mesh or a new live material can introduce a shader variant.
    useLayoutEffect(() => {
        if (hasGeometry && meshRef.current)
            queueGardenTerrainShader(store.getState().scene, meshRef.current);
    }, [hasGeometry, material, store]);
    const requestRender = useSceneRenderRequest();
    useStaticOpaqueSceneCacheContent(result, true);
    // biome-ignore lint/correctness/useExhaustiveDependencies: a changed neighbor can replace just the optimized geometry.
    useLayoutEffect(() => {
        requestRender('block-surface-geometry', 1);
    }, [result, requestRender]);
    if (!hasGeometry) return null;
    return (
        <mesh
            ref={meshRef}
            {...meshProps}
            geometry={result}
            material={material}
        />
    );
}
