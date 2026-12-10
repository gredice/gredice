import {
    BufferAttribute,
    BufferGeometry,
    Float16BufferAttribute,
    type Material,
    MeshStandardMaterial,
    RepeatWrapping,
    Texture,
} from 'three';
import { allocateLike } from '../scene/compiler/meshBuffers';
import {
    type BlockBoundaryFace,
    type BlockFaceCoverage,
    blockBoundaryFace,
    faceKey,
    isBlockFaceHidden,
    type Point3,
    readTriangle,
    type Triangle3,
} from './blockFaceCoverage';
import {
    type BlockStripMode,
    type BlockStripPlan,
    joinBlockStrips,
    planBlockStrips,
    type StripEdge,
    type ZeroAreaTriangle,
} from './greedyBlockStrips';

type UvMode = 'unused' | 'repeat' | 'continuous';
type Options = {
    uv?: UvMode;
    waterTop?: boolean;
    /** What the material does with zero-area triangles; `keep` by default. */
    strips?: BlockStripMode;
};
type Corners = [number, number, number, number];
type Rect = {
    x0: number;
    x1: number;
    y0: number;
    y1: number;
    corners: Corners;
    positive: boolean;
    // UV intercept and gradients along the two projected world axes.
    uvPlanes: number[];
    sourceOffsets: number[];
};

export function blockMaterialUvMode(material: Material): UvMode {
    if (!(material instanceof MeshStandardMaterial)) return 'continuous';
    const maps = Object.entries(material).filter(
        ([name, value]) =>
            name !== 'envMap' &&
            value instanceof Texture &&
            value.channel === 0,
    );
    if (!maps.length) return 'unused';
    return maps.every(
        ([, map]) =>
            map instanceof Texture &&
            map.wrapS === RepeatWrapping &&
            map.wrapT === RepeatWrapping &&
            map.matrixAutoUpdate &&
            map.rotation === 0 &&
            Number.isInteger(map.repeat.x) &&
            Number.isInteger(map.repeat.y),
    )
        ? 'repeat'
        : 'continuous';
}

// Merge edge-to-edge strips first, then join strips of equal width. The
// endpoints come from actual faces, so a hole or a partial row stays open.
function joinRects(rectangles: Rect[], alongX: boolean) {
    const ordered = rectangles.sort((a, b) =>
        alongX
            ? a.y0 - b.y0 || a.y1 - b.y1 || a.x0 - b.x0
            : a.x0 - b.x0 || a.x1 - b.x1 || a.y0 - b.y0,
    );
    const joined: Rect[] = [];
    for (const rect of ordered) {
        const last = joined.at(-1);
        const connected =
            last &&
            (alongX
                ? last.y0 === rect.y0 &&
                  last.y1 === rect.y1 &&
                  last.x1 >= rect.x0
                : last.x0 === rect.x0 &&
                  last.x1 === rect.x1 &&
                  last.y1 >= rect.y0);
        if (!connected) {
            joined.push(rect);
            continue;
        }
        if (alongX && rect.x1 > last.x1) {
            last.x1 = rect.x1;
            last.corners[1] = rect.corners[1];
            last.corners[2] = rect.corners[2];
        } else if (!alongX && rect.y1 > last.y1) {
            last.y1 = rect.y1;
            last.corners[2] = rect.corners[2];
            last.corners[3] = rect.corners[3];
        }
        last.sourceOffsets.push(...rect.sourceOffsets);
    }
    return joined;
}

function rectangleProjection(xs: number[], ys: number[], vertices: number[]) {
    const x = xs.map(faceKey),
        y = ys.map(faceKey);
    const x0 = Math.min(...x),
        x1 = Math.max(...x);
    const y0 = Math.min(...y),
        y1 = Math.max(...y);
    if (x0 === x1 || y0 === y1) return;
    const corners: Corners = [-1, -1, -1, -1];
    for (let i = 0; i < 3; i++) {
        if ((x[i] !== x0 && x[i] !== x1) || (y[i] !== y0 && y[i] !== y1))
            return;
        const corner = y[i] === y0 ? Number(x[i] === x1) : x[i] === x1 ? 2 : 3;
        if (corners[corner] >= 0) return;
        corners[corner] = vertices[i];
    }
    const bx = xs[1] - xs[0],
        by = ys[1] - ys[0],
        cx = xs[2] - xs[0],
        cy = ys[2] - ys[0];
    const determinant = bx * cy - cx * by;
    return {
        x0,
        x1,
        y0,
        y1,
        corners,
        bx,
        by,
        cx,
        cy,
        x: xs[0],
        y: ys[0],
        determinant,
    };
}

function difference(a: Point3, b: Point3): Point3 {
    return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}
function dot(a: Point3, b: Point3) {
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}
function canonicalDirection(edge: Point3) {
    const sign = Math.sign(edge.find((value) => faceKey(value) !== 0) ?? 1);
    const length = Math.hypot(...edge) * sign;
    return edge.map((value) => value / length);
}

function edgeKey(a: Point3, b: Point3) {
    const [from, to] = [a, b].map((point) => point.map(faceKey).join(','));
    return from < to ? `${from}|${to}` : `${to}|${from}`;
}

// Grid blocks (including ramps) project to rectangles along a world axis.
// An oblique authored rectangle can also use its own pair of orthogonal legs.
function projectFace(points: Triangle3, vertices: number[], axis: number) {
    const grid = rectangleProjection(
        points.map((p) => p[(axis + 1) % 3]),
        points.map((p) => p[(axis + 2) % 3]),
        vertices,
    );
    if (grid) return grid;
    for (let i = 0; i < 3; i++) {
        const a = difference(points[(i + 1) % 3], points[i]),
            b = difference(points[(i + 2) % 3], points[i]);
        if (Math.abs(dot(a, b)) > 1e-6 * Math.hypot(...a) * Math.hypot(...b))
            continue;
        const [u, v] = [canonicalDirection(a), canonicalDirection(b)].sort(
            (l, r) =>
                faceKey(l[0]) - faceKey(r[0]) ||
                faceKey(l[1]) - faceKey(r[1]) ||
                faceKey(l[2]) - faceKey(r[2]),
        );
        const project = (basis: number[]) =>
            points.map(
                (p) => p[0] * basis[0] + p[1] * basis[1] + p[2] * basis[2],
            );
        return rectangleProjection(project(u), project(v), vertices);
    }
}

function attributeComponent(
    attribute: BufferGeometry['attributes'][string],
    vertex: number,
    component: number,
) {
    // These accessors also decode Float16BufferAttribute.
    switch (component) {
        case 0:
            return attribute.getX(vertex);
        case 1:
            return attribute.getY(vertex);
        case 2:
            return attribute.getZ(vertex);
        default:
            return attribute.getW(vertex);
    }
}

/** The compiler produces immutable chunks. Discover candidates once and reuse
 * their surfaces when a neighboring material or chunk arrives or leaves. */
export function prepareBlockGeometry(
    source: BufferGeometry,
    options: Options = {},
) {
    const pos = source.getAttribute('position');
    const count = source.index?.count ?? pos?.count ?? 0;
    const boundaries = new Map<number, BlockBoundaryFace>();
    const groups = new Map<string, Rect[]>();
    const strips: BlockStripPlan = { never: [], open: [], quads: [] };
    const plan = { source, boundaries, groups, strips };
    if (
        !count ||
        source.groups.length ||
        source.drawRange.start ||
        source.drawRange.count < count ||
        Object.keys(source.morphAttributes).length
    )
        return plan;
    const attributes = Object.entries(source.attributes);
    if (
        attributes.some(
            ([, a]) =>
                !(a instanceof BufferAttribute) ||
                a.count !== pos.count ||
                a.itemSize > 4,
        )
    )
        return plan;
    const edges = options.waterTop
        ? source.getAttribute('waterFoamEdges')
        : undefined;
    const bankCorners = options.waterTop
        ? source.getAttribute('waterFoamCorners')
        : undefined;
    const halves = new Map<string, Rect>();
    const indexAt = (offset: number) => source.index?.getX(offset) ?? offset;
    const zeroArea: ZeroAreaTriangle[] = [];
    // The faces on each edge, for the strips that snow opens along it.
    const lifts = options.strips === 'lift';
    const faceEdges = new Map<string, number[]>();

    for (let offset = 0; offset < count; offset += 3) {
        const triangle = readTriangle(source, offset);
        const boundary = blockBoundaryFace(triangle);
        const vertices = [
            indexAt(offset),
            indexAt(offset + 1),
            indexAt(offset + 2),
        ];
        if (!boundary) {
            zeroArea.push({ offset, vertices });
            continue;
        }
        boundaries.set(offset, boundary);
        if (lifts)
            for (let i = 0; i < 3; i++) {
                const key = edgeKey(triangle[i], triangle[(i + 1) % 3]);
                const faces = faceEdges.get(key);
                if (faces) faces.push(offset);
                else faceEdges.set(key, [offset]);
            }
        const projection = projectFace(triangle, vertices, boundary.axis);
        if (!projection) continue;
        const { x0, x1, y0, y1, corners, determinant } = projection;
        const positive = determinant > 0;
        const signature = [Number(positive)];
        const uvPlanes: number[] = [];
        const [vertex, second, third] = vertices;
        const usesLocalCorner =
            bankCorners &&
            [0, 1, 2, 3].some((i) => bankCorners.getComponent(vertex, i) > 0.5);
        // The bank shader reads X only for an X bank, Z only for a Z bank,
        // and both at a bank corner. The other tile-local resets are invisible.
        const localX =
            usesLocalCorner || edges?.getX(vertex) || edges?.getY(vertex);
        const localZ =
            usesLocalCorner || edges?.getZ(vertex) || edges?.getW(vertex);
        // All interpolants, including height on a ramp, must describe the
        // same affine field on both triangles and across every erased edge.
        for (const [name, attr] of attributes) {
            for (let component = 0; component < attr.itemSize; component++) {
                if (name === 'uv' && options.uv === 'unused') continue;
                if (
                    options.waterTop &&
                    name === 'waterLocalPosition' &&
                    !(
                        (component === 0 && localX) ||
                        (component === 2 && localZ)
                    )
                )
                    continue;
                const va = attributeComponent(attr, vertex, component);
                const db = attributeComponent(attr, second, component) - va;
                const dc = attributeComponent(attr, third, component) - va;
                const du =
                    (db * projection.cy - dc * projection.by) / determinant;
                const dv =
                    (projection.bx * dc - projection.cx * db) / determinant;
                const origin = va - du * projection.x - dv * projection.y;
                let key = faceKey(origin);
                if (name === 'uv' && options.uv === 'repeat') {
                    // UV gradients are unchanged. Whole repeats may be unwrapped.
                    const period = faceKey(1);
                    key = ((key % period) + period) % period;
                    uvPlanes.push(origin, du, dv);
                }
                signature.push(faceKey(du), faceKey(dv), key);
            }
        }
        const plane = signature.join(',');
        const footprint = `${plane}:${x0},${y0},${x1},${y1}`;
        const missing = corners.indexOf(-1);
        // In cyclic corner order, opposite corners are two steps apart.
        const opposite = (missing + 2) % 4;
        const halfKey = `${footprint}/${opposite}`;
        const other = halves.get(halfKey);
        if (!other) {
            halves.set(`${footprint}/${missing}`, {
                x0,
                x1,
                y0,
                y1,
                corners,
                positive,
                uvPlanes,
                sourceOffsets: [offset],
            });
            continue;
        }
        halves.delete(halfKey);
        other.corners[opposite] = corners[opposite];
        other.sourceOffsets.push(offset);
        const group = groups.get(plane);
        if (group) group.push(other);
        else groups.set(plane, [other]);
    }
    plan.strips = planBlockStrips(source, zeroArea, options.strips ?? 'keep', {
        ignoreUv: options.uv === 'unused',
    });
    for (const strip of plan.strips.open)
        strip.faces = faceEdges.get(edgeKey(strip.a, strip.b)) ?? [];

    return plan;
}

type BlockGeometryPlan = ReturnType<typeof prepareBlockGeometry>;

export function hiddenBlockFaces(
    plan: BlockGeometryPlan,
    neighbors: readonly BlockFaceCoverage[],
) {
    const hidden = new Set<number>();
    if (neighbors.length)
        for (const [offset, face] of plan.boundaries) {
            if (isBlockFaceHidden(face, neighbors)) hidden.add(offset);
        }
    return hidden;
}

/** Reuse the worker's visibility and only revisit triangles whose opposing
 * plane and spatial bin were added or removed from the neighborhood. */
export function trackHiddenBlockFaces(
    plan: BlockGeometryPlan,
    baseline?: {
        neighbors: readonly BlockFaceCoverage[];
        hidden: ReadonlySet<number>;
    },
) {
    let previous = baseline?.neighbors;
    let hidden = baseline?.hidden;
    let offsetsByBin: Map<string, number[]> | undefined;
    return (neighbors: readonly BlockFaceCoverage[]) => {
        if (!previous || !hidden) {
            previous = neighbors;
            hidden = hiddenBlockFaces(plan, neighbors);
            return hidden;
        }
        const oldNeighbors = previous;
        if (oldNeighbors === neighbors) return hidden;
        const changed = [
            ...oldNeighbors.filter((coverage) => !neighbors.includes(coverage)),
            ...neighbors.filter((coverage) => !oldNeighbors.includes(coverage)),
        ];
        previous = neighbors;
        if (!changed.length) return hidden;
        if (!offsetsByBin) {
            offsetsByBin = new Map();
            for (const [offset, face] of plan.boundaries) {
                for (const bin of face.bins) {
                    const key = `${face.plane}/${!face.positive}/${bin}`;
                    const offsets = offsetsByBin.get(key);
                    if (offsets) offsets.push(offset);
                    else offsetsByBin.set(key, [offset]);
                }
            }
        }
        const affected = new Set<number>();
        for (const coverage of changed) {
            for (const key of coverage.keys()) {
                const offsets = offsetsByBin.get(key);
                if (offsets) for (const offset of offsets) affected.add(offset);
            }
        }
        let next: Set<number> | undefined;
        for (const offset of affected) {
            const face = plan.boundaries.get(offset);
            if (!face) continue;
            const blocked = isBlockFaceHidden(face, neighbors);
            if (blocked === hidden.has(offset)) continue;
            next ??= new Set(hidden);
            if (blocked) next.add(offset);
            else next.delete(offset);
        }
        if (next) hidden = next;
        return hidden;
    };
}

// Edges are tile edges in metres; this only absorbs float32 transform roundoff.
const stripEdgeTolerance = 1e-4;

type RectFrame = {
    origin: Point3;
    u: Point3;
    v: Point3;
    uu: number;
    uv: number;
    vv: number;
};

function rectFrame(
    position: BufferGeometry['attributes'][string],
    corners: Corners,
): RectFrame {
    const corner = (index: number): Point3 => [
        position.getX(index),
        position.getY(index),
        position.getZ(index),
    ];
    const origin = corner(corners[0]);
    const u = difference(corner(corners[1]), origin);
    const v = difference(corner(corners[3]), origin);
    return { origin, u, v, uu: dot(u, u), uv: dot(u, v), vv: dot(v, v) };
}

// Whether a point lies on a merged face: strictly inside it when `open`,
// else anywhere up to and on its outline.
function onRect(frame: RectFrame, point: Point3, open: boolean) {
    const { origin, u, v, uu, uv, vv } = frame;
    const d = difference(point, origin);
    const du = dot(d, u),
        dv = dot(d, v);
    const determinant = uu * vv - uv * uv;
    if (determinant <= 0) return false;
    const s = (du * vv - dv * uv) / determinant;
    const t = (dv * uu - du * uv) / determinant;
    const off = Math.hypot(
        d[0] - s * u[0] - t * v[0],
        d[1] - s * u[1] - t * v[1],
        d[2] - s * u[2] - t * v[2],
    );
    if (off > stripEdgeTolerance) return false;
    const margin = open ? 1 : -1;
    const ms = (margin * stripEdgeTolerance) / Math.sqrt(uu);
    const mt = (margin * stripEdgeTolerance) / Math.sqrt(vv);
    return s > ms && s < 1 - ms && t > mt && t < 1 - mt;
}

// A zero-area strip (a snow skirt, a crease bridge, a welt or a hem) closes
// the gap where the lifted snow of two faces could part. One whose edge runs
// through the inside of a merged face has nothing to close when every face
// on that edge is merged into that face or hidden: the face lifts as one
// there. A face that stands on the merged face's plane from behind (a ramp's
// back wall on the floor it shares with the next ramp's toe) still lifts
// apart from it, so its strips stay, as do strips on a merged face's outline.
function runsInsideMergedFace(
    faces: readonly { frame: RectFrame; offsets: ReadonlySet<number> }[],
    strip: StripEdge,
    hidden: ReadonlySet<number>,
) {
    if (!strip.faces.length) return false;
    const middle: Point3 = [
        (strip.a[0] + strip.b[0]) / 2,
        (strip.a[1] + strip.b[1]) / 2,
        (strip.a[2] + strip.b[2]) / 2,
    ];
    return faces.some(
        ({ frame, offsets }) =>
            strip.faces.every(
                (face) => hidden.has(face) || offsets.has(face),
            ) &&
            onRect(frame, middle, true) &&
            onRect(frame, strip.a, false) &&
            onRect(frame, strip.b, false),
    );
}

export function meshBlockSurfaces(
    { source, groups, strips }: BlockGeometryPlan,
    hidden: ReadonlySet<number>,
) {
    const removed = new Set(hidden);
    for (const offset of strips.never) removed.add(offset);
    const merged: Rect[] = [];
    for (const group of groups.values()) {
        if (group.length < 2) continue;
        const visible: Rect[] = [];
        for (const rect of group) {
            if (rect.sourceOffsets.some((offset) => removed.has(offset)))
                continue;
            visible.push({
                ...rect,
                corners: [...rect.corners],
                sourceOffsets: [...rect.sourceOffsets],
            });
        }
        merged.push(
            ...joinRects(joinRects(visible, true), false).filter(
                (rect) => rect.sourceOffsets.length > 2,
            ),
        );
    }
    if (!removed.size && !merged.length) return source;
    for (const rect of merged)
        for (const offset of rect.sourceOffsets) removed.add(offset);
    if (merged.length && strips.open.length) {
        const position = source.getAttribute('position');
        const faces = merged.map((rect) => ({
            frame: rectFrame(position, rect.corners),
            offsets: new Set(rect.sourceOffsets),
        }));
        for (const strip of strips.open)
            if (runsInsideMergedFace(faces, strip, hidden))
                removed.add(strip.offset);
    }
    const joinedStrips = joinBlockStrips(
        strips.quads,
        removed,
        stripEdgeTolerance,
    );

    return compactGeometry(source, removed, merged, joinedStrips);
}

function compactGeometry(
    source: BufferGeometry,
    removed: Set<number>,
    merged: Rect[],
    extraTriangles: readonly number[],
) {
    const pos = source.getAttribute('position');
    const count = source.index?.count ?? pos.count;
    const indexAt = (offset: number) => source.index?.getX(offset) ?? offset;
    const attributes = Object.entries(source.attributes);
    const oldIndices: number[] = [];
    const indices: number[] = [];
    const vertexMap = new Map<number, number>();
    function vertex(old: number) {
        const found = vertexMap.get(old);
        if (found !== undefined) return found;
        const next = oldIndices.push(old) - 1;
        vertexMap.set(old, next);
        return next;
    }
    for (let i = 0; i < count; i += 3) {
        if (!removed.has(i))
            indices.push(
                vertex(indexAt(i)),
                vertex(indexAt(i + 1)),
                vertex(indexAt(i + 2)),
            );
    }
    const uvOverrides = new Map<number, [number, number]>();
    for (const rect of merged) {
        const corners = rect.corners.map((old, corner) => {
            if (!rect.uvPlanes.length) return vertex(old);
            const next = oldIndices.push(old) - 1;
            const x =
                (corner === 1 || corner === 2 ? rect.x1 : rect.x0) / faceKey(1);
            const y = (corner < 2 ? rect.y0 : rect.y1) / faceKey(1);
            const [a, b, c, d, e, f] = rect.uvPlanes;
            uvOverrides.set(next, [a + b * x + c * y, d + e * x + f * y]);
            return next;
        });
        const [a, b, c, d] = corners;
        indices.push(
            ...(rect.positive ? [a, b, c, a, c, d] : [a, c, b, a, d, c]),
        );
    }
    for (const old of extraTriangles) indices.push(vertex(old));

    const geometry = new BufferGeometry();
    for (const [name, attribute] of attributes) {
        const { array, itemSize, normalized } = attribute;
        const values = allocateLike(array, oldIndices.length * itemSize);
        for (let i = 0; i < oldIndices.length; i++) {
            const start = oldIndices[i] * itemSize;
            for (let j = 0; j < itemSize; j++)
                values[i * itemSize + j] = array[start + j];
        }
        // Unwrapped texture coordinates can extend beyond normalized integer storage.
        const result =
            name === 'uv' && uvOverrides.size
                ? new BufferAttribute(new Float32Array(values.length), itemSize)
                : attribute instanceof Float16BufferAttribute
                  ? new Float16BufferAttribute(values, itemSize, normalized)
                  : new BufferAttribute(values, itemSize, normalized);
        if (name === 'uv' && uvOverrides.size) {
            oldIndices.forEach((old, i) => {
                const uv = uvOverrides.get(i);
                result.setXY(
                    i,
                    uv?.[0] ?? attribute.getX(old),
                    uv?.[1] ?? attribute.getY(old),
                );
            });
        }
        if (attribute instanceof BufferAttribute)
            result.gpuType = attribute.gpuType;
        geometry.setAttribute(name, result);
    }
    geometry.setIndex(indices);
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    return geometry;
}
