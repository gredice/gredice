import type { PlantLeafType, PlantStyle } from './plant-definition-types';

/**
 * How a living blade dries out. It loses most of its width, rolls its rims up
 * like a wood shaving, ripples along them and droops from its base. A leaf of
 * several leaflets dries leaflet by leaflet.
 */
export interface WitheredLeafShape {
    /** Turn from the base to the tip, away from the sky, in radians. */
    bend: number;
    /** Where the bend starts and ends, 0 at the base and 1 at the tip. */
    bendRange: readonly [start: number, end: number];
    /** Height of the ripples along the dry rims, over the blade length. */
    crumple: number;
    /** Roll of each rim up around the midrib, in radians. */
    curl: number;
    /** Extra roll of one rim over the other, as a share of `curl`. */
    lopsided: number;
    /** Share of the living blade's thickness and cupping that is left. */
    thickness: number;
    /** Turn of the blade around its midrib from base to tip, in radians. */
    twist: number;
    /** Width before the blade rolls, as a share of the living blade's. */
    width: number;
}

/** Broad blades hang limp and roll up around their midrib. */
const BROAD_LEAF: WitheredLeafShape = {
    bend: 1.7,
    bendRange: [0.05, 1],
    crumple: 0.08,
    curl: 1.8,
    lopsided: 0.35,
    thickness: 0.32,
    twist: 0.7,
    width: 0.68,
};

/** Leaflets of a compound or trifoliate leaf curl into small shavings. */
const LEAFLET: WitheredLeafShape = {
    bend: 1.35,
    bendRange: [0, 1],
    crumple: 0.055,
    curl: 1.55,
    lopsided: 0.35,
    thickness: 0.36,
    twist: 0.6,
    width: 0.66,
};

/** A matted frond keeps a stiff midrib and only its tip hangs. */
const MATTED_FROND: WitheredLeafShape = {
    bend: 1.15,
    bendRange: [0.2, 1],
    crumple: 0.075,
    curl: 1.8,
    lopsided: 0.4,
    thickness: 0.32,
    twist: 1,
    width: 0.8,
};

/**
 * Grass and allium leaves snap over halfway and hang from the kink. A round
 * or folded living leaf goes flat as it dries, into a wider ribbon.
 */
const STRAP_LEAF: WitheredLeafShape = {
    bend: 1.25,
    bendRange: [0.36, 0.56],
    crumple: 0.014,
    curl: 0.6,
    lopsided: 0.4,
    thickness: 0.8,
    twist: 0.9,
    width: 1.5,
};

const witheredLeafShapes: Record<PlantLeafType, WitheredLeafShape> = {
    round: BROAD_LEAF,
    oval: BROAD_LEAF,
    heart: BROAD_LEAF,
    serrated: BROAD_LEAF,
    ruffled: BROAD_LEAF,
    lobed: BROAD_LEAF,
    palmate: BROAD_LEAF,
    lanceolate: BROAD_LEAF,
    trifoliate: LEAFLET,
    compound: LEAFLET,
    pinnate: MATTED_FROND,
    feathery: MATTED_FROND,
    strap: STRAP_LEAF,
    tubular: STRAP_LEAF,
};

/**
 * Height of a chunky leaf's tip over its node, in leaf sizes: its own length
 * less the part tucked in behind the node (`plantChunkyLeafGeometry.ts`).
 * Every flat leaf reaches 1.
 */
const chunkyTipHeights: Record<PlantLeafType, number> = {
    round: 1.3,
    oval: 1.3,
    heart: 1.05,
    serrated: 1.3,
    ruffled: 1.3,
    lobed: 1.3,
    palmate: 1,
    lanceolate: 1.3,
    trifoliate: 1,
    compound: 1.41,
    pinnate: 1.3,
    feathery: 1.3,
    strap: 1,
    tubular: 1,
};

/**
 * Fronds of many small leaflets, like carrot, dill and parsley. Dried one by
 * one the leaflets would be smaller than the stalk they sit on, so the whole
 * frond mats into a single ragged blade that also covers its stalk.
 */
export function isMattedFrondLeafType(type: PlantLeafType) {
    return type === 'feathery' || type === 'pinnate';
}

/** The living leaf whose outline a dry leaf keeps, and how it dries. */
export function getWitheredLeafRecipe(type: PlantLeafType): {
    shape: WitheredLeafShape;
    sourceType: PlantLeafType;
} {
    return {
        shape: witheredLeafShapes[type],
        sourceType: isMattedFrondLeafType(type) ? 'lobed' : type,
    };
}

/** Height of the living blade a dry leaf comes from, in leaf sizes. */
export function getWitheredLeafTipHeight(
    type: PlantLeafType,
    style: PlantStyle,
) {
    return style === 'chunky' ? chunkyTipHeights[type] : 1;
}

const MIDRIB_STEPS = 48;

export function smoothstep(value: number, start: number, end: number) {
    const t = Math.min(1, Math.max(0, (value - start) / (end - start)));
    return t * t * (3 - 2 * t);
}

/**
 * The drooping midrib of a blade `length` long: how far it runs along the
 * living blade, how far it drops away from the sky and how far it has turned
 * at `t` from the base (0) to the tip (1).
 */
export function createWitheredMidrib(shape: WitheredLeafShape, length: number) {
    const [start, end] = shape.bendRange;
    const angleAt = (t: number) => shape.bend * smoothstep(t, start, end);
    const stride = length / MIDRIB_STEPS;
    const points: { along: number; drop: number }[] = [{ along: 0, drop: 0 }];
    for (let step = 0; step < MIDRIB_STEPS; step += 1) {
        const from = points[step] ?? { along: 0, drop: 0 };
        const angle = angleAt((step + 0.5) / MIDRIB_STEPS);
        points.push({
            along: from.along + Math.cos(angle) * stride,
            drop: from.drop + Math.sin(angle) * stride,
        });
    }
    return (t: number) => {
        const position = Math.min(1, Math.max(0, t)) * MIDRIB_STEPS;
        const index = Math.min(MIDRIB_STEPS - 1, Math.floor(position));
        const from = points[index] ?? { along: 0, drop: 0 };
        const to = points[index + 1] ?? from;
        const share = position - index;
        return {
            along: from.along + (to.along - from.along) * share,
            angle: angleAt(t),
            drop: from.drop + (to.drop - from.drop) * share,
        };
    };
}

/**
 * Where a dry leaf's tip ends up from its node, in leaf sizes. Leaf space is
 * the living leaf's: it grows along +y and its sky side faces -z, so a
 * drooping tip moves toward +z.
 */
export function getWitheredLeafTip(type: PlantLeafType, style: PlantStyle) {
    const { along, drop } = createWitheredMidrib(
        witheredLeafShapes[type],
        getWitheredLeafTipHeight(type, style),
    )(1);
    return { y: along, z: drop };
}
