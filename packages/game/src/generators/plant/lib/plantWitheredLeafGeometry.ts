import * as THREE from 'three';
import { TessellateModifier } from 'three/examples/jsm/modifiers/TessellateModifier.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
    createWitheredMidrib,
    smoothstep,
    type WitheredLeafShape,
} from './witheredLeafShape';

/** Share of the leaf size an instance keeps across the leaf (x). */
const LEAF_INSTANCE_WIDTH_SCALE = 0.64;
/** Waves along each dry rim, from the base to the tip. */
const RIPPLES = 2.8;
/** Longest edge of a flat leaf once it is split up so it can roll. */
const FLAT_LEAF_EDGE_LENGTH = 0.42;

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
 * The blades of a chunky leaf. It is a row of closed lenses of equal size,
 * one per blade or leaflet, each listed from its base to its tip.
 */
function getChunkyBlades(position: LeafPositions, lensCount: number) {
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

/** A flat leaf dries as one sheet, leaflets and all. */
function getFlatBlade(position: LeafPositions): LeafBlade {
    let height = 0;
    for (let index = 0; index < position.count; index += 1) {
        height = Math.max(height, position.getY(index));
    }
    return {
        base: new THREE.Vector3(),
        first: 0,
        last: position.count - 1,
        tip: new THREE.Vector3(0, height, 0),
    };
}

/**
 * A flat leaf is an outline with no vertices inside, so rolling it would
 * only move a few corners. Split it up first.
 */
function splitFlatLeaf(source: THREE.BufferGeometry) {
    const outline = new THREE.BufferGeometry();
    outline.setAttribute('position', source.getAttribute('position').clone());
    outline.setIndex(source.index ? source.index.clone() : null);
    const split = new TessellateModifier(FLAT_LEAF_EDGE_LENGTH, 4).modify(
        outline,
    );
    outline.dispose();
    const merged = mergeVertices(split);
    split.dispose();
    return merged;
}

/**
 * Dries a living leaf out (`witheredLeafShape.ts`). Only vertices move, so
 * the leaf keeps its outline, its node and the stalk its leaflets sit on,
 * and closed chunky leaves stay closed. `lensCount` is the number of closed
 * lenses in a chunky leaf, and undefined for a flat one.
 */
export function createWitheredLeafGeometry(
    source: THREE.BufferGeometry,
    shape: WitheredLeafShape,
    lensCount: number | undefined,
) {
    const geometry =
        lensCount === undefined ? splitFlatLeaf(source) : source.clone();
    const position = geometry.getAttribute('position');
    const blades =
        lensCount === undefined
            ? [getFlatBlade(position)]
            : getChunkyBlades(position, lensCount);
    for (const blade of blades) {
        witherBlade(position, blade, shape);
    }
    position.needsUpdate = true;
    geometry.computeVertexNormals();
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    return geometry;
}
