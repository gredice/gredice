import {
    Box3,
    DynamicDrawUsage,
    type InstancedBufferAttribute,
    Vector3,
} from 'three';
import type { CameraFrame } from '../../spatial/cameraFrame';
import { meshChunkSize } from '../chunkedMeshGeometry';

type SurfaceTile = {
    x: number;
    z: number;
    top: { base: number; height: number };
};

// An orthographic overview chooses one detail level for the whole field.
// Coalesce neighbouring patches across the origin, but keep the work for
// any one edit or deferred upload bounded. Drag patches move independently.
export function batchTerrainChunks<T extends SurfaceTile>(
    chunks: Map<string, T[]>,
) {
    const groups = new Map<string, T[]>();
    for (const [key, tiles] of chunks) {
        if (key.startsWith('drag:')) {
            groups.set(key, tiles);
            continue;
        }
        const { x, z } = tiles[0];
        const region = (n: number) =>
            Math.floor((n + meshChunkSize) / (2 * meshChunkSize));
        const id = `batch:${region(x)}:${region(z)}`;
        const batch = groups.get(id);
        if (!batch) groups.set(id, tiles.slice());
        else if (batch.length + tiles.length <= 96) batch.push(...tiles);
        else groups.set(`single:${key}`, tiles);
    }
    return groups;
}

export function terrainTileBounds(
    { x, z, top }: SurfaceTile,
    reach: number,
    height: number,
) {
    return new Box3(
        new Vector3(x - reach, top.base - 0.04, z - reach),
        new Vector3(x + reach, top.base + top.height + height, z + reach),
    );
}

// Keep the seeded source order (including the grass LOD prefixes). The GPU
// gets a compact copy only when a tile enters/leaves, the prefix changes or
// local snow changes. No per-root frustum checks, allocations or readbacks.
export function createVisibleInstances(
    bounds: Box3[],
    tileByInstance: Uint16Array,
    attributes: InstancedBufferAttribute[],
) {
    const visible = new Uint8Array(bounds.length);
    const buffers = attributes.map((attribute) => {
        const source = attribute.array;
        attribute.array = source.slice();
        attribute.setUsage(DynamicDrawUsage);
        return { attribute, source };
    });
    let lastFrame: CameraFrame | undefined;
    let version = -1;
    let previousLimit = -1;
    let count = 0;
    return (frame: CameraFrame, limit: number, dirty = false) => {
        if (lastFrame !== frame || version !== frame.version) {
            lastFrame = frame;
            version = frame.version;
            for (let i = 0; i < bounds.length; i++) {
                const next = Number(frame.intersectsBox(bounds[i]));
                if (visible[i] !== next) {
                    visible[i] = next;
                    dirty = true;
                }
            }
        }
        if (!dirty && previousLimit === limit) return count;
        previousLimit = limit;
        for (const { attribute, source } of buffers) {
            const { array, itemSize } = attribute;
            let write = 0;
            for (let i = 0; i < limit; i++) {
                if (!visible[tileByInstance[i]]) continue;
                const start = i * itemSize;
                for (let j = 0; j < itemSize; j++)
                    array[write++] = source[start + j];
            }
            count = write / itemSize;
            attribute.clearUpdateRanges();
            if (write > 0) {
                attribute.addUpdateRange(0, write);
                attribute.needsUpdate = true;
            }
        }
        return count;
    };
}
