import type { BufferGeometry } from 'three';
import type { BlockFaceCoverage } from '../../entities/blockFaceCoverage';
import { recordChunkCompilerMetrics } from './chunkCompilerMetrics';
import { chunkCompilerProfileObserver } from './chunkCompilerProfile';
import {
    compileMeshBufferSources,
    meshBufferByteLength,
    meshBufferTransferables,
    meshGeometryComponentCount,
    type PackedMeshGeometry,
    packMeshGeometry,
} from './meshBuffers';
import type {
    FusedTerrainResult,
    MeshCompilerRequest,
    MeshCompilerResponse,
} from './meshCompiler.worker';
import {
    packTerrainCoverage,
    packTerrainInstances,
    type TerrainMeshOptions,
    terrainCoverageByteLength,
    terrainCoverageTransferables,
} from './terrainMeshBuffers';
import type { CompiledChunkSource } from './useCompiledChunk';

export type MeshCompilerWorker = {
    onmessage: ((event: MessageEvent<MeshCompilerResponse>) => void) | null;
    onerror: ((event: ErrorEvent) => void) | null;
    postMessage: (
        message: MeshCompilerRequest,
        transfer: Transferable[],
    ) => void;
    terminate: () => void;
};

export type MeshCompilerSource = {
    geometry: BufferGeometry;
    matrices: Float64Array;
};

type Deliver = (
    packet: PackedMeshGeometry | null,
    durationMs: number,
    terrain?: FusedTerrainResult,
) => void;

type Job = {
    id: number;
    prepare: (id: number) => {
        message: MeshCompilerRequest;
        transfers: ArrayBuffer[];
    };
    deliver: Deliver;
};

// The benchmark covers the threshold, and total synchronous work is limited per task.
export const synchronousChunkComponentLimit = 8192;
export const synchronousChunkBudgetMs = 2;

/**
 * One worker and one transferred job in flight. Cancelled queued jobs never
 * pack buffers. A job may join several source geometries into one packet.
 */
export class MeshCompiler {
    private worker: MeshCompilerWorker | null = null;
    private unavailable = false;
    private disposed = false;
    private nextId = 0;
    private queue: Job[] = [];
    private active: { id: number; deliver: Job['deliver'] | null } | null =
        null;
    private timeout: ReturnType<typeof setTimeout> | undefined;
    private budgetReset: ReturnType<typeof setTimeout> | undefined;
    private syncSpentMs = 0;

    constructor(
        private createWorker: () => MeshCompilerWorker = () =>
            new Worker(new URL('./meshCompiler.worker.ts', import.meta.url), {
                type: 'module',
            }),
    ) {}

    request(
        sources: MeshCompilerSource[],
        deliver: Deliver,
        smallTerrainEdit = false,
    ) {
        if (this.disposed) return () => {};
        const components = sources.reduce(
            (total, { geometry, matrices }) =>
                total +
                (meshGeometryComponentCount(geometry) * matrices.length) / 16,
            0,
        );
        if (
            smallTerrainEdit ||
            (components <= synchronousChunkComponentLimit &&
                this.syncSpentMs < synchronousChunkBudgetMs)
        ) {
            const started = performance.now();
            const observer = chunkCompilerProfileObserver();
            const packed = sources.map(({ geometry, matrices }) => ({
                source: packMeshGeometry(geometry),
                matrices,
            }));
            const packedAt = observer ? performance.now() : started;
            const packet = compileMeshBufferSources(packed);
            const duration = performance.now() - started;
            observer?.({
                stage: 'pack',
                durationMs: packedAt - started,
                sources: sources.length,
            });
            observer?.({
                stage: smallTerrainEdit ? 'terrain-sync-edit' : 'sync',
                durationMs: duration - (packedAt - started),
            });
            this.syncSpentMs += duration;
            if (!this.budgetReset)
                this.budgetReset = setTimeout(() => {
                    this.syncSpentMs = 0;
                    this.budgetReset = undefined;
                }, 0);
            recordChunkCompilerMetrics((metrics) => {
                metrics.syncCompiles++;
                metrics.syncCompileMaxMs = Math.max(
                    metrics.syncCompileMaxMs,
                    duration,
                );
            });
            deliver(packet, duration);
            return () => {};
        }
        return this.enqueue((id) => {
            const packed = sources.map(({ geometry, matrices }) => ({
                source: packMeshGeometry(geometry),
                matrices,
            }));
            return {
                message: { id, sources: packed },
                transfers: packed.flatMap(({ source, matrices }) => [
                    ...meshBufferTransferables(source),
                    ...(matrices.buffer instanceof ArrayBuffer
                        ? [matrices.buffer]
                        : []),
                ]),
            };
        }, deliver);
    }

    requestTerrain(
        sources: readonly CompiledChunkSource[],
        options: TerrainMeshOptions,
        solid: boolean,
        readNeighbors: () => readonly BlockFaceCoverage[],
        deliver: Deliver,
    ) {
        return this.enqueue((id) => {
            const packed = sources.map(
                ({ geometry, instances, localTransform, scale }) => ({
                    source: packMeshGeometry(geometry),
                    instances: packTerrainInstances(instances),
                    localTransform,
                    scale,
                }),
            );
            const neighbors = readNeighbors().map(packTerrainCoverage);
            return {
                message: {
                    id,
                    terrain: { sources: packed, neighbors, options, solid },
                },
                transfers: [
                    ...packed.flatMap(({ source, instances }) => [
                        ...meshBufferTransferables(source),
                        instances.buffer,
                    ]),
                    ...neighbors.flatMap(terrainCoverageTransferables),
                ],
            };
        }, deliver);
    }

    private enqueue(prepare: Job['prepare'], deliver: Deliver) {
        if (this.disposed) return () => {};
        const job = { id: ++this.nextId, prepare, deliver };
        this.queue.push(job);
        this.publishPending();
        this.dispatch();
        return () => {
            const queued = this.queue.findIndex(
                (candidate) => candidate.id === job.id,
            );
            if (queued >= 0) this.queue.splice(queued, 1);
            if (this.active?.id === job.id) this.active.deliver = null;
            if (queued >= 0 || this.active?.id === job.id)
                recordChunkCompilerMetrics((metrics) => {
                    metrics.cancelledJobs++;
                });
            this.publishPending();
        };
    }

    private publishPending() {
        recordChunkCompilerMetrics((metrics) => {
            metrics.pendingJobs = this.queue.length + (this.active ? 1 : 0);
        });
    }

    private stopWorker() {
        const worker = this.worker;
        this.worker = null;
        if (!worker) return;
        worker.onerror = null;
        worker.onmessage = null;
        worker.terminate();
    }

    private fail() {
        clearTimeout(this.timeout);
        this.stopWorker();
        this.unavailable = true;
        const active = this.active;
        this.active = null;
        active?.deliver?.(null, 0);
        for (const job of this.queue.splice(0)) job.deliver(null, 0);
        recordChunkCompilerMetrics((metrics) => {
            metrics.workerFailures++;
        });
        this.publishPending();
    }

    private dispatch() {
        if (this.active || this.disposed || this.queue.length === 0) return;
        if (this.unavailable) {
            for (const job of this.queue.splice(0)) job.deliver(null, 0);
            this.publishPending();
            return;
        }
        try {
            if (!this.worker) {
                const worker = this.createWorker();
                this.worker = worker;
                worker.onerror = () => {
                    if (!this.disposed && this.worker === worker) this.fail();
                };
                worker.onmessage = ({ data }) => {
                    if (this.disposed || this.worker !== worker) return;
                    if (data.id !== this.active?.id) {
                        recordChunkCompilerMetrics((metrics) => {
                            metrics.staleResults++;
                        });
                        return;
                    }
                    clearTimeout(this.timeout);
                    const deliver = this.active.deliver;
                    this.active = null;
                    recordChunkCompilerMetrics((metrics) => {
                        metrics.workerCompiles++;
                        metrics.workerCompileMaxMs = Math.max(
                            metrics.workerCompileMaxMs,
                            data.durationMs,
                        );
                        if (data.packet)
                            metrics.transferredBytes += meshBufferByteLength(
                                data.packet,
                            );
                        if (data.terrain?.raw)
                            metrics.transferredBytes += meshBufferByteLength(
                                data.terrain.raw,
                            );
                        if (data.terrain?.coverage)
                            metrics.transferredBytes +=
                                terrainCoverageByteLength(
                                    data.terrain.coverage,
                                );
                        if (!deliver) metrics.staleResults++;
                        if (data.error) metrics.workerFailures++;
                    });
                    const observer = chunkCompilerProfileObserver();
                    observer?.({
                        stage: data.terrain ? 'terrain-worker' : 'worker',
                        durationMs: data.durationMs,
                    });
                    if (observer && data.phases) {
                        observer({
                            stage: 'terrain-worker-matrices',
                            durationMs: data.phases.matricesMs,
                        });
                        observer({
                            stage: 'terrain-worker-merge',
                            durationMs: data.phases.mergeMs,
                        });
                        observer({
                            stage: 'terrain-worker-prepare',
                            durationMs: data.phases.prepareMs,
                        });
                        observer({
                            stage: 'terrain-worker-mesh',
                            durationMs: data.phases.meshMs,
                        });
                        observer({
                            stage: 'terrain-worker-coverage-pack',
                            durationMs: data.phases.coveragePackMs,
                        });
                    }
                    deliver?.(
                        data.packet ?? null,
                        data.durationMs,
                        data.terrain,
                    );
                    this.publishPending();
                    this.dispatch();
                };
            }
            const job = this.queue.shift();
            if (!job) return;
            this.active = { id: job.id, deliver: job.deliver };
            const started = performance.now();
            const observer = chunkCompilerProfileObserver();
            const { message, transfers } = job.prepare(job.id);
            const packedAt = observer ? performance.now() : started;
            const buffers = [...new Set(transfers)];
            const bytes = buffers.reduce(
                (total, buffer) => total + buffer.byteLength,
                0,
            );
            const terrain = 'terrain' in message;
            this.worker.postMessage(message, buffers);
            observer?.({
                stage: terrain ? 'terrain-pack' : 'pack',
                durationMs: packedAt - started,
                sources: terrain
                    ? message.terrain.sources.length
                    : message.sources.length,
            });
            observer?.({
                stage: terrain ? 'terrain-transfer' : 'transfer',
                durationMs: performance.now() - packedAt,
            });
            recordChunkCompilerMetrics((metrics) => {
                metrics.transferredBytes += bytes;
                metrics.transferMaxMs = Math.max(
                    metrics.transferMaxMs,
                    performance.now() - started,
                );
            });
            this.timeout = setTimeout(() => this.fail(), 10_000);
        } catch {
            this.fail();
        }
    }

    dispose() {
        this.disposed = true;
        clearTimeout(this.timeout);
        clearTimeout(this.budgetReset);
        this.stopWorker();
        this.active = null;
        this.queue.length = 0;
        this.publishPending();
    }
}
