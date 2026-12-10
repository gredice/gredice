import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BoxGeometry } from 'three';
import {
    blockBoundaryFace,
    indexBlockFaces,
} from '../../entities/blockFaceCoverage';
import {
    type ChunkedMeshInstance,
    createChunkMatrices,
    createMergedChunkGeometry,
    type MeshInstanceLocalTransform,
    type MeshInstanceScale,
} from '../../entities/chunkedMeshGeometry';
import {
    hiddenBlockFaces,
    meshBlockSurfaces,
    prepareBlockGeometry,
    trackHiddenBlockFaces,
} from '../../entities/greedyBlockGeometry';
import { createWeatherSurfaceGeometry } from '../weatherSurfaceGeometry';
import {
    compileMeshBufferSources,
    meshBufferTransferables,
    packMeshGeometry,
    unpackMeshGeometry,
} from './meshBuffers';
import {
    createPackedTerrainMatrices,
    fuseTerrainMesh,
    packTerrainCoverage,
    packTerrainInstances,
    type TerrainMeshOptions,
    terrainCoverageTransferables,
    unpackTerrainCoverage,
    unpackTerrainPlan,
} from './terrainMeshBuffers';

test('packed placements preserve matrix precision and arbitrary local transforms', () => {
    const instances: ChunkedMeshInstance[] = [
        { position: [-12.591234567, 0.0000000123, -9.123456789], rotation: -1 },
        { position: [2.26, 3.8, 4], rotation: 3 },
        { position: [20, 1, 1.77], rotation: 0.125 },
    ];
    const local: MeshInstanceLocalTransform = {
        position: [-0.4, 0.256, 0.057],
        rotation: [0.24, 0.49, -0.5],
    };
    const scale: MeshInstanceScale = [1.12, 0.06, 3.2];
    const packet = packTerrainInstances(instances);
    const transferred = structuredClone(packet, { transfer: [packet.buffer] });
    assert.deepEqual(
        createPackedTerrainMatrices(transferred, local, scale),
        createChunkMatrices(instances, local, scale),
    );
});

test('coverage transfer preserves precision and shared triangles across bins', () => {
    const triangle = blockBoundaryFace([
        [7.000000009, 0.25, 0],
        [9.500000001, 0.25, -0.6],
        [9, 0.25, 2.1],
    ]);
    assert.ok(triangle);
    assert.ok(triangle.bins.length > 1);
    const coverage = indexBlockFaces([triangle]);
    const packet = packTerrainCoverage(coverage);
    const transferred = structuredClone(packet, {
        transfer: terrainCoverageTransferables(packet),
    });
    const unpacked = unpackTerrainCoverage(transferred);
    assert.deepEqual(unpacked, coverage);
    const [first, second] = unpacked.values();
    assert.equal(first[0], second[0]);
});

test('a no-op surface transfers the original only and keeps its plan usable', () => {
    const fused = fuseTerrainMesh(
        [
            {
                source: packMeshGeometry(new BoxGeometry(1, 0.4, 1)),
                instances: packTerrainInstances([
                    { position: [7, 0, 0], rotation: 0 },
                ]),
                localTransform: { position: [0, 0, 0], rotation: [0, 0, 0] },
                scale: undefined,
            },
        ],
        {},
        true,
        [],
    );
    assert.equal(fused.raw, undefined);
    assert.deepEqual(fused.hidden, new Uint32Array());
    const transferred = structuredClone(fused, {
        transfer: meshBufferTransferables(fused.packet),
    });
    const source = unpackMeshGeometry(transferred.packet);
    const plan = unpackTerrainPlan(transferred.plan, source);
    assert.equal(plan.boundaries.size, 12);
    assert.equal(meshBlockSurfaces(plan, new Set()), source);
});

test('one fused transfer matches baseline multi-source snow and neighbor meshing', () => {
    const geometry = createWeatherSurfaceGeometry(new BoxGeometry(1, 0.4, 1));
    const localTransform: MeshInstanceLocalTransform = {
        position: [0, 0.2, 0],
        rotation: [0, 0, 0],
    };
    const sources = [6, 8, 10].map((x) => ({
        geometry,
        instances: Array.from(
            { length: 10 },
            (_, i): ChunkedMeshInstance => ({
                position: [x + (i % 2), 0, Math.floor(i / 2)],
                rotation: i % 4,
            }),
        ),
        localTransform,
        scale: undefined,
    }));
    const bank = createMergedChunkGeometry({
        ...sources[0],
        instances: [{ position: [5, 0, 1], rotation: 0 }],
    });
    const options: TerrainMeshOptions = { uv: 'unused', strips: 'lift' };
    const bankCoverage = indexBlockFaces(
        prepareBlockGeometry(bank, options).boundaries.values(),
    );
    const merged = unpackMeshGeometry(
        compileMeshBufferSources(
            sources.map((entry) => ({
                source: packMeshGeometry(entry.geometry),
                matrices: createChunkMatrices(
                    entry.instances,
                    entry.localTransform,
                    entry.scale,
                ),
            })),
        ),
    );
    const plan = prepareBlockGeometry(merged, options);
    const coverage = indexBlockFaces(plan.boundaries.values());
    const hidden = hiddenBlockFaces(plan, [bankCoverage, coverage]);
    const expected = meshBlockSurfaces(plan, hidden);
    const packed = sources.map(
        ({ geometry, instances, localTransform, scale }) => ({
            source: packMeshGeometry(geometry),
            instances: packTerrainInstances(instances),
            localTransform,
            scale,
        }),
    );
    const inputs = structuredClone(packed, {
        transfer: packed.flatMap(({ source, instances }) => [
            ...meshBufferTransferables(source),
            instances.buffer,
        ]),
    });
    const fused = fuseTerrainMesh(inputs, options, true, [bankCoverage]);
    assert.ok(fused.raw);
    assert.ok(fused.coverage);
    const transferred = structuredClone(fused, {
        transfer: [
            ...meshBufferTransferables(fused.packet),
            ...meshBufferTransferables(fused.raw),
            ...terrainCoverageTransferables(fused.coverage),
            fused.hidden.buffer,
        ],
    });
    assert.ok(transferred.raw);
    assert.ok(transferred.coverage);
    const transferredCoverage = unpackTerrainCoverage(transferred.coverage);
    assert.deepEqual(transferredCoverage, coverage);
    assert.deepEqual(new Set(transferred.hidden), hidden);
    const actual = unpackMeshGeometry(transferred.packet);
    assert.deepEqual(actual.index?.array, expected.index?.array);
    assert.deepEqual(actual.boundingBox, expected.boundingBox);
    assert.deepEqual(actual.boundingSphere, expected.boundingSphere);
    for (const [name, attribute] of Object.entries(expected.attributes))
        assert.deepEqual(actual.getAttribute(name).array, attribute.array);

    const reconstructed = unpackTerrainPlan(
        transferred.plan,
        unpackMeshGeometry(transferred.raw),
    );
    const resolveVisibility = trackHiddenBlockFaces(reconstructed, {
        neighbors: [bankCoverage, transferredCoverage],
        hidden: new Set(transferred.hidden),
    });
    const hiddenWithoutBank = resolveVisibility([transferredCoverage]);
    assert.ok(hiddenWithoutBank.size < hidden.size);
    const restored = meshBlockSurfaces(reconstructed, hiddenWithoutBank);
    const expectedRestored = meshBlockSurfaces(
        plan,
        hiddenBlockFaces(plan, [coverage]),
    );
    assert.deepEqual(restored.index?.array, expectedRestored.index?.array);
    for (const [name, attribute] of Object.entries(expectedRestored.attributes))
        assert.deepEqual(restored.getAttribute(name).array, attribute.array);
});
