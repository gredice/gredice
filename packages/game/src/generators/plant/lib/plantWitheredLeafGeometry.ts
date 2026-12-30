import * as THREE from 'three';
import {
    createWitheredMidrib,
    smoothstep,
    type WitheredLeafShape,
} from './witheredLeafShape';

/** Share of the leaf size an instance keeps across the leaf (x). */
const LEAF_INSTANCE_WIDTH_SCALE = 0.64;
/** Waves along each dry rim, from the base to the tip. */
const RIPPLES = 2.8;

type LeafPositions = THREE.BufferAttribute | THREE.InterleavedBufferAttribute;

/** One blade or leaflet: its vertices and the straight midrib it grew along. */
interface LeafBlade {
    base: THREE.Vector3;
    first: number;
    last: number;
    tip: THREE.Vector3;
}

/** A vertex in on-screen proportions, before an instance narrows the leaf. */
function readVertex(
    position: LeafPositions,
    index: number,
    target = new THREE.Vector3(),
) {
    target.fromBufferAttribute(position, index);
    target.x *= LEAF_INSTANCE_WIDTH_SCALE;
    return target;
}

/**
 * Dries one blade in place. Along a straight midrib `direction` with the sky
 * on the `up` side, the cross-section rolls up toward the sky and twists,
 * and the midrib droops the other way. What lies behind the base stays put.
 */
function witherBlade(
    position: LeafPositions,
    { base, first, last, tip }: LeafBlade,
    shape: WitheredLeafShape,
) {
    const direction = tip.clone().sub(base);
    const length = Math.max(direction.length(), 0.001);
    direction.normalize();
    const side = new THREE.Vector3(direction.y, -direction.x, 0).normalize();
    const up = direction.clone().cross(side);
    const vertex = new THREE.Vector3();

    let halfWidth = 0.001;
    for (let index = first; index <= last; index += 1) {
        const across = readVertex(position, index, vertex).sub(base).dot(side);
        halfWidth = Math.max(halfWidth, Math.abs(across) * shape.width);
    }

    const midribAt = createWitheredMidrib(shape, length);
    for (let index = first; index <= last; index += 1) {
        readVertex(position, index, vertex).sub(base);
        const along = vertex.dot(direction);
        const across = vertex.dot(side) * shape.width;
        const t = Math.max(0, along / length);
        const rim = across / halfWidth;
        // The midrib keeps the blade in shape; the rims ripple out of step.
        const ripple =
            shape.crumple *
            length *
            (0.25 + rim * rim) *
            Math.sin(t * RIPPLES * Math.PI * 2 + rim * 2.4);
        const rise = vertex.dot(up) * shape.thickness - ripple;

        // Roll the cross-section up around the midrib, one rim further.
        const curl =
            shape.curl *
            (1 + shape.lopsided * rim) *
            (0.55 + 0.45 * smoothstep(t, 0, 0.6));
        const rollRadius = halfWidth / curl;
        const angle = across / rollRadius;
        const radius = Math.max(rollRadius - rise, rollRadius * 0.2);
        const rolledAcross = radius * Math.sin(angle);
        const rolledRise = rollRadius - radius * Math.cos(angle);

        const turn = shape.twist * t;
        const turnedAcross =
            rolledAcross * Math.cos(turn) + rolledRise * Math.sin(turn);
        const turnedRise =
            rolledRise * Math.cos(turn) - rolledAcross * Math.sin(turn);
        const midrib = midribAt(t);
        vertex
            .copy(base)
            .addScaledVector(
                direction,
                Math.min(along, 0) +
                    midrib.along +
                    turnedRise * Math.sin(midrib.angle),
            )
            .addScaledVector(side, turnedAcross)
            .addScaledVector(
                up,
                turnedRise * Math.cos(midrib.angle) - midrib.drop,
            );
        position.setXYZ(
            index,
            vertex.x / LEAF_INSTANCE_WIDTH_SCALE,
            vertex.y,
            vertex.z,
        );
    }
}

/**
 * The blades of a leaf. It is a row of closed lenses of equal size, one per
 * blade or leaflet, each listed from its base to its tip.
 */
function getBlades(position: LeafPositions, lensCount: number) {
    const size = position.count / lensCount;
    return Array.from({ length: lensCount }, (_, lens): LeafBlade => {
        const first = lens * size;
        const last = first + size - 1;
        return {
            // A single blade starts a little behind its node, the origin.
            base:
                lensCount === 1
                    ? new THREE.Vector3()
                    : readVertex(position, first),
            first,
            last,
            tip: readVertex(position, last),
        };
    });
}

/**
 * Dries a living leaf out (`witheredLeafShape.ts`). Only vertices move, so
 * the leaf keeps its outline, its node and the stalk its leaflets sit on,
 * and its closed lenses stay closed. `lensCount` is how many of them the
 * leaf has.
 */
export function createWitheredLeafGeometry(
    source: THREE.BufferGeometry,
    shape: WitheredLeafShape,
    lensCount: number,
) {
    const geometry = source.clone();
    const position = geometry.getAttribute('position');
    for (const blade of getBlades(position, lensCount)) {
        witherBlade(position, blade, shape);
    }
    position.needsUpdate = true;
    geometry.computeVertexNormals();
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    return geometry;
}
