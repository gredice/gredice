import type { BufferGeometry, Vector3 } from 'three';
import { registerProceduralModelLod } from './modelLod/modelLod';

export type LeafKind =
    | 'support'
    | 'fan'
    | 'blade'
    | 'reverseFan'
    | 'accent'
    | 'tip'
    | 'bough'
    | 'needle';

export function leafRimSize(kind: LeafKind) {
    return kind === 'fan' || kind === 'reverseFan' || kind === 'blade' ? 8 : 6;
}

// The first vertex (root) belongs to the branch or stem. The rest of
// the rim, raised fold and highlight are common to all broad leaves.
export function broadLeafPoints(
    point: (along: number, side: number, lift: number, light: number) => void,
) {
    point(0.19, -0.64, 0.05, 0.82);
    point(0.45, -0.91, 0.105, 0.98);
    point(0.73, -0.68, 0.125, 1.07);
    point(1.08, 0.08, 0.115, 1.32);
    point(0.73, 0.63, 0.125, 0.94);
    point(0.45, 0.86, 0.105, 0.83);
    point(0.19, 0.63, 0.05, 0.72);
    point(0.46, 0, 0.225, 1.27);
}

// A maple leaf on the same nine vertices: two basal points, two side points
// and the tip, with a notch either side of the tip. The even vertices are
// the root, the side points and the tip, so both reduced fans keep them.
export function mapleLeafPoints(
    point: (along: number, side: number, lift: number, light: number) => void,
) {
    point(0.14, -0.9, 0.04, 0.9);
    point(0.66, -1.12, 0.105, 0.86);
    point(0.56, -0.42, 0.15, 1.2);
    point(1.1, 0.06, 0.115, 1.3);
    point(0.56, 0.42, 0.15, 1.08);
    point(0.66, 1.07, 0.105, 0.74);
    point(0.14, 0.86, 0.04, 0.82);
    point(0.44, 0, 0.225, 1.27);
}

// Keep the lit fold and tip of each blade. A flat outline drops the
// brightest vertices and makes a whole crown darken as the camera recedes.
// The folded inner leaves of a round crown and the pine apex stay intact
// so their silhouettes and shadows stay closed from every angle.
const folded = [6, 0, 1, 6, 1, 2, 6, 2, 3, 6, 3, 4, 6, 4, 5, 6, 5, 0];
const fan = [8, 0, 2, 8, 2, 4, 8, 4, 6, 8, 6, 0];
const middle = {
    support: folded,
    tip: folded,
    fan,
    reverseFan: fan,
    blade: [8, 0, 2, 8, 2, 3, 8, 3, 4, 8, 4, 5, 8, 5, 6, 8, 6, 0],
    accent: [6, 0, 1, 6, 1, 3, 6, 3, 5],
    bough: [0, 1, 5, 1, 2, 5, 2, 4, 5, 2, 3, 4],
    // Each needle follows its bough. Share its right shoulder (vertex
    // five of the preceding seven) to keep the highlighted spray wide.
    needle: [6, 1, 3, 6, 3, -2, 6, -2, 1],
};
const far = {
    ...middle,
    // Keep the main blades connected from root to tip. Drop the
    // overlapping leaf pointing back up the crown instead.
    reverseFan: [],
    blade: fan,
    accent: [6, 1, 3, 6, 3, 5],
    needle: [6, 1, 3, 6, 3, -2],
    bough: [0, 1, 5, 1, 2, 5, 2, 3, 5],
};

export function registerFoliageLod(
    geometry: BufferGeometry,
    scale: Vector3,
    leaves: LeafKind[],
    kind: 'crown' | 'default' = 'default',
    leafEnd?: { vertices: number; indices: number },
) {
    const source = geometry.index;
    if (!source || !leaves.length) return;
    // Retained parts (wood, stems and pots) precede the leaf vertices.
    let firstVertex = leafEnd?.vertices ?? geometry.attributes.position.count;
    let retainedCount = leafEnd?.indices ?? source.count;
    // Blossom follows the leaves. Keep the whole flower at both zooms.
    const trailing = source.array.subarray(retainedCount);
    for (const kind of leaves) {
        const rim = leafRimSize(kind);
        firstVertex -= rim + 1;
        retainedCount -= rim * 3;
    }
    const retained = source.array.subarray(0, retainedCount);
    function reduce(pattern: Record<LeafKind, number[]>) {
        let length = retainedCount + trailing.length;
        for (const kind of leaves) length += pattern[kind].length;
        const index =
            geometry.attributes.position.count <= 65535
                ? new Uint16Array(length)
                : new Uint32Array(length);
        index.set(retained);
        let cursor = retainedCount;
        let vertex = firstVertex;
        for (const kind of leaves) {
            for (const offset of pattern[kind])
                index[cursor++] = vertex + offset;
            vertex += leafRimSize(kind) + 1;
        }
        index.set(trailing, cursor);
        return { index, counts: [] };
    }

    // These crowns fill one tile. Measure that footprint instead of the
    // trunk height and keep both lobes of the same shrub in step.
    const radius = 0.5 / Math.max(scale.x, scale.y, scale.z);
    registerProceduralModelLod(
        geometry,
        radius,
        () => [reduce(middle), reduce(far)],
        kind,
    );
}
