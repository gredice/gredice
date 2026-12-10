import type { BufferGeometry } from 'three';
import {
    type BlockFaceCoverage,
    indexBlockFaces,
} from '../../entities/blockFaceCoverage';
import {
    createChunkMatrices,
    type MeshInstanceLocalTransform,
    type MeshInstanceScale,
    packChunkInstances as packTerrainInstances,
} from '../../entities/chunkedMeshGeometry';
import {
    hiddenBlockFaces,
    meshBlockSurfaces,
    prepareBlockGeometry,
} from '../../entities/greedyBlockGeometry';
import {
    compileMeshBufferSources,
    type PackedMeshGeometry,
    packOwnedMeshGeometry,
    unpackMeshGeometry,
} from './meshBuffers';

export {
    createChunkMatrices as createPackedTerrainMatrices,
    packTerrainInstances,
};

type CoveragePolygon = NonNullable<
    ReturnType<BlockFaceCoverage['get']>
>[number];
const polygonComponents = 6;

export type PackedTerrainCoverage = {
    keys: string[];
    // Each bin has a polygon count followed by its indices into coordinates.
    polygonIndices: Uint32Array<ArrayBuffer>;
    coordinates: Float64Array<ArrayBuffer>;
};

/** Preserve identity across bins so clipping visits a multi-bin triangle once. */
export function packTerrainCoverage(coverage: BlockFaceCoverage) {
    const keys: string[] = [];
    const polygons: CoveragePolygon[] = [];
    const indices = new Map<CoveragePolygon, number>();
    let referenceCount = coverage.size;
    for (const list of coverage.values()) referenceCount += list.length;
    const polygonIndices = new Uint32Array(referenceCount);
    let next = 0;
    for (const [key, list] of coverage) {
        keys.push(key);
        polygonIndices[next++] = list.length;
        for (const polygon of list) {
            let index = indices.get(polygon);
            if (index === undefined) {
                index = polygons.length;
                indices.set(polygon, index);
                polygons.push(polygon);
            }
            polygonIndices[next++] = index;
        }
    }

    const coordinates = new Float64Array(polygons.length * polygonComponents);
    for (let index = 0; index < polygons.length; index++) {
        const [a, b, c] = polygons[index];
        const offset = index * polygonComponents;
        coordinates[offset] = a[0];
        coordinates[offset + 1] = a[1];
        coordinates[offset + 2] = b[0];
        coordinates[offset + 3] = b[1];
        coordinates[offset + 4] = c[0];
        coordinates[offset + 5] = c[1];
    }
    return { keys, polygonIndices, coordinates };
}

export function unpackTerrainCoverage({
    keys,
    polygonIndices,
    coordinates,
}: PackedTerrainCoverage): BlockFaceCoverage {
    const polygons: CoveragePolygon[] = [];
    for (
        let offset = 0;
        offset < coordinates.length;
        offset += polygonComponents
    )
        polygons.push([
            [coordinates[offset], coordinates[offset + 1]],
            [coordinates[offset + 2], coordinates[offset + 3]],
            [coordinates[offset + 4], coordinates[offset + 5]],
        ]);
    const coverage = new Map<string, CoveragePolygon[]>();
    let next = 0;
    for (const key of keys) {
        const count = polygonIndices[next++];
        const list: CoveragePolygon[] = [];
        for (let index = 0; index < count; index++)
            list.push(polygons[polygonIndices[next++]]);
        coverage.set(key, list);
    }
    return coverage;
}

export function terrainCoverageTransferables(coverage: PackedTerrainCoverage) {
    return [coverage.polygonIndices.buffer, coverage.coordinates.buffer];
}

export function terrainCoverageByteLength(coverage: PackedTerrainCoverage) {
    return coverage.polygonIndices.byteLength + coverage.coordinates.byteLength;
}

export type TerrainMeshOptions = NonNullable<
    Parameters<typeof prepareBlockGeometry>[1]
>;

export type TerrainPlacementBufferSource = {
    source: PackedMeshGeometry;
    instances: Float64Array;
    localTransform: MeshInstanceLocalTransform;
    scale: MeshInstanceScale;
};

export type TerrainPlanData = Omit<
    ReturnType<typeof prepareBlockGeometry>,
    'source'
>;

/** Reconnect the analyzed plan with its transferred, unculled source. */
export function unpackTerrainPlan(
    plan: TerrainPlanData,
    source: BufferGeometry,
) {
    return { ...plan, source };
}

/** Compile and optimize the draw. Keep the unculled source off the GPU so a
 * later neighborhood can restore a seam using the already analyzed plan. */
export function fuseTerrainMesh(
    sources: TerrainPlacementBufferSource[],
    options: TerrainMeshOptions,
    solid: boolean,
    neighbors: readonly BlockFaceCoverage[],
) {
    const started = performance.now();
    const withMatrices = sources.map(
        ({ source, instances, localTransform, scale }) => ({
            source,
            matrices: createChunkMatrices(instances, localTransform, scale),
        }),
    );
    const matricesAt = performance.now();
    const merged = compileMeshBufferSources(withMatrices);
    const mergedAt = performance.now();
    const prepared = prepareBlockGeometry(unpackMeshGeometry(merged), options);
    const own = solid
        ? indexBlockFaces(prepared.boundaries.values())
        : undefined;
    const preparedAt = performance.now();
    const hidden = hiddenBlockFaces(
        prepared,
        own?.size ? [...neighbors, own] : neighbors,
    );
    const result = meshBlockSurfaces(prepared, hidden);
    const { source, ...plan } = prepared;
    const optimized = result !== source;
    const packet = optimized ? packOwnedMeshGeometry(result) : merged;
    const meshedAt = performance.now();
    const coverage = own?.size ? packTerrainCoverage(own) : undefined;
    return {
        packet,
        raw: optimized ? merged : undefined,
        plan,
        coverage,
        hidden: Uint32Array.from(hidden),
        phases: {
            matricesMs: matricesAt - started,
            mergeMs: mergedAt - matricesAt,
            prepareMs: preparedAt - mergedAt,
            meshMs: meshedAt - preparedAt,
            coveragePackMs: performance.now() - meshedAt,
        },
    };
}
