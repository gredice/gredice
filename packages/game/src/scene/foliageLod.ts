import type { BufferGeometry, Vector3 } from 'three';
import { registerProceduralModelLod } from './modelLod/modelLod';

export type LeafKind = 'support' | 'fan' | 'accent' | 'tip';

export function leafRimSize(kind: LeafKind) {
    return kind === 'fan' ? 8 : 6;
}

// Keep the outer contour where leaves carry the canopy, including the
// pine apex. Broad leaves keep a fold in the middle tier and flatten at distance.
const outline = [0, 1, 5, 1, 2, 5, 2, 4, 5, 2, 3, 4];
const tip = [6, 0, 1, 6, 1, 2, 6, 2, 3, 6, 3, 4, 6, 4, 5, 6, 5, 0];
const middle = {
    support: outline,
    fan: [8, 1, 2, 8, 2, 4, 8, 4, 6, 8, 6, 7, 8, 7, 1],
    accent: [0, 1, 5, 1, 3, 5],
    tip,
};
const far = { support: outline, fan: [0, 2, 6, 2, 4, 6], accent: [], tip };

export function registerFoliageLod(
    geometry: BufferGeometry,
    scale: Vector3,
    leaves: LeafKind[],
) {
    const source = geometry.index;
    if (!source || !leaves.length) return;
    // The trunk precedes the leaves in Pine.glb's replacement mesh.
    let firstVertex = geometry.attributes.position.count;
    let woodCount = source.count;
    for (const kind of leaves) {
        const rim = leafRimSize(kind);
        firstVertex -= rim + 1;
        woodCount -= rim * 3;
    }
    const wood = source.array.subarray(0, woodCount);
    function reduce(pattern: Record<LeafKind, number[]>) {
        let length = woodCount;
        for (const kind of leaves) length += pattern[kind].length;
        const index =
            geometry.attributes.position.count <= 65535
                ? new Uint16Array(length)
                : new Uint32Array(length);
        index.set(wood);
        let cursor = woodCount;
        let vertex = firstVertex;
        for (const kind of leaves) {
            for (const offset of pattern[kind])
                index[cursor++] = vertex + offset;
            vertex += leafRimSize(kind) + 1;
        }
        return { index, counts: [] };
    }

    // These crowns fill one tile. Measure that footprint instead of the
    // trunk height and keep both lobes of the same shrub in step.
    const radius = 0.5 / Math.max(scale.x, scale.y, scale.z);
    registerProceduralModelLod(geometry, radius, () => [
        reduce(middle),
        reduce(far),
    ]);
}
