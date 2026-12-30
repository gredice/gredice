import * as THREE from 'three';
import { getChunkyFrondStalkLength } from './chunkyPlantDefinition';
import type { PlantLeafType } from './plant-definition-types';
import type { PlantGeometryDetail } from './plantPartRendering';

/**
 * Chunky leaves (prototype, `docs/game-party-style.md`): every leaf is a
 * smooth, thick almond that cups upward and droops at the tip, like a soft
 * vinyl toy leaf, instead of a flat card. The shape follows direction B of
 * the plant style mock-up: one lens per leaf or leaflet, never a cut-out
 * silhouette, so the light rolls over it in one soft gradient.
 *
 * Leaf space: the leaf lies in XY and grows along +y. Instances scale x by
 * `LEAF_INSTANCE_WIDTH_SCALE` of the leaf size and y and z by the full size,
 * so leaves are built in on-screen proportions and then narrowed by the
 * inverse. The sky-facing side of a pitched leaf is -z.
 */

/** Share of the leaf size an instance keeps across the leaf (x). */
const LEAF_INSTANCE_WIDTH_SCALE = 0.64;

interface LensLeafShape {
    /** Rim lift toward the sky across the leaf, over the leaf width. */
    cup: number;
    /** Tip drop away from the sky, over the leaf length. */
    droop: number;
    /** Below 1 the leaf stays full to its ends; above 1 it tapers sooner. */
    roundness: number;
    /** Rim that waves up and down along the leaf. */
    ruffle?: { amplitude: number; waves: number };
    /** Soft notches along the rim, from the base to the tip. */
    serration?: { depth: number; teeth: number };
    /** Thickness at the widest point, over the leaf length. */
    thickness: number;
    /** Widest point over the leaf length, on screen. */
    width: number;
}

interface LensLeafPlacement {
    /** Turn in the leaf plane from +y toward +x, in radians. */
    angle?: number;
    /** Leaf length in leaf units. */
    length: number;
    /** Turn toward the sky side, in radians. */
    lift?: number;
    /** Base of the leaf in the leaf plane, on screen. */
    origin: readonly [x: number, y: number];
}

interface LensSegments {
    /** Rings from the base to the tip, counting both pointed ends. */
    length: number;
    /** Vertices around each ring. */
    radial: number;
}

interface ChunkyLeafDetail {
    blade: LensSegments;
    /** Where pairs of frond leaflets sit along the stalk, base to tip. */
    frondPairs: Record<FrondType, readonly number[]>;
    leaflet: LensSegments;
}

type FrondType = 'compound' | 'feathery' | 'pinnate';

const chunkyLeafDetails: Record<PlantGeometryDetail, ChunkyLeafDetail> = {
    full: {
        blade: { length: 16, radial: 10 },
        frondPairs: {
            compound: [0.42, 0.72],
            feathery: [0.36, 0.6, 0.82],
            pinnate: [0.3, 0.55, 0.8],
        },
        leaflet: { length: 8, radial: 6 },
    },
    compact: {
        blade: { length: 13, radial: 8 },
        frondPairs: {
            compound: [0.42, 0.72],
            feathery: [0.45, 0.78],
            pinnate: [0.4, 0.75],
        },
        leaflet: { length: 6, radial: 6 },
    },
};

type Mesh = { indices: number[]; positions: number[] };

/**
 * Half width of the lens at `u` along the leaf, 0 at both pointed ends. The
 * widest point sits a little below the middle, like most crop leaves.
 */
function lensProfile(u: number, shape: LensLeafShape) {
    let width = Math.max(Math.sin(Math.PI * u ** 0.72), 0) ** shape.roundness;
    if (shape.serration) {
        const { depth, teeth } = shape.serration;
        width *=
            1 -
            depth *
                (0.5 - 0.5 * Math.cos(u * teeth * Math.PI * 2)) *
                Math.min(1, u * 4);
    }
    return width;
}

function signedVolume(mesh: Mesh, firstIndex: number) {
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const c = new THREE.Vector3();
    let volume = 0;
    for (let index = firstIndex; index + 2 < mesh.indices.length; index += 3) {
        a.fromArray(mesh.positions, (mesh.indices[index] ?? 0) * 3);
        b.fromArray(mesh.positions, (mesh.indices[index + 1] ?? 0) * 3);
        c.fromArray(mesh.positions, (mesh.indices[index + 2] ?? 0) * 3);
        volume += a.dot(b.cross(c));
    }
    return volume / 6;
}

/**
 * Appends one closed lens: a pointed base, rings of an ellipse whose rim is
 * bent toward the sky, and a pointed, drooping tip. Triangles wind outward,
 * so the leaf can be drawn front faces only.
 */
function appendLensLeaf(
    mesh: Mesh,
    shape: LensLeafShape,
    { angle = 0, length, lift = 0, origin }: LensLeafPlacement,
    segments: LensSegments,
) {
    const direction = new THREE.Vector3(
        Math.sin(angle) * Math.cos(lift),
        Math.cos(angle) * Math.cos(lift),
        -Math.sin(lift),
    );
    const side = new THREE.Vector3(Math.cos(angle), -Math.sin(angle), 0);
    const up = direction.clone().cross(side).normalize();
    const point = new THREE.Vector3();
    const base = mesh.positions.length / 3;
    const firstIndex = mesh.indices.length;

    // `along`, `across` and `rise` are in units of the leaf length.
    const pushVertex = (along: number, across: number, rise: number) => {
        point
            .set(origin[0], origin[1], 0)
            .addScaledVector(direction, along * length)
            .addScaledVector(side, across * length)
            .addScaledVector(up, rise * length);
        mesh.positions.push(
            point.x / LEAF_INSTANCE_WIDTH_SCALE,
            point.y,
            point.z,
        );
    };

    const rings = segments.length - 1;
    const radial = segments.radial;
    pushVertex(0, 0, 0);
    for (let ring = 1; ring < rings; ring += 1) {
        const u = ring / rings;
        const width = lensProfile(u, shape);
        const wave = shape.ruffle
            ? shape.ruffle.amplitude *
              Math.sin(u * shape.ruffle.waves * Math.PI * 2)
            : 0;
        for (let step = 0; step < radial; step += 1) {
            const theta = (step / radial) * Math.PI * 2;
            const cosine = Math.cos(theta);
            const sine = Math.sin(theta);
            const rim = cosine * cosine * width * shape.width;
            pushVertex(
                u,
                cosine * width * shape.width * 0.5,
                sine * width * shape.thickness * 0.5 +
                    (shape.cup + wave) * rim -
                    shape.droop * u * u,
            );
        }
    }
    pushVertex(1, 0, -shape.droop);

    const ringStart = (ring: number) => base + 1 + (ring - 1) * radial;
    const tip = base + 1 + (rings - 1) * radial;
    for (let step = 0; step < radial; step += 1) {
        const next = (step + 1) % radial;
        mesh.indices.push(base, ringStart(1) + next, ringStart(1) + step);
        for (let ring = 1; ring + 1 < rings; ring += 1) {
            const a = ringStart(ring) + step;
            const b = ringStart(ring) + next;
            const c = ringStart(ring + 1) + step;
            const d = ringStart(ring + 1) + next;
            mesh.indices.push(a, b, d, a, d, c);
        }
        const last = ringStart(rings - 1);
        mesh.indices.push(last + step, last + next, tip);
    }

    if (signedVolume(mesh, firstIndex) < 0) {
        for (
            let index = firstIndex;
            index + 2 < mesh.indices.length;
            index += 3
        ) {
            const second = mesh.indices[index + 1] ?? 0;
            mesh.indices[index + 1] = mesh.indices[index + 2] ?? 0;
            mesh.indices[index + 2] = second;
        }
    }
}

type LensPart = {
    placement: LensLeafPlacement;
    shape: LensLeafShape;
    /** Leaflets of a frond or trifoliate leaf use the leaflet segments. */
    leaflet?: boolean;
};

function createLensGeometry(
    parts: readonly LensPart[],
    detail: ChunkyLeafDetail,
) {
    const mesh: Mesh = { indices: [], positions: [] };
    for (const { leaflet, placement, shape } of parts) {
        appendLensLeaf(
            mesh,
            shape,
            placement,
            leaflet ? detail.leaflet : detail.blade,
        );
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
        'position',
        new THREE.Float32BufferAttribute(mesh.positions, 3),
    );
    geometry.setIndex(mesh.indices);
    geometry.computeVertexNormals();
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    return geometry;
}

const BLADE_BASE_OVERLAP = 0.2;
const BLADE_LENGTH = 1.5;
/**
 * Strap and tubular leaves already start at their origin on a bulb or
 * crown, with no petiole, so they keep the flat leaf's 0 to 1 span.
 */
const STALK_LEAF_LENGTH = 1.05;
const STALK_LEAF_OVERLAP = 0.05;

/**
 * One blade whose base sits just behind the leaf origin, the petiole end or
 * node. A flat leaf is centred on that point instead; a chunky blade grows
 * out of it, as in the mock-up, so it never runs through its own stem. At
 * the chunky leaf size it is as long as the flat leaf it replaces.
 */
function blade(
    shape: LensLeafShape,
    length = BLADE_LENGTH,
    overlap = BLADE_BASE_OVERLAP,
): LensPart[] {
    return [{ placement: { length, origin: [0, -overlap] }, shape }];
}

interface FrondRecipe {
    angle: number;
    leaflet: LensLeafShape;
    length: number;
    lift: number;
    terminalLength: number;
}

const frondRecipes: Record<FrondType, FrondRecipe> = {
    // Tomato and raspberry: few big, softly toothed leaflets that overlap
    // along the stalk, so a frond reads as one broad leafy mass.
    compound: {
        angle: 1.25,
        leaflet: {
            cup: 0.14,
            droop: 0.12,
            roundness: 0.75,
            serration: { depth: 0.05, teeth: 5 },
            thickness: 0.24,
            width: 0.72,
        },
        length: 1.35,
        lift: 0.12,
        terminalLength: 1.45,
    },
    // Carrot, dill and fennel: small round leaflets up the stalk.
    feathery: {
        angle: 1.1,
        leaflet: {
            cup: 0.14,
            droop: 0.04,
            roundness: 0.55,
            thickness: 0.28,
            width: 0.7,
        },
        length: 0.95,
        lift: 0.18,
        terminalLength: 0.95,
    },
    // Parsley, coriander and peas.
    pinnate: {
        angle: 1,
        leaflet: {
            cup: 0.14,
            droop: 0.08,
            roundness: 0.6,
            serration: { depth: 0.06, teeth: 3 },
            thickness: 0.26,
            width: 0.58,
        },
        length: 0.78,
        lift: 0.12,
        terminalLength: 0.84,
    },
};

function frond(type: FrondType, detail: ChunkyLeafDetail): LensPart[] {
    const recipe = frondRecipes[type];
    const parts: LensPart[] = [
        {
            leaflet: true,
            placement: {
                length: recipe.terminalLength,
                lift: 0.05,
                origin: [0, -0.04],
            },
            shape: recipe.leaflet,
        },
    ];
    const stalkLength = getChunkyFrondStalkLength(type);
    for (const t of detail.frondPairs[type]) {
        const y = -stalkLength * (1 - t);
        // Leaflets shrink a little toward the tip, like a real frond.
        const length = recipe.length * (1.08 - 0.16 * t);
        for (const side of [-1, 1]) {
            parts.push({
                leaflet: true,
                placement: {
                    angle: side * recipe.angle,
                    length,
                    lift: recipe.lift,
                    origin: [0, y],
                },
                shape: recipe.leaflet,
            });
        }
    }
    return parts;
}

const chunkyLeafParts: Record<
    PlantLeafType,
    (detail: ChunkyLeafDetail) => LensPart[]
> = {
    round: () =>
        blade({
            cup: 0.28,
            droop: 0.08,
            roundness: 0.5,
            thickness: 0.22,
            width: 0.95,
        }),
    oval: () =>
        blade({
            cup: 0.24,
            droop: 0.12,
            roundness: 0.7,
            thickness: 0.26,
            width: 0.62,
        }),
    heart: () =>
        blade(
            {
                cup: 0.22,
                droop: 0.1,
                roundness: 0.42,
                thickness: 0.22,
                width: 0.85,
            },
            1.25,
        ),
    serrated: () =>
        blade({
            cup: 0.18,
            droop: 0.1,
            roundness: 0.6,
            serration: { depth: 0.07, teeth: 6 },
            thickness: 0.22,
            width: 0.78,
        }),
    // Salad leaves: broad, deeply cupped, with a rim that waves.
    ruffled: () =>
        blade({
            cup: 0.22,
            droop: 0.1,
            roundness: 0.6,
            ruffle: { amplitude: 0.05, waves: 3 },
            thickness: 0.22,
            width: 0.85,
        }),
    // Oak lettuce and rocket: a few deep, rounded notches.
    lobed: () =>
        blade({
            cup: 0.16,
            droop: 0.1,
            roundness: 0.7,
            serration: { depth: 0.2, teeth: 3 },
            thickness: 0.24,
            width: 0.6,
        }),
    // Leek and grasses: a long, folded blade that arches over.
    strap: () =>
        blade(
            {
                cup: 0.3,
                droop: 0.22,
                roundness: 0.35,
                thickness: 0.12,
                width: 0.22,
            },
            STALK_LEAF_LENGTH,
            STALK_LEAF_OVERLAP,
        ),
    // Onion and chives: a round tube that stays full almost to its tip.
    tubular: () =>
        blade(
            {
                cup: 0,
                droop: 0.24,
                roundness: 0.22,
                thickness: 0.16,
                width: 0.16,
            },
            STALK_LEAF_LENGTH,
            STALK_LEAF_OVERLAP,
        ),
    lanceolate: () =>
        blade({
            cup: 0.16,
            droop: 0.18,
            roundness: 0.85,
            thickness: 0.24,
            width: 0.42,
        }),
    // Strawberry and beans: three leaflets fanned from the end of a stalk.
    trifoliate: () =>
        [-0.75, 0, 0.75].map((angle) => ({
            leaflet: false,
            placement: { angle, length: 1.05, lift: 0.15, origin: [0, -0.05] },
            shape: {
                cup: 0.18,
                droop: 0.06,
                roundness: 0.5,
                serration: { depth: 0.07, teeth: 7 },
                thickness: 0.22,
                width: 0.9,
            },
        })),
    // Cucumber, squash and fig: one broad blade with a few soft lobes.
    palmate: () =>
        blade(
            {
                cup: 0.32,
                droop: 0.12,
                roundness: 0.42,
                serration: { depth: 0.12, teeth: 2.5 },
                thickness: 0.2,
                width: 0.9,
            },
            1.2,
        ),
    compound: (detail) => frond('compound', detail),
    pinnate: (detail) => frond('pinnate', detail),
    feathery: (detail) => frond('feathery', detail),
};

/**
 * Lenses in one chunky leaf: one for a plain blade, else one per leaflet.
 * All lenses of a leaf have the same number of vertices.
 */
export function getChunkyPlantLeafLensCount(
    type: PlantLeafType,
    detail: PlantGeometryDetail,
) {
    return chunkyLeafParts[type](chunkyLeafDetails[detail]).length;
}

const chunkyLeafGeometryCache = new Map<string, THREE.BufferGeometry>();

/**
 * Shared chunky geometry of one leaf type, built on first use so the
 * default style never pays for it.
 */
export function getChunkyPlantLeafGeometry(
    type: PlantLeafType,
    detail: PlantGeometryDetail,
) {
    const key = `${type}:${detail}`;
    const cached = chunkyLeafGeometryCache.get(key);
    if (cached) {
        return cached;
    }
    const resolvedDetail = chunkyLeafDetails[detail];
    const geometry = createLensGeometry(
        chunkyLeafParts[type](resolvedDetail),
        resolvedDetail,
    );
    chunkyLeafGeometryCache.set(key, geometry);
    return geometry;
}
