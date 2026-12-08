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
    const cross = [0, 1, 2].map((axis) => {
        const u = (axis + 1) % 3,
            v = (axis + 2) % 3;
        return (b[u] - a[u]) * (c[v] - a[v]) - (c[u] - a[u]) * (b[v] - a[v]);
    });
    const largest = Math.max(...cross.map(Math.abs));
    if (!Number.isFinite(largest) || largest < 1e-12) return;
    const axis = cross.findIndex((n) => Math.abs(n) === largest);
    const u = (axis + 1) % 3,
        v = (axis + 2) % 3;
    const du = -cross[u] / cross[axis],
        dv = -cross[v] / cross[axis];
    const height = a[axis] - du * a[u] - dv * a[v];
    const polygon = triangle.map((p): Point2 => [p[u], p[v]]);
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

function bins(polygon: Polygon) {
    const keys: string[] = [];
    const x = polygon.map((p) => p[0]),
        y = polygon.map((p) => p[1]);
    for (
        let i = Math.floor(Math.min(...x) + 0.5);
        i < Math.ceil(Math.max(...x) + 0.5);
        i++
    ) {
        for (
            let j = Math.floor(Math.min(...y) + 0.5);
            j < Math.ceil(Math.max(...y) + 0.5);
            j++
        )
            keys.push(`${i}:${j}`);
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

const faceVisibility = new WeakMap<
    BlockBoundaryFace,
    { groups: readonly (readonly Polygon[])[]; hidden: boolean }
>();

function hasFullCoverage(
    polygon: Polygon,
    groups: readonly (readonly Polygon[])[],
) {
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
    const groups: (readonly Polygon[])[] = [];
    for (const bin of face.bins) {
        const key = `${face.plane}/${!face.positive}/${bin}`;
        for (const index of neighbors) {
            const group = index.get(key);
            if (group?.length) groups.push(group);
        }
    }
    if (!groups.length) {
        faceVisibility.delete(face);
        return false;
    }
    // Registering a new chunk changes the neighborhood snapshot. An unchanged
    // set of actual blocker lists can still reuse the earlier clipping result.
    const cached = faceVisibility.get(face);
    if (
        cached?.groups.length === groups.length &&
        groups.every((group, i) => group === cached.groups[i])
    )
        return cached.hidden;
    const hidden = hasFullCoverage(face.polygon, groups);
    faceVisibility.set(face, { groups, hidden });
    return hidden;
}
