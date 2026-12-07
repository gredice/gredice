import type { RootStore } from '@react-three/fiber';

type TerrainMeshCommit = {
    priority: number;
    commit: () => void;
};

// Bound both the work done here and the number of expensive terrain children
// React can mount from one batch.
const maximumCommitsPerFrame = 4;
const commitBudgetMs = 4;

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
        let committed = 0;
        try {
            for (const job of batch) {
                if (!this.pending.delete(job)) continue;
                job.commit();
                committed++;
                if (
                    committed >= maximumCommitsPerFrame ||
                    this.now() - start >= commitBudgetMs
                )
                    break;
            }
        } finally {
            this.schedule();
        }
    };
}

const queues = new WeakMap<RootStore, TerrainMeshCommitQueue>();

export function getTerrainMeshCommitQueue(store: RootStore) {
    let queue = queues.get(store);
    if (!queue) {
        queue = new TerrainMeshCommitQueue();
        queues.set(store, queue);
    }
    return queue;
}
