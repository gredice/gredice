import type { CompiledChunkSource } from './useCompiledChunk';

export const smallTerrainEditPlacementLimit = 8;
export const smallTerrainEditTriangleLimit = 4096;

type Triple = readonly [number, number, number];
type Instances = CompiledChunkSource['instances'];

function sameTriple(left: Triple, right: Triple) {
    return (
        left === right ||
        (left[0] === right[0] && left[1] === right[1] && left[2] === right[2])
    );
}

function sameSource(
    previous: CompiledChunkSource,
    current: CompiledChunkSource,
) {
    return (
        previous.geometry === current.geometry &&
        sameTriple(
            previous.localTransform.position,
            current.localTransform.position,
        ) &&
        sameTriple(
            previous.localTransform.rotation,
            current.localTransform.rotation,
        ) &&
        (previous.scale === current.scale ||
            (Array.isArray(previous.scale) &&
                Array.isArray(current.scale) &&
                sameTriple(previous.scale, current.scale)))
    );
}

function addPlacements(
    placements: Map<string, Map<number, number>>,
    instances: Instances,
    delta: number,
) {
    for (const { position, rotation } of instances) {
        const key = position.join(',');
        let rotations = placements.get(key);
        if (!rotations) {
            rotations = new Map();
            placements.set(key, rotations);
        }
        rotations.set(rotation, (rotations.get(rotation) ?? 0) + delta);
    }
}

function countChangedPlacements(previous: Instances, current: Instances) {
    if (previous === current) return 0;
    const placements = new Map<string, Map<number, number>>();
    addPlacements(placements, previous, -1);
    addPlacements(placements, current, 1);
    let changed = 0;
    for (const rotations of placements.values()) {
        let added = 0;
        let removed = 0;
        for (const delta of rotations.values()) {
            if (delta > 0) added += delta;
            else removed -= delta;
        }
        // A rotation at the same position is one edit. Separate removals and
        // insertions are counted independently, including duplicate placements.
        changed += Math.max(added, removed);
    }
    return changed;
}

/** A small placement-only edit where synchronous surface work remains bounded. */
export function isSmallTerrainEdit(
    previous: readonly CompiledChunkSource[] | undefined,
    current: readonly CompiledChunkSource[],
) {
    if (!previous || previous === current || previous.length !== current.length)
        return false;

    let previousTriangles = 0;
    let currentTriangles = 0;
    let changed = 0;
    for (let index = 0; index < current.length; index++) {
        const before = previous[index];
        const after = current[index];
        if (!sameSource(before, after)) return false;

        const geometry = after.geometry;
        const triangleCount = Math.ceil(
            (geometry.index?.count ??
                geometry.getAttribute('position')?.count ??
                0) / 3,
        );
        if (!triangleCount) return false;
        previousTriangles += triangleCount * before.instances.length;
        currentTriangles += triangleCount * after.instances.length;
        if (
            previousTriangles > smallTerrainEditTriangleLimit ||
            currentTriangles > smallTerrainEditTriangleLimit
        )
            return false;

        changed += countChangedPlacements(before.instances, after.instances);
        if (changed > smallTerrainEditPlacementLimit) return false;
    }
    return changed > 0;
}
