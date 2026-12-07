import type { RootStore } from '@react-three/fiber';
import { updateGameProfileMetadata } from '../gameProfileMetadata';

type TerrainMeshCommit = {
    priority: number;
    commit: () => void;
};

// Bound both the work done here and the number of expensive terrain children
// React can mount from one batch.
const maximumCommitsPerFrame = 4;
const maximumStartupCommitsPerFrame = 6;
const commitBudgetMs = 4;
const startupBoostMs = 1_000;
const slowStartupTaskMs = 120;

function observeTerrainStartupHeadroom() {
    if (
        typeof document === 'undefined' ||
        !(navigator.hardwareConcurrency >= 8) ||
        !globalThis.PerformanceObserver?.supportedEntryTypes?.includes(
            'longtask',
        )
    ) {
        return undefined;
    }

    const startedAt = performance.now();
    let active = true;
    let sampled = false;
    const observer = new PerformanceObserver((list) =>
        sample(list.getEntries()),
    );
    const expiry = setTimeout(stop, startupBoostMs);

    function stop() {
        active = false;
        observer.disconnect();
        clearTimeout(expiry);
    }

    function sample(entries: PerformanceEntry[]) {
        for (const { startTime, duration } of entries) {
            if (startTime + duration < startedAt - startupBoostMs) continue;
            sampled = true;
            // A slow startup can contain several fast frames between stalls.
            // Keep the smaller batch for the rest of this scene's startup.
            if (duration >= slowStartupTaskMs) {
                stop();
                return;
            }
        }
    }

    observer.observe({ type: 'longtask', buffered: true });
    return () => {
        if (!active || document.hidden) return false;
        if (performance.now() - startedAt >= startupBoostMs) {
            stop();
            return false;
        }
        sample(observer.takeRecords());
        return active && sampled;
    };
}

/** Keeps the instanced fallback visible while the compiled meshes queue. */
export class TerrainMeshCommitQueue {
    private readonly pending = new Set<TerrainMeshCommit>();
    private frame: number | null = null;

    constructor(
        private readonly requestFrame = (callback: () => void) =>
            requestAnimationFrame(callback),
        private readonly cancelFrame = (handle: number) =>
            cancelAnimationFrame(handle),
        private readonly now = () => performance.now(),
        private readonly hasStartupHeadroom?: () => boolean,
        private readonly reportBatch?: (
            limit: number,
            committed: number,
        ) => void,
    ) {}

    enqueue(priority: number, commit: () => void) {
        const job = { priority, commit };
        this.pending.add(job);
        this.schedule();
        return () => {
            if (
                !this.pending.delete(job) ||
                this.pending.size ||
                this.frame === null
            )
                return;
            this.cancelFrame(this.frame);
            this.frame = null;
        };
    }

    private schedule() {
        if (this.frame !== null || !this.pending.size) return;
        this.frame = this.requestFrame(this.flush);
    }

    private flush = () => {
        this.frame = null;
        const batch = [...this.pending].sort(
            (left, right) => left.priority - right.priority,
        );
        const start = this.now();
        const limit = this.hasStartupHeadroom?.()
            ? maximumStartupCommitsPerFrame
            : maximumCommitsPerFrame;
        let committed = 0;
        try {
            for (const job of batch) {
                if (!this.pending.delete(job)) continue;
                job.commit();
                committed++;
                if (committed >= limit || this.now() - start >= commitBudgetMs)
                    break;
            }
        } finally {
            this.schedule();
            this.reportBatch?.(limit, committed);
        }
    };
}

const queues = new WeakMap<RootStore, TerrainMeshCommitQueue>();

export function getTerrainMeshCommitQueue(store: RootStore) {
    let queue = queues.get(store);
    if (!queue) {
        let maximum = 0;
        let largestBatch = 0;
        let boostBatches = 0;
        queue = new TerrainMeshCommitQueue(
            undefined,
            undefined,
            undefined,
            observeTerrainStartupHeadroom(),
            (limit, committed) => {
                const boosted = committed > maximumCommitsPerFrame;
                if (!boosted && limit <= maximum && committed <= largestBatch)
                    return;
                maximum = Math.max(maximum, limit);
                largestBatch = Math.max(largestBatch, committed);
                if (boosted) boostBatches++;
                updateGameProfileMetadata({
                    terrainMeshCommitMaximum: maximum,
                    terrainMeshCommitLargestBatch: largestBatch,
                    terrainMeshCommitBoostBatches: boostBatches,
                });
            },
        );
        queues.set(store, queue);
    }
    return queue;
}
