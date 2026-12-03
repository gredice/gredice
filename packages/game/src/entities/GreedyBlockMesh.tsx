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
    MeshStandardMaterial,
} from 'three';
import { useSceneRenderRequest } from '../scene/SceneTime';
import { useStaticOpaqueSceneCacheContent } from '../scene/StaticOpaqueSceneCache';
import { liftsSnowSurface } from '../scene/weatherSurfaceMaterial';
import { type BlockFaceCoverage, indexBlockFaces } from './blockFaceCoverage';
import { BlockFaceNeighbors } from './blockFaceNeighbors';
import {
    blockMaterialUvMode,
    hiddenBlockFaces,
    meshBlockSurfaces,
    prepareBlockGeometry,
} from './greedyBlockGeometry';

const Context = createContext<BlockFaceNeighbors | null>(null);
const empty: readonly BlockFaceCoverage[] = [];
const noop = () => {};

export function BlockFaceNeighborsProvider({
    children,
}: {
    children: ReactNode;
}) {
    const [neighbors] = useState(() => new BlockFaceNeighbors());
    return <Context.Provider value={neighbors}>{children}</Context.Provider>;
}

function useBlockFaceNeighbors(key: string) {
    const store = useContext(Context);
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
) {
    const store = useContext(Context);
    const own = useMemo(
        () => (solid ? indexBlockFaces(plan.boundaries.values()) : undefined),
        [solid, plan],
    );
    useLayoutEffect(
        () => (own?.size ? store?.register(chunkKey, own) : undefined),
        [chunkKey, own, store],
    );
    const neighbors = useBlockFaceNeighbors(chunkKey);
    const hidden = useMemo(
        () =>
            hiddenBlockFaces(
                plan,
                own?.size && !neighbors.includes(own)
                    ? [...neighbors, own]
                    : neighbors,
            ),
        [plan, neighbors, own],
    );
    // A neighbor packet finishing compilation may leave every face visible
    // exactly as before. Keep that draw's GPU buffers in place.
    const previous = useRef(hidden);
    if (
        previous.current.size !== hidden.size ||
        [...hidden].some((offset) => !previous.current.has(offset))
    )
        previous.current = hidden;
    const stableHidden = previous.current;
    const result = useMemo(
        () => meshBlockSurfaces(plan, stableHidden),
        [plan, stableHidden],
    );
    useEffect(
        () => () => {
            if (result !== plan.source) result.dispose();
        },
        [result, plan],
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
    ...meshProps
}: {
    geometry: BufferGeometry;
    material: Material;
    chunkKey: string;
    solid: boolean;
    name: string;
    castShadow: boolean;
    receiveShadow: boolean;
    renderOrder?: number;
}) {
    const plan = useMemo(
        () =>
            prepareBlockGeometry(geometry, {
                uv: blockMaterialUvMode(material),
                // Ground moves its vertices only to lift snow. Without it the
                // zero-area strips draw nothing at all.
                strips: liftsSnowSurface(material) ? 'lift' : 'drop',
            }),
        [geometry, material],
    );
    const result = useMeshedBlockGeometry(chunkKey, plan, solid);
    const requestRender = useSceneRenderRequest();
    useStaticOpaqueSceneCacheContent(result, true);
    // biome-ignore lint/correctness/useExhaustiveDependencies: a changed neighbor can replace just the optimized geometry.
    useLayoutEffect(() => {
        requestRender('block-surface-geometry', 1);
    }, [result, requestRender]);
    if (!result.getAttribute('position').count) return null;
    return <mesh {...meshProps} geometry={result} material={material} />;
}
