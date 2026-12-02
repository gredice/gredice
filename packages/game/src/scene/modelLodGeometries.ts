import {
    BufferAttribute,
    BufferGeometry,
    type InterleavedBufferAttribute,
    StaticDrawUsage,
} from 'three';

export type ModelLodGeometries = readonly [
    BufferGeometry,
    BufferGeometry,
    BufferGeometry,
];

// A requested tier can reuse its predecessor when simplification saves too little.
const generatedLevels = new WeakMap<BufferGeometry, 1 | 2>();
export function getRenderedModelLodLevel(geometry: BufferGeometry) {
    return generatedLevels.get(geometry) ?? 0;
}

type Simplifier = typeof import('meshoptimizer/simplifier').MeshoptSimplifier;

const minTriangleCount = 60;
const geometryCache = new WeakMap<
    BufferGeometry,
    Promise<ModelLodGeometries>
>();
let idleQueue = Promise.resolve();

function isStaticAttribute(
    attribute: BufferAttribute | InterleavedBufferAttribute,
) {
    return (
        ('data' in attribute ? attribute.data.usage : attribute.usage) ===
        StaticDrawUsage
    );
}

export function canGenerateModelLod(source: BufferGeometry) {
    const position = source.attributes.position;
    const count = source.index?.count ?? position?.count ?? 0;
    return (
        position?.itemSize === 3 &&
        count >= minTriangleCount * 3 &&
        count % 3 === 0 &&
        source.drawRange.start === 0 &&
        source.drawRange.count >= count &&
        !('isInstancedBufferGeometry' in source) &&
        !source.attributes.skinIndex &&
        Object.keys(source.morphAttributes).length === 0 &&
        (!source.index || isStaticAttribute(source.index)) &&
        Object.values(source.attributes).every(isStaticAttribute)
    );
}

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

function simplifyGeometry(
    source: BufferGeometry,
    simplifier: Simplifier,
): ModelLodGeometries {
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
            return [source, source, source];
        end += group.count;
    }
    if (end !== indices.length) return [source, source, source];

    function reduce(ratio: number, error: number, previous: BufferGeometry) {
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
        if (!count || count > 0.9 * (previous.index?.count ?? indices.length))
            return previous;

        const geometry = new BufferGeometry();
        // All tiers reference the same immutable attribute buffers. Only the
        // topology changes, preserving normals, palette UVs and vertex colours.
        for (const [name, attribute] of Object.entries(source.attributes))
            geometry.setAttribute(name, attribute);
        const index =
            source.attributes.position.count <= 65535
                ? new Uint16Array(count)
                : new Uint32Array(count);
        let offset = 0;
        for (const [i, group] of reduced.entries()) {
            index.set(group, offset);
            if (source.groups.length)
                geometry.addGroup(
                    offset,
                    group.length,
                    source.groups[i].materialIndex,
                );
            offset += group.length;
        }
        geometry.setIndex(new BufferAttribute(index, 1));
        geometry.boundingBox = source.boundingBox?.clone() ?? null;
        geometry.boundingSphere = source.boundingSphere?.clone() ?? null;
        return geometry;
    }
    const medium = reduce(0.55, 0.015, source);
    const far = reduce(0.24, 0.045, medium);
    if (medium !== source) generatedLevels.set(medium, 1);
    if (far !== medium) generatedLevels.set(far, 2);
    return [source, medium, far];
}

function nextIdleSlot() {
    return new Promise<void>((resolve) => {
        if (typeof window !== 'undefined' && window.requestIdleCallback) {
            window.requestIdleCallback(() => resolve(), { timeout: 500 });
        } else {
            setTimeout(resolve, 0);
        }
    });
}

/** Request once per shared source. Render the source until the promise settles. */
export function getModelLodGeometries(
    source: BufferGeometry,
): Promise<ModelLodGeometries> {
    const cached = geometryCache.get(source);
    if (cached) return cached;
    let levels: ModelLodGeometries = [source, source, source];
    if (!canGenerateModelLod(source)) return Promise.resolve(levels);
    let disposed = false;
    function disposeLevels() {
        disposed = true;
        source.removeEventListener('dispose', disposeLevels);
        geometryCache.delete(source);
        for (const level of new Set(levels)) {
            if (level !== source) level.dispose();
        }
    }
    source.addEventListener('dispose', disposeLevels);
    // One primitive per idle slot across the whole garden. Initial loading and
    // animation frames never wait for the WASM module or for simplification.
    const ready = idleQueue.then(async () => {
        if (disposed) return;
        const { MeshoptSimplifier } = await import('meshoptimizer/simplifier');
        if (!MeshoptSimplifier.supported) return;
        await MeshoptSimplifier.ready;
        await nextIdleSlot();
        if (!disposed) levels = simplifyGeometry(source, MeshoptSimplifier);
    });
    // Keep the authored model on unsupported geometry or a failed module load.
    idleQueue = ready.catch(() => {});
    const result = idleQueue.then(() => levels);
    geometryCache.set(source, result);
    return result;
}
