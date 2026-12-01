import type { BlockFaceCoverage } from './blockFaceCoverage';

const empty: readonly BlockFaceCoverage[] = [];

/** Each mounted scene owns one index. Publish original faces, including the
 * ones hidden in the current draw, so visibility changes cannot oscillate. */
export class BlockFaceNeighbors {
    private readonly chunks = new Map<string, Set<BlockFaceCoverage>>();
    private readonly snapshots = new Map<
        string,
        readonly BlockFaceCoverage[]
    >();
    private readonly listeners = new Map<string, Set<() => void>>();

    subscribe(key: string, listener: () => void) {
        const listeners = this.listeners.get(key) ?? new Set();
        this.listeners.set(key, listeners);
        listeners.add(listener);
        return () => {
            listeners.delete(listener);
            if (!listeners.size) {
                this.listeners.delete(key);
                this.snapshots.delete(key);
            }
        };
    }

    private nearby(key: string) {
        const [x, z] = key.split(':').map(Number);
        const keys: string[] = [];
        for (let dx = -1; dx <= 1; dx++)
            for (let dz = -1; dz <= 1; dz++) keys.push(`${x + dx}:${z + dz}`);
        return keys;
    }

    get(key: string) {
        let faces = this.snapshots.get(key);
        if (!faces) {
            const nearby = this.nearby(key).flatMap((k) => [
                ...(this.chunks.get(k) ?? []),
            ]);
            faces = nearby.length ? nearby : empty;
            this.snapshots.set(key, faces);
        }
        return faces;
    }

    private changed(key: string) {
        const nearby = this.nearby(key);
        for (const k of nearby) this.snapshots.delete(k);
        for (const k of nearby)
            for (const notify of this.listeners.get(k) ?? []) notify();
    }

    register(key: string, faces: BlockFaceCoverage) {
        const entries = this.chunks.get(key) ?? new Set();
        this.chunks.set(key, entries);
        entries.add(faces);
        this.changed(key);
        return () => {
            entries.delete(faces);
            if (!entries.size) this.chunks.delete(key);
            this.changed(key);
        };
    }
}
