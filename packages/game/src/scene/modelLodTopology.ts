import {
    BufferAttribute,
    type BufferGeometry,
    type InterleavedBufferAttribute,
} from 'three';
import type { PackedMeshGeometry } from './compiler/meshBuffers';

type Simplifier = typeof import('meshoptimizer/simplifier').MeshoptSimplifier;
type SimplifierFlags = NonNullable<Parameters<Simplifier['simplify']>[5]>;

export const minTriangleCount = 60;
// Pieces this small, such as single leaves, blades or stitches, have nothing
// to spare. They stay as authored unless they are under half the budget.
const loosePieceTriangles = 12;
// Linear colour steps above this are painted edges, not shading variation.
const colourEdgeStep = 0.03;
/** One cheaper tier's limits. */
export type ModelLodTierBudget = {
    /** One screen pixel at the tier's widest, in the geometry's units. */
    pixel: number;
    /** How many pixels simplification may move the model's surface. */
    pixels: number;
    /** The smallest share of each piece's triangles the tier keeps. */
    ratio: number;
};
export type ModelLodBudget = {
    medium: ModelLodTierBudget;
    far: ModelLodTierBudget;
};
export type ModelLodSource = {
    geometry: PackedMeshGeometry;
    groups: BufferGeometry['groups'];
    budget?: ModelLodBudget;
};
export type ModelLodIndex = {
    index: Uint16Array | Uint32Array;
    counts: number[];
};
// A null tier reuses the previous tier, including the authored geometry.
export type ModelLodTopology = readonly [
    ModelLodIndex | null,
    ModelLodIndex | null,
];

function readPositions(position: BufferAttribute | InterleavedBufferAttribute) {
    if (
        position instanceof BufferAttribute &&
        position.array instanceof Float32Array &&
        !position.normalized
    ) {
        return position.array;
    }
    const result = new Float32Array(position.count * 3);
    for (let i = 0; i < position.count; i++) {
        result[i * 3] = position.getX(i);
        result[i * 3 + 1] = position.getY(i);
        result[i * 3 + 2] = position.getZ(i);
    }
    return result;
}

function readIndices(source: BufferGeometry) {
    if (source.index) return Uint32Array.from(source.index.array);

    // Non-indexed exports duplicate triangle corners. Weld exact matches across
    // every attribute, returning indices into the original vertex buffers.
    const count = source.attributes.position.count;
    const indices = new Uint32Array(count);
    const attributes = Object.values(source.attributes);
    const vertices = new Map<string, number>();
    for (let i = 0; i < count; i++) {
        let key = '';
        for (const attribute of attributes) {
            for (let c = 0; c < attribute.itemSize; c++) {
                key += `${attribute.getComponent(i, c)},`;
            }
        }
        const index = vertices.get(key) ?? i;
        if (index === i) vertices.set(key, i);
        indices[i] = index;
    }
    return indices;
}

function appearanceAttributes(source: BufferGeometry) {
    const attributes = [];
    const weights: number[] = [];
    for (const [name, weight] of [
        ['normal', 0.12],
        ['uv', 0.25],
        ['color', 0.6],
    ] as const) {
        const attribute = source.attributes[name];
        if (!attribute) continue;
        attributes.push(attribute);
        for (let i = 0; i < attribute.itemSize; i++) weights.push(weight);
    }

    const count = source.attributes.position.count;
    const values = new Float32Array(count * weights.length);
    let offset = 0;
    for (let vertex = 0; vertex < count; vertex++) {
        for (const attribute of attributes) {
            for (let c = 0; c < attribute.itemSize; c++) {
                values[offset++] = attribute.getComponent(vertex, c);
            }
        }
    }
    return { values, weights };
}

export function simplifyModelTopology(
    source: BufferGeometry,
    simplifier: Simplifier,
    budget?: ModelLodBudget,
): ModelLodTopology {
    const positions = readPositions(source.attributes.position);
    const indices = readIndices(source);
    const appearance = appearanceAttributes(source);
    const groups = source.groups.length
        ? source.groups
        : [{ start: 0, count: indices.length }];
    // A material array draws the groups, while a single material draws every
    // index. Keep unusual overlapping/partial group layouts intact in both cases.
    let end = 0;
    for (const group of groups) {
        if (group.start !== end || group.count % 3 !== 0 || group.count < 0)
            return [null, null];
        end += group.count;
    }
    if (end !== indices.length) return [null, null];

    // Border vertices may join another material, mesh or animated part.
    // A budget measures error in model units.
    const flags: SimplifierFlags = budget
        ? ['LockBorder', 'Sparse', 'ErrorAbsolute']
        : ['LockBorder', 'Sparse'];
    const colourEdges = budget ? lockColourEdges(source, positions) : null;
    function simplify(group: Uint32Array, ratio: number, error: number) {
        const target = Math.floor((group.length / 3) * ratio) * 3;
        if (appearance.weights.length === 0) {
            return simplifier.simplify(
                group,
                positions,
                3,
                target,
                error,
                flags,
            )[0];
        }
        return simplifier.simplifyWithAttributes(
            group,
            positions,
            3,
            appearance.values,
            appearance.weights.length,
            appearance.weights,
            colourEdges,
            target,
            error,
            flags,
        )[0];
    }
    const groupPieces = new Map<number, ReturnType<typeof splitPieces>>();
    function reduceByPiece(
        group: Uint32Array,
        start: number,
        tier: ModelLodTierBudget,
    ) {
        let pieces = groupPieces.get(start);
        if (!pieces) {
            pieces = splitPieces(group, positions);
            groupPieces.set(start, pieces);
        }
        // Each piece keeps its own shape within the model's budget, and
        // specks under half the budget drop out.
        const reduced = pieces.solid.map((piece) =>
            simplify(
                piece.indices,
                tier.ratio,
                pieceError(piece.thickness / tier.pixel, tier.pixels) *
                    tier.pixel,
            ),
        );
        for (const piece of pieces.loose)
            if (piece.size >= (tier.pixels / 2) * tier.pixel)
                reduced.push(piece.indices);
        return concat(reduced);
    }
    function reduce(
        previousCount: number,
        reduceGroup: (group: Uint32Array, start: number) => Uint32Array,
    ) {
        const reduced = groups.map(({ start, count }) => {
            const group = indices.subarray(start, start + count);
            if (count < minTriangleCount * 3) return group;
            return reduceGroup(group, start);
        });
        const count = reduced.reduce((sum, group) => sum + group.length, 0);
        if (!count || count > 0.9 * previousCount) return null;

        const index =
            source.attributes.position.count <= 65535
                ? new Uint16Array(count)
                : new Uint32Array(count);
        let offset = 0;
        for (const group of reduced) {
            index.set(group, offset);
            offset += group.length;
        }
        return {
            index,
            counts: source.groups.length
                ? reduced.map((group) => group.length)
                : [],
        };
    }
    if (budget) {
        const medium = reduce(indices.length, (group, start) =>
            reduceByPiece(group, start, budget.medium),
        );
        return [
            medium,
            reduce(medium?.index.length ?? indices.length, (group, start) =>
                reduceByPiece(group, start, budget.far),
            ),
        ];
    }
    const medium = reduce(indices.length, (group) =>
        simplify(group, 0.55, 0.015),
    );
    return [
        medium,
        reduce(medium?.index.length ?? indices.length, (group) =>
            simplify(group, 0.24, 0.045),
        ),
    ];
}

/**
 * How many pixels a piece of the given thickness may move. Never more than the
 * model's budget; under half its thickness, so thin rails, straps and stems
 * cannot vanish; and half a pixel plus a fifth of its thickness, so a round
 * tower or knob keeps its sides.
 */
export function pieceError(thickness: number, pixels: number) {
    return Math.min(pixels, 0.4 * thickness, 0.5 + 0.2 * thickness);
}

function concat(parts: Uint32Array[]) {
    const result = new Uint32Array(
        parts.reduce((sum, part) => sum + part.length, 0),
    );
    let offset = 0;
    for (const part of parts) {
        result.set(part, offset);
        offset += part.length;
    }
    return result;
}

/**
 * Splits a group into the pieces that touch, joining vertices that share a
 * position across colour or normal seams.
 */
function splitPieces(group: Uint32Array, positions: Float32Array) {
    const parent = new Int32Array(positions.length / 3).fill(-1);
    function find(vertex: number) {
        let root = vertex;
        while (parent[root] !== root) root = parent[root];
        for (let at = vertex; parent[at] !== root; ) {
            const next = parent[at];
            parent[at] = root;
            at = next;
        }
        return root;
    }
    function unite(a: number, b: number) {
        const rootA = find(a);
        const rootB = find(b);
        if (rootA !== rootB) parent[rootA] = rootB;
    }
    // The first vertex at each position stands for all of its seam twins.
    const canonical = new Int32Array(positions.length / 3);
    const byPosition = new Map<string, number>();
    for (const vertex of group) {
        if (parent[vertex] !== -1) continue;
        parent[vertex] = vertex;
        const key = `${positions[vertex * 3]},${positions[vertex * 3 + 1]},${positions[vertex * 3 + 2]}`;
        const twin = byPosition.get(key);
        if (twin === undefined) {
            byPosition.set(key, vertex);
            canonical[vertex] = vertex;
        } else {
            canonical[vertex] = twin;
            unite(vertex, twin);
        }
    }
    for (let i = 0; i < group.length; i += 3) {
        unite(group[i], group[i + 1]);
        unite(group[i], group[i + 2]);
    }
    const byRoot = new Map<number, number[]>();
    for (let i = 0; i < group.length; i += 3) {
        const root = find(group[i]);
        let triangles = byRoot.get(root);
        if (!triangles) {
            triangles = [];
            byRoot.set(root, triangles);
        }
        triangles.push(group[i], group[i + 1], group[i + 2]);
    }
    const solid: { indices: Uint32Array; thickness: number }[] = [];
    const loose: { indices: Uint32Array; size: number }[] = [];
    for (const triangles of byRoot.values()) {
        const indices = Uint32Array.from(triangles);
        const sides = boundsSides(indices, positions);
        if (indices.length < loosePieceTriangles * 3) {
            loose.push({ indices, size: sides[0] });
            continue;
        }
        const solidThickness = isClosed(indices, canonical)
            ? closedThickness(indices, positions)
            : Infinity;
        solid.push({ indices, thickness: Math.min(sides[1], solidThickness) });
    }
    return { solid, loose };
}

/** The sides of a piece's bounds, longest first. */
function boundsSides(indices: Uint32Array, positions: Float32Array) {
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (const vertex of indices) {
        for (let axis = 0; axis < 3; axis++) {
            const value = positions[vertex * 3 + axis];
            min[axis] = Math.min(min[axis], value);
            max[axis] = Math.max(max[axis], value);
        }
    }
    return [0, 1, 2].map((axis) => max[axis] - min[axis]).sort((a, b) => b - a);
}

/** Every edge of a closed piece is shared, counting seam twins as one vertex. */
function isClosed(indices: Uint32Array, canonical: Int32Array) {
    const edges = new Map<number, number>();
    const stride = canonical.length;
    for (let i = 0; i < indices.length; i += 3) {
        for (let corner = 0; corner < 3; corner++) {
            const a = canonical[indices[i + corner]];
            const b = canonical[indices[i + ((corner + 1) % 3)]];
            const key = Math.min(a, b) * stride + Math.max(a, b);
            edges.set(key, (edges.get(key) ?? 0) + 1);
        }
    }
    for (const count of edges.values()) if (count < 2) return false;
    return true;
}

/** Four times volume over area: a tube's diameter, twice a slab's depth. */
function closedThickness(indices: Uint32Array, positions: Float32Array) {
    let volume = 0;
    let area = 0;
    const origin = indices[0] * 3;
    const [ox, oy, oz] = [
        positions[origin],
        positions[origin + 1],
        positions[origin + 2],
    ];
    for (let i = 0; i < indices.length; i += 3) {
        const a = indices[i] * 3;
        const b = indices[i + 1] * 3;
        const c = indices[i + 2] * 3;
        const ax = positions[a] - ox;
        const ay = positions[a + 1] - oy;
        const az = positions[a + 2] - oz;
        const bx = positions[b] - ox;
        const by = positions[b + 1] - oy;
        const bz = positions[b + 2] - oz;
        const cx = positions[c] - ox;
        const cy = positions[c + 1] - oy;
        const cz = positions[c + 2] - oz;
        volume +=
            (ax * (by * cz - bz * cy) +
                ay * (bz * cx - bx * cz) +
                az * (bx * cy - by * cx)) /
            6;
        const ux = bx - ax;
        const uy = by - ay;
        const uz = bz - az;
        const vx = cx - ax;
        const vy = cy - ay;
        const vz = cz - az;
        area +=
            Math.hypot(
                uy * vz - uz * vy,
                uz * vx - ux * vz,
                ux * vy - uy * vx,
            ) / 2;
    }
    return area > 0 ? (4 * Math.abs(volume)) / area : 0;
}

/**
 * Marks vertices where two colours meet at one position, such as the rings on
 * a log's end or a painted stripe, so their outlines stay as authored.
 */
function lockColourEdges(source: BufferGeometry, positions: Float32Array) {
    const colour = source.attributes.color;
    const count = source.attributes.position.count;
    const locked = new Uint8Array(count);
    if (!colour) return locked;
    const first = new Map<string, number>();
    const twins = new Int32Array(count).fill(-1);
    for (let vertex = 0; vertex < count; vertex++) {
        const key = `${positions[vertex * 3]},${positions[vertex * 3 + 1]},${positions[vertex * 3 + 2]}`;
        const at = first.get(key);
        if (at === undefined) {
            first.set(key, vertex);
            continue;
        }
        twins[vertex] = at;
        for (let channel = 0; channel < 3; channel++) {
            if (
                Math.abs(
                    colour.getComponent(vertex, channel) -
                        colour.getComponent(at, channel),
                ) > colourEdgeStep
            ) {
                locked[vertex] = 1;
                locked[at] = 1;
                break;
            }
        }
    }
    // Every twin of a marked position is marked.
    for (let vertex = 0; vertex < count; vertex++)
        if (twins[vertex] !== -1 && locked[twins[vertex]]) locked[vertex] = 1;
    return locked;
}
