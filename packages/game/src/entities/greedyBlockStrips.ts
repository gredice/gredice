import type { BufferGeometry } from 'three';
import { faceKey, type Point3 } from './blockFaceCoverage';

/**
 * What a block material does with the zero-area triangles in its geometry:
 * the snow skirts (`createWeatherSurfaceGeometry`), the crease bridges, welts
 * and hems (`bridgeWeatherCreases`) and the terrain rim's seals.
 *
 * - `keep`: leave them; another shader may move the vertices (water).
 * - `drop`: the material moves no vertex, so they never draw anything.
 * - `lift`: snow lifts the vertices (the integrated ground snow), so they
 *   open where their vertices lift apart.
 */
export type BlockStripMode = 'keep' | 'drop' | 'lift';

type Attribute = BufferGeometry['attributes'][string];

/** A zero-area triangle of the source, by its offset in the index. */
export type ZeroAreaTriangle = { offset: number; vertices: number[] };

/**
 * A triangle snow can open, the edge it lies on, and the faces of the source
 * that have that edge (filled in by `prepareBlockGeometry`).
 */
export type StripEdge = {
    offset: number;
    a: Point3;
    b: Point3;
    faces: number[];
};

/**
 * Two triangles over four vertices on one edge, two at each end: a skirt,
 * bridge, welt or hem. Each rail is the pair of vertices on one side,
 * `[at min, at max]` along the edge's line, and `pattern` gives each
 * triangle corner as `[rail, end]`, so a longer strip keeps its winding.
 */
type StripQuad = {
    offsets: number[];
    key: string;
    min: number;
    max: number;
    rails: [[number, number], [number, number]];
    pattern: [number, number][];
};

export type BlockStripPlan = {
    /** Triangles that never draw anything, whatever is merged. */
    never: number[];
    /** Triangles snow can open, by their edge. */
    open: StripEdge[];
    /** Strips that can join a straight run of their kind. */
    quads: StripQuad[];
};

function attributeComponent(
    attribute: Attribute,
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

function canonicalDirection(a: Point3, b: Point3): Point3 {
    const edge: Point3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const sign = Math.sign(edge.find((value) => faceKey(value) !== 0) ?? 1);
    const length = Math.hypot(...edge) * sign;
    return [edge[0] / length, edge[1] / length, edge[2] / length];
}

function dot(a: Point3, b: Point3) {
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

/**
 * Sorts the zero-area triangles of a block geometry by what they can do
 * under the material (`BlockStripMode`). Under `lift`, a vertex lifts by its
 * position and attributes alone, so a triangle whose vertices at each point
 * agree in every attribute never opens.
 */
export function planBlockStrips(
    source: BufferGeometry,
    triangles: readonly ZeroAreaTriangle[],
    mode: BlockStripMode,
    { ignoreUv }: { ignoreUv: boolean },
): BlockStripPlan {
    const plan: BlockStripPlan = { never: [], open: [], quads: [] };
    if (mode === 'keep' || !triangles.length) return plan;
    if (mode === 'drop') {
        plan.never = triangles.map(({ offset }) => offset);
        return plan;
    }
    const position = source.getAttribute('position');
    const attributes = Object.entries(source.attributes).filter(
        ([name]) => name !== 'position' && (name !== 'uv' || !ignoreUv),
    );
    const point = (vertex: number): Point3 => [
        position.getX(vertex),
        position.getY(vertex),
        position.getZ(vertex),
    ];
    const pointKey = (vertex: number) => point(vertex).map(faceKey).join(',');
    const valueKeys = new Map<number, string>();
    const values = (vertex: number) => {
        let key = valueKeys.get(vertex);
        if (key === undefined) {
            key = attributes
                .flatMap(([, attribute]) =>
                    Array.from({ length: attribute.itemSize }, (_, item) =>
                        faceKey(attributeComponent(attribute, vertex, item)),
                    ),
                )
                .join(',');
            valueKeys.set(vertex, key);
        }
        return key;
    };

    // Opening triangles on two points, by those points, to pair into strips.
    const byEdge = new Map<string, ZeroAreaTriangle[]>();
    for (const triangle of triangles) {
        const ends = new Map<string, number[]>();
        for (const vertex of triangle.vertices) {
            const key = pointKey(vertex);
            ends.set(key, [...(ends.get(key) ?? []), vertex]);
        }
        const opens = [...ends.values()].some(
            (vertices) => new Set(vertices.map(values)).size > 1,
        );
        if (!opens) {
            plan.never.push(triangle.offset);
            continue;
        }
        const points = [...ends.values()].map(([vertex]) => point(vertex));
        let longest = 0;
        let edge: [Point3, Point3] | undefined;
        for (let i = 0; i < points.length; i++)
            for (let j = i + 1; j < points.length; j++) {
                const [a, b] = [points[i], points[j]];
                const length = Math.hypot(
                    a[0] - b[0],
                    a[1] - b[1],
                    a[2] - b[2],
                );
                if (length > longest) {
                    longest = length;
                    edge = [a, b];
                }
            }
        if (!edge || longest < 1e-6) continue;
        plan.open.push({
            offset: triangle.offset,
            a: edge[0],
            b: edge[1],
            faces: [],
        });
        if (ends.size !== 2) continue;
        const key = [...ends.keys()].sort().join('|');
        byEdge.set(key, [...(byEdge.get(key) ?? []), triangle]);
    }

    for (const edgeTriangles of byEdge.values()) {
        const paired = new Set<ZeroAreaTriangle>();
        for (const first of edgeTriangles) {
            if (paired.has(first)) continue;
            const second = edgeTriangles.find(
                (other) =>
                    other !== first &&
                    !paired.has(other) &&
                    other.vertices.filter((vertex) =>
                        first.vertices.includes(vertex),
                    ).length === 2,
            );
            if (!second) continue;
            paired.add(first).add(second);
            const quad = stripQuad(first, second, point, pointKey, values);
            if (quad) plan.quads.push(quad);
        }
    }
    return plan;
}

function stripQuad(
    first: ZeroAreaTriangle,
    second: ZeroAreaTriangle,
    point: (vertex: number) => Point3,
    pointKey: (vertex: number) => string,
    values: (vertex: number) => string,
): StripQuad | undefined {
    const shared = first.vertices.filter((vertex) =>
        second.vertices.includes(vertex),
    );
    const unshared = [...first.vertices, ...second.vertices].filter(
        (vertex) => !shared.includes(vertex),
    );
    if (
        new Set(first.vertices).size !== 3 ||
        new Set(second.vertices).size !== 3 ||
        shared.length !== 2 ||
        unshared.length !== 2
    )
        return;
    // The two triangles meet on a diagonal: one vertex of each rail, at
    // opposite ends.
    const [sharedP, sharedQ] = shared;
    const unsharedQ = unshared.find(
        (vertex) => pointKey(vertex) === pointKey(sharedQ),
    );
    const unsharedP = unshared.find(
        (vertex) => pointKey(vertex) === pointKey(sharedP),
    );
    if (
        pointKey(sharedP) === pointKey(sharedQ) ||
        unsharedP === undefined ||
        unsharedQ === undefined
    )
        return;
    // A rail must hold its attributes along the edge to stretch.
    const railX = [sharedP, unsharedQ] as const;
    const railY = [unsharedP, sharedQ] as const;
    if (
        values(railX[0]) !== values(railX[1]) ||
        values(railY[0]) !== values(railY[1])
    )
        return;
    const p = point(sharedP);
    const q = point(sharedQ);
    const direction = canonicalDirection(p, q);
    const tp = dot(p, direction);
    const tq = dot(q, direction);
    const pEnd = tp < tq ? 0 : 1;
    const foot = p.map((value, i) => value - tp * direction[i]);
    const atMin = (rail: readonly [number, number]): [number, number] =>
        pEnd === 0 ? [rail[0], rail[1]] : [rail[1], rail[0]];
    const rails: [[number, number], [number, number]] =
        values(railX[0]) < values(railY[0])
            ? [atMin(railX), atMin(railY)]
            : [atMin(railY), atMin(railX)];
    const pattern = [first, second]
        .sort((a, b) => a.offset - b.offset)
        .flatMap(({ vertices }) =>
            vertices.map((vertex): [number, number] => {
                const rail = rails[0].includes(vertex) ? 0 : 1;
                const end =
                    pointKey(vertex) === pointKey(sharedP) ? pEnd : 1 - pEnd;
                return [rail, end];
            }),
        );
    return {
        offsets: [first.offset, second.offset],
        key: [
            direction.map(faceKey),
            foot.map(faceKey),
            values(rails[0][0]),
            values(rails[1][0]),
            pattern.flat(),
        ].join('|'),
        min: Math.min(tp, tq),
        max: Math.max(tp, tq),
        rails,
        pattern,
    };
}

/**
 * Joins each straight run of strips of one kind along a merged face's
 * outline into one strip from its first end to its last. A run lifts as
 * one: its rails hold their attributes along it and the snow on a merged
 * face is one depth. A strip drawn twice is drawn once. Returns the joined
 * strips' triangles and adds the strips they replace to `removed`.
 */
export function joinBlockStrips(
    quads: readonly StripQuad[],
    removed: Set<number>,
    tolerance: number,
) {
    const lines = new Map<string, StripQuad[]>();
    for (const quad of quads) {
        if (quad.offsets.some((offset) => removed.has(offset))) continue;
        lines.set(quad.key, [...(lines.get(quad.key) ?? []), quad]);
    }
    const triangles: number[] = [];
    for (const line of lines.values()) {
        line.sort((a, b) => a.min - b.min);
        let run:
            | {
                  first: StripQuad;
                  max: number;
                  maxVertices: [number, number];
                  offsets: number[];
              }
            | undefined;
        const finish = () => {
            if (!run || run.offsets.length <= run.first.offsets.length) return;
            for (const offset of run.offsets) removed.add(offset);
            const { first, maxVertices } = run;
            for (const [rail, end] of first.pattern)
                triangles.push(
                    end === 0 ? first.rails[rail][0] : maxVertices[rail],
                );
        };
        for (const quad of line) {
            if (run && quad.min <= run.max + tolerance) {
                run.offsets.push(...quad.offsets);
                if (quad.max > run.max) {
                    run.max = quad.max;
                    run.maxVertices = [quad.rails[0][1], quad.rails[1][1]];
                }
                continue;
            }
            finish();
            run = {
                first: quad,
                max: quad.max,
                maxVertices: [quad.rails[0][1], quad.rails[1][1]],
                offsets: [...quad.offsets],
            };
        }
        finish();
    }
    return triangles;
}
