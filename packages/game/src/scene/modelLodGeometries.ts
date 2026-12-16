import {
    BufferAttribute,
    BufferGeometry,
    type InterleavedBufferAttribute,
    StaticDrawUsage,
} from 'three';
import {
    getModelLodProfile,
    getModelLodRadius,
    getProceduralModelLod,
} from './modelLod/modelLod';
import { resolveModelLodBudget } from './modelLod/modelLodProfiles';
import {
    type ModelLodIndex,
    type ModelLodTopology,
    minTriangleCount,
} from './modelLodTopology';
import { requestModelLodTopology } from './modelLodWorker';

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

function applyTopology(
    source: BufferGeometry,
    [medium, far]: ModelLodTopology,
): ModelLodGeometries {
    function level(data: ModelLodIndex, tier: 1 | 2) {
        const geometry = new BufferGeometry();
        // Keep the exact source buffers, including interleaved attributes.
        // Only the reduced indices came back from the worker.
        for (const [name, attribute] of Object.entries(source.attributes))
            geometry.setAttribute(name, attribute);
        let offset = 0;
        for (const [i, count] of data.counts.entries()) {
            geometry.addGroup(offset, count, source.groups[i].materialIndex);
            offset += count;
        }
        geometry.setIndex(new BufferAttribute(data.index, 1));
        geometry.boundingBox = source.boundingBox?.clone() ?? null;
        geometry.boundingSphere = source.boundingSphere?.clone() ?? null;
        generatedLevels.set(geometry, tier);
        return geometry;
    }
    const mid = medium ? level(medium, 1) : source;
    return [source, mid, far ? level(far, 2) : mid];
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
    // Known leaf patterns need only a linear index rewrite. They share the
    // same buffers, ownership and fade path as worker-generated levels.
    const procedural = getProceduralModelLod(source);
    if (procedural) {
        levels = applyTopology(source, procedural());
        const result = Promise.resolve(levels);
        geometryCache.set(source, result);
        return result;
    }
    // Serialize across scenes. Only one copied primitive is in flight, and
    // a source disposed in the queue is never packed. Construction of Three
    // objects stays on the owning thread after the index data arrives.
    const ready = idleQueue.then(async () => {
        if (disposed) return;
        await nextIdleSlot();
        if (disposed) return;
        const profile = getModelLodProfile(source);
        const radius = getModelLodRadius(source);
        const topology = await requestModelLodTopology(
            source,
            profile && radius
                ? resolveModelLodBudget(profile, radius)
                : undefined,
        );
        if (!disposed && topology) levels = applyTopology(source, topology);
    });
    // Unsupported or malformed meshes keep their authored detail.
    idleQueue = ready.catch(() => {});
    const result = idleQueue.then(() => levels);
    geometryCache.set(source, result);
    return result;
}
