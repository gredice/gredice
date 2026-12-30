import type * as THREE from 'three';

/** Directions a part's outline is sampled in, spread evenly over a sphere. */
const SUPPORT_DIRECTIONS = 512;
/** A part with no more vertices than this is measured on all of them. */
const SMALL_PART_VERTICES = 96;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

const supportPoints = new WeakMap<THREE.BufferGeometry, Float32Array>();

/**
 * The few vertices of a part that can be its lowest, highest or outermost
 * point however it is turned: the farthest one in each of many directions,
 * or all of them where the part is small. Resting a part on the soil only
 * needs these, not the whole mesh. The result is cached per geometry.
 */
export function getPlantPartSupportPoints(geometry: THREE.BufferGeometry) {
    const cached = supportPoints.get(geometry);
    if (cached) {
        return cached;
    }

    const position = geometry.getAttribute('position');
    const chosen = new Set<number>();
    const sampled = position.count > SMALL_PART_VERTICES;
    for (let index = 0; !sampled && index < position.count; index += 1) {
        chosen.add(index);
    }
    for (let step = 0; sampled && step < SUPPORT_DIRECTIONS; step += 1) {
        const y = 1 - (2 * (step + 0.5)) / SUPPORT_DIRECTIONS;
        const ring = Math.sqrt(1 - y * y);
        const x = Math.cos(GOLDEN_ANGLE * step) * ring;
        const z = Math.sin(GOLDEN_ANGLE * step) * ring;
        let farthest = -1;
        let reach = Number.NEGATIVE_INFINITY;
        for (let index = 0; index < position.count; index += 1) {
            const along =
                position.getX(index) * x +
                position.getY(index) * y +
                position.getZ(index) * z;
            if (along > reach) {
                reach = along;
                farthest = index;
            }
        }
        if (farthest >= 0) {
            chosen.add(farthest);
        }
    }

    const points = new Float32Array(chosen.size * 3);
    let offset = 0;
    for (const index of chosen) {
        points[offset] = position.getX(index);
        points[offset + 1] = position.getY(index);
        points[offset + 2] = position.getZ(index);
        offset += 3;
    }
    supportPoints.set(geometry, points);
    return points;
}

/** Where a placed part lies, in the space `matrix` places it in. */
export interface PlantPartExtent {
    /** Height of its lowest point. */
    bottom: number;
    /** Distance of its outermost point from the vertical axis. */
    reach: number;
    /** Height of its highest point. */
    top: number;
}

/**
 * Measures a part from its support points once `matrix` has placed it.
 * `growth` scales the part around its own origin first, as the renderer
 * does for produce.
 */
export function measurePlantPartExtent(
    points: Float32Array,
    matrix: THREE.Matrix4,
    growth = 1,
): PlantPartExtent {
    const e = matrix.elements;
    const originX = e[12] ?? 0;
    const originY = e[13] ?? 0;
    const originZ = e[14] ?? 0;
    if (points.length === 0) {
        return {
            bottom: originY,
            reach: Math.hypot(originX, originZ),
            top: originY,
        };
    }

    let bottom = Number.POSITIVE_INFINITY;
    let top = Number.NEGATIVE_INFINITY;
    let reach = 0;
    for (let offset = 0; offset < points.length; offset += 3) {
        const x = (points[offset] ?? 0) * growth;
        const y = (points[offset + 1] ?? 0) * growth;
        const z = (points[offset + 2] ?? 0) * growth;
        const placedX =
            (e[0] ?? 0) * x + (e[4] ?? 0) * y + (e[8] ?? 0) * z + originX;
        const placedY =
            (e[1] ?? 0) * x + (e[5] ?? 0) * y + (e[9] ?? 0) * z + originY;
        const placedZ =
            (e[2] ?? 0) * x + (e[6] ?? 0) * y + (e[10] ?? 0) * z + originZ;
        bottom = Math.min(bottom, placedY);
        top = Math.max(top, placedY);
        reach = Math.max(reach, Math.hypot(placedX, placedZ));
    }
    return { bottom, reach, top };
}
