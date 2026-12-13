import {
    BufferAttribute,
    type BufferGeometry,
    type InterleavedBufferAttribute,
} from 'three';
import type { PackedMeshGeometry } from './compiler/meshBuffers';

type Simplifier = typeof import('meshoptimizer/simplifier').MeshoptSimplifier;

export const minTriangleCount = 60;
export type ModelLodSource = {
    geometry: PackedMeshGeometry;
    groups: BufferGeometry['groups'];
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

    function reduce(ratio: number, error: number, previousCount: number) {
        const reduced = groups.map(({ start, count }) => {
            const group = indices.subarray(start, start + count);
            if (count < minTriangleCount * 3) return group;
            const target = Math.floor((count / 3) * ratio) * 3;
            // Border vertices may join another material, mesh or animated part.
            if (appearance.weights.length === 0) {
                return simplifier.simplify(group, positions, 3, target, error, [
                    'LockBorder',
                    'Sparse',
                ])[0];
            }
            return simplifier.simplifyWithAttributes(
                group,
                positions,
                3,
                appearance.values,
                appearance.weights.length,
                appearance.weights,
                null,
                target,
                error,
                ['LockBorder', 'Sparse'],
            )[0];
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
    const medium = reduce(0.55, 0.015, indices.length);
    return [
        medium,
        reduce(0.24, 0.045, medium?.index.length ?? indices.length),
    ];
}
