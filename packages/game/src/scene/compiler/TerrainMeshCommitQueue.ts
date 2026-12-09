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

type TerrainHeadroom = {
    hasHeadroom: () => boolean;
    stop: () => void;
};

function observeTerrainStartupHeadroom(
    lookbackMs: number,
): TerrainHeadroom | undefined {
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
        if (!active) return;
        active = false;
        observer.disconnect();
        clearTimeout(expiry);
    }

    function sample(entries: PerformanceEntry[]) {
        for (const { startTime, duration } of entries) {
            if (startTime + duration < startedAt - lookbackMs) continue;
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
    return { hasHeadroom, stop };

    function hasHeadroom() {
        if (!active || document.hidden) return false;
        if (performance.now() - startedAt >= startupBoostMs) {
            stop();
            return false;
        }
        sample(observer.takeRecords());
        return active && sampled;
    }
}

export function createCoveredTerrainHeadroom(
    observe = observeTerrainStartupHeadroom,
) {
    let startup: TerrainHeadroom | undefined;
    let cover:
        | { reveal: object; switched: boolean; headroom?: TerrainHeadroom }
        | undefined;
    return {
        beginStartup() {
            if (!cover?.switched) startup = observe(startupBoostMs);
        },
        beginCover(reveal: object) {
            if (!cover) {
                cover = { reveal, switched: false };
                return;
            }
            if (cover.reveal === reveal && !cover.switched) return;

            startup?.stop();
            startup = undefined;
            cover.headroom?.stop();
            // Buffered stalls from the previous garden do not characterize
            // this switch, but a task still running when the cover starts does.
            const headroom = observe(0);
            const current = { reveal, switched: true, headroom };
            cover = current;
            if (!headroom) return;
            return () => {
                if (cover !== current) return;
                headroom.stop();
                current.headroom = undefined;
            };
        },
        hasHeadroom() {
            return (
                (cover?.switched ? cover.headroom : startup)?.hasHeadroom() ??
                false
            );
        },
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
const coveredTerrainHeadroom = new WeakMap<
    RootStore,
    ReturnType<typeof createCoveredTerrainHeadroom>
>();

function getCoveredTerrainHeadroom(store: RootStore) {
    let headroom = coveredTerrainHeadroom.get(store);
    if (!headroom) {
        headroom = createCoveredTerrainHeadroom();
        coveredTerrainHeadroom.set(store, headroom);
    }
    return headroom;
}

export function beginCoveredTerrainReveal(store: RootStore, reveal: object) {
    return getCoveredTerrainHeadroom(store).beginCover(reveal);
}

export function getTerrainMeshCommitQueue(store: RootStore) {
    let queue = queues.get(store);
    if (!queue) {
        let maximum = 0;
        let largestBatch = 0;
        let boostBatches = 0;
        const headroom = getCoveredTerrainHeadroom(store);
        headroom.beginStartup();
        queue = new TerrainMeshCommitQueue(
            undefined,
            undefined,
            undefined,
            headroom.hasHeadroom,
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
