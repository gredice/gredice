export type ChunkCompilerProfileSample = {
    stage:
        | 'write'
        | 'prepare'
        | 'pack'
        | 'transfer'
        | 'worker'
        | 'sync'
        | 'unpack'
        | 'terrain-pack'
        | 'terrain-transfer'
        | 'terrain-worker'
        | 'terrain-worker-matrices'
        | 'terrain-worker-merge'
        | 'terrain-worker-prepare'
        | 'terrain-worker-mesh'
        | 'terrain-worker-coverage-pack'
        | 'terrain-ready-to-commit'
        | 'terrain-commit'
        | 'terrain-sync-edit'
        | 'terrain-sync-edit-commit'
        | 'terrain-sync-neighbors'
        | 'terrain-sync-remesh'
        | 'terrain-worker-draw';
    durationMs: number;
    instances?: number;
    sources?: number;
    triangles?: number;
};

declare global {
    var __grediceChunkCompilerObserver:
        | ((sample: ChunkCompilerProfileSample) => void)
        | undefined;
}

/** Opt-in measurements only; normal compilation retains no sample history. */
export function chunkCompilerProfileObserver() {
    const observer = globalThis.__grediceChunkCompilerObserver;
    if (!observer) return undefined;
    return (sample: ChunkCompilerProfileSample) => {
        // Diagnostic consumers must not interrupt transfer/disposal ownership.
        try {
            observer(sample);
        } catch {
            /* Observer failures cannot fail a compiler job. */
        }
    };
}
