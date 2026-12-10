/** A near batch can draw progressively. Its last outstanding template or
 * focused shader warmup still changes the first complete view. */
export function getGeneratedPlantBatchReadiness({
    chunkCount,
    resolvedChunks,
    failedChunks,
    retryScheduled,
    merged,
    shaderReady,
}: {
    chunkCount: number;
    resolvedChunks: number;
    failedChunks: number;
    retryScheduled: boolean;
    merged: boolean;
    shaderReady: boolean;
}) {
    // Merged batches release the per-chunk data.
    if (chunkCount === 0 || (merged && shaderReady)) {
        return { pending: false, failed: false };
    }
    const failed = failedChunks > 0 && !retryScheduled;
    return {
        pending:
            !shaderReady ||
            (!merged &&
                resolvedChunks + (failed ? failedChunks : 0) < chunkCount),
        failed,
    };
}
