import {
    compileMeshBufferSources,
    type MeshBufferSource,
    meshBufferTransferables,
    type PackedMeshGeometry,
} from './meshBuffers';
import {
    fuseTerrainMesh,
    type PackedTerrainCoverage,
    type TerrainMeshOptions,
    type TerrainPlacementBufferSource,
    terrainCoverageTransferables,
    unpackTerrainCoverage,
} from './terrainMeshBuffers';

export type MeshCompilerRequest =
    | { id: number; sources: MeshBufferSource[] }
    | {
          id: number;
          terrain: {
              sources: TerrainPlacementBufferSource[];
              neighbors: PackedTerrainCoverage[];
              options: TerrainMeshOptions;
              solid: boolean;
          };
      };
export type FusedTerrainResult = Omit<
    ReturnType<typeof fuseTerrainMesh>,
    'packet' | 'phases'
>;
export type MeshCompilerResponse = {
    id: number;
    packet?: PackedMeshGeometry;
    terrain?: FusedTerrainResult;
    phases?: ReturnType<typeof fuseTerrainMesh>['phases'];
    durationMs: number;
    error?: string;
};

declare const self: {
    onmessage: ((event: MessageEvent<MeshCompilerRequest>) => void) | null;
    postMessage: (
        response: MeshCompilerResponse,
        transfer: Transferable[],
    ) => void;
};

self.onmessage = ({ data }: MessageEvent<MeshCompilerRequest>) => {
    const started = performance.now();
    try {
        if ('terrain' in data) {
            const { sources, options, solid, neighbors } = data.terrain;
            const { packet, phases, ...terrain } = fuseTerrainMesh(
                sources,
                options,
                solid,
                neighbors.map(unpackTerrainCoverage),
            );
            const transfers = meshBufferTransferables(packet);
            if (terrain.raw)
                transfers.push(...meshBufferTransferables(terrain.raw));
            if (terrain.coverage)
                transfers.push(
                    ...terrainCoverageTransferables(terrain.coverage),
                );
            transfers.push(terrain.hidden.buffer);
            self.postMessage(
                {
                    id: data.id,
                    packet,
                    terrain,
                    phases,
                    durationMs: performance.now() - started,
                },
                transfers,
            );
            return;
        }
        const packet = compileMeshBufferSources(data.sources);
        self.postMessage(
            { id: data.id, packet, durationMs: performance.now() - started },
            meshBufferTransferables(packet),
        );
    } catch (error) {
        self.postMessage(
            {
                id: data.id,
                durationMs: performance.now() - started,
                error: String(error),
            },
            [],
        );
    }
};
