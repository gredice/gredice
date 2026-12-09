import type { BufferGeometry } from 'three';

export type Point3 = [number, number, number];
type Point2 = [number, number];
export type Triangle3 = [Point3, Point3, Point3];
type Polygon = Point2[];

// Tile dimensions are in metres. Only absorb float32 transform roundoff.
const faceEpsilon = 1e-6;
export const faceKey = (value: number) => Math.round(value / faceEpsilon);

export function readTriangle(
    geometry: BufferGeometry,
    offset: number,
): Triangle3 {
    const positions = geometry.getAttribute('position');
    const point = (corner: number): Point3 => {
        const i = geometry.index?.getX(offset + corner) ?? offset + corner;
        return [positions.getX(i), positions.getY(i), positions.getZ(i)];
    };
    return [point(0), point(1), point(2)];
}

function side(a: Point2, b: Point2, p: Point2) {
    return (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
}

function area(p: Polygon) {
    let sum = 0;
    for (let i = 1; i + 1 < p.length; i++) sum += side(p[0], p[i], p[i + 1]);
    return Math.abs(sum);
}

function halfPlane(polygon: Polygon, a: Point2, b: Point2, inside: boolean) {
    const result: Polygon = [];
    let previous = polygon[polygon.length - 1];
    let d0 = side(a, b, previous);
    for (const point of polygon) {
        const d1 = side(a, b, point);
        if (Math.sign(d0) * Math.sign(d1) < 0) {
            const t = d0 / (d0 - d1);
            result.push([
                previous[0] + t * (point[0] - previous[0]),
                previous[1] + t * (point[1] - previous[1]),
            ]);
        }
        if (inside ? d1 >= 0 : d1 <= 0) result.push(point);
        previous = point;
        d0 = d1;
    }
    return result;
}

// Subtract a CCW triangle. Each discarded interior portion passes to the
// next edge. The disjoint exterior polygons are what the next blocker tests.
function subtract(subject: Polygon, blocker: Polygon) {
    const remaining: Polygon[] = [];
    if (
        blocker.some((a, i) =>
            subject.every((p) => side(a, blocker[(i + 1) % 3], p) <= 0),
        )
    )
        return [subject];
    let inside = subject;
    for (let i = 0; i < 3 && inside.length >= 3; i++) {
        const a = blocker[i],
            b = blocker[(i + 1) % 3];
        const outside = halfPlane(inside, a, b, false);
        if (area(outside) > 1e-12) remaining.push(outside);
        inside = halfPlane(inside, a, b, true);
    }
    return remaining;
}

/** Project along the largest normal component. Opposite windings use the same
 * plane and coordinates, including when two sloped faces meet. */
export function blockBoundaryFace(triangle: Triangle3) {
    const [a, b, c] = triangle;
    const bx = b[0] - a[0],
        by = b[1] - a[1],
        bz = b[2] - a[2];
    const cx = c[0] - a[0],
        cy = c[1] - a[1],
        cz = c[2] - a[2];
    const nx = by * cz - cy * bz;
    const ny = bz * cx - cz * bx;
    const nz = bx * cy - cx * by;
    const ax = Math.abs(nx),
        ay = Math.abs(ny),
        az = Math.abs(nz);
    const largest = Math.max(ax, ay, az);
    if (!Number.isFinite(largest) || largest < 1e-12) return;
    // Keep ties on the first axis so opposite faces share exactly one plane.
    const axis = ax === largest ? 0 : ay === largest ? 1 : 2;
    const u = (axis + 1) % 3,
        v = (axis + 2) % 3;
    const cross = [nx, ny, nz];
    const du = -cross[u] / cross[axis],
        dv = -cross[v] / cross[axis];
    const height = a[axis] - du * a[u] - dv * a[v];
    const polygon: [Point2, Point2, Point2] = [
        [a[u], a[v]],
        [b[u], b[v]],
        [c[u], c[v]],
    ];
    const positive = cross[axis] > 0;
    if (!positive) polygon.reverse();
    return {
        axis,
        plane: `${axis}:${faceKey(du)}:${faceKey(dv)}:${faceKey(height)}`,
        positive,
        polygon,
        bins: bins(polygon),
    };
}

function bins([a, b, c]: [Point2, Point2, Point2]) {
    const keys: string[] = [];
    const minX = Math.floor(Math.min(a[0], b[0], c[0]) + 0.5);
    const maxX = Math.ceil(Math.max(a[0], b[0], c[0]) + 0.5);
    const minY = Math.floor(Math.min(a[1], b[1], c[1]) + 0.5);
    const maxY = Math.ceil(Math.max(a[1], b[1], c[1]) + 0.5);
    for (let i = minX; i < maxX; i++) {
        for (let j = minY; j < maxY; j++) keys.push(`${i}:${j}`);
    }
    return keys;
}

export type BlockFaceCoverage = ReadonlyMap<string, readonly Polygon[]>;

export type BlockBoundaryFace = NonNullable<
    ReturnType<typeof blockBoundaryFace>
>;

export function indexBlockFaces(
    faces: Iterable<BlockBoundaryFace>,
): BlockFaceCoverage {
    const index = new Map<string, Polygon[]>();
    for (const face of faces) {
        for (const bin of face.bins) {
            const key = `${face.plane}/${face.positive}/${bin}`;
            const list = index.get(key);
            if (list) list.push(face.polygon);
            else index.set(key, [face.polygon]);
        }
    }
    return index;
}

type BlockerGroups = readonly (readonly Polygon[])[];
const noBlockers: BlockerGroups = [];
const neighborhoodBlockers = new WeakMap<
    readonly BlockFaceCoverage[],
    Map<string, BlockerGroups>
>();
const faceVisibility = new WeakMap<
    BlockBoundaryFace,
    { groups: BlockerGroups; hidden: boolean }
>();

function blockersInBin(
    neighbors: readonly BlockFaceCoverage[],
    byKey: Map<string, BlockerGroups>,
    key: string,
) {
    const cached = byKey.get(key);
    if (cached) return cached;
    let groups: (readonly Polygon[])[] | undefined;
    for (const index of neighbors) {
        const group = index.get(key);
        if (!group?.length) continue;
        groups ??= [];
        groups.push(group);
    }
    const result = groups ?? noBlockers;
    byKey.set(key, result);
    return result;
}

function hasFullCoverage(polygon: Polygon, groups: BlockerGroups) {
    const seen = new Set<Polygon>();
    let remaining = [polygon];
    for (const group of groups)
        for (const blocker of group) {
            if (seen.has(blocker)) continue;
            seen.add(blocker);
            remaining = remaining.flatMap((piece) => subtract(piece, blocker));
            if (!remaining.length) return true;
        }
    return false;
}

export function isBlockFaceHidden(
    face: BlockBoundaryFace,
    neighbors: readonly BlockFaceCoverage[],
) {
    if (!neighbors.length) return false;
    // A snapshot and its coverage maps stay immutable while other packets
    // register or retire their own snapshots.
    let byKey = neighborhoodBlockers.get(neighbors);
    if (!byKey) {
        byKey = new Map();
        neighborhoodBlockers.set(neighbors, byKey);
    }
    const prefix = `${face.plane}/${!face.positive}/`;
    let groups: BlockerGroups;
    if (face.bins.length === 1) {
        groups = blockersInBin(neighbors, byKey, prefix + face.bins[0]);
    } else {
        const all: (readonly Polygon[])[] = [];
        for (const bin of face.bins)
            for (const group of blockersInBin(neighbors, byKey, prefix + bin))
                all.push(group);
        groups = all;
    }
    if (!groups.length) {
        faceVisibility.delete(face);
        return false;
    }
    // Registering a new chunk changes the neighborhood snapshot. An unchanged
    // set of actual blocker lists can still reuse the earlier clipping result.
    const cached = faceVisibility.get(face);
    if (
        cached &&
        (cached.groups === groups ||
            (cached.groups.length === groups.length &&
                groups.every((group, i) => group === cached.groups[i])))
    )
        return cached.hidden;
    const hidden = hasFullCoverage(face.polygon, groups);
    faceVisibility.set(face, { groups, hidden });
    return hidden;
}
