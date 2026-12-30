import type { PlantDefinition, PlantLeafType } from './plant-definition-types';

/**
 * Chunky crops trade the many small leaves of a preset for a few big ones,
 * the "few large masses" of GAME_ART.md: about half the leaves, each a
 * little bigger and growing out from its node instead of centred on it, so
 * a crop keeps roughly its canopy while every leaf reads on its own.
 */
export const CHUNKY_FOLIAGE_COUNT_SCALE = 0.55;
export const CHUNKY_LEAF_SIZE_SCALE = 1.15;
/**
 * Petioles shorter than this many leaf sizes are dropped. Stems keep the
 * 0.03 minimum width, so on a small crop a short petiole is a round knob;
 * without it the leaf grows straight from its node, as in the mock-up.
 */
export const CHUNKY_MIN_PETIOLE_LENGTH_SCALE = 0.35;
/**
 * Petioles of broad leaves keep this share of their length. A chunky blade
 * grows out from the petiole end instead of covering it, so a full-length
 * petiole shows as a bare, round-ended finger on vines like cucumber.
 */
export const CHUNKY_PETIOLE_LENGTH_SCALE = 0.75;
/** Fewest leaves a chunky plant keeps, unless it had fewer to begin with. */
export const CHUNKY_MIN_FOLIAGE_COUNT = 3;
/**
 * Length of a chunky frond's stalk in leaf units. The stalk is the petiole,
 * lengthened by this much, so the leaflets of a carrot or tomato frond sit
 * along a round stem instead of a flat strip; the frond geometry ends at the
 * leaf origin with its terminal leaflet beyond (`plantChunkyLeafGeometry.ts`).
 */
export const CHUNKY_FROND_STALK_LENGTH = 1.2;
/**
 * Stalk of a compound frond, like a tomato's, in leaf units. It is shorter,
 * with the big leaflets bunched toward its end, so level tiers of fronds
 * fill out a crop without reaching across its neighbours in the bed.
 */
export const CHUNKY_COMPOUND_FROND_STALK_LENGTH = 0.8;

/** Stalk a chunky frond of this leaf type grows, in leaf units. */
export function getChunkyFrondStalkLength(type: PlantLeafType) {
    return type === 'compound'
        ? CHUNKY_COMPOUND_FROND_STALK_LENGTH
        : CHUNKY_FROND_STALK_LENGTH;
}
/**
 * Pitch from vertical of a chunky rosette's innermost leaves, in degrees.
 * Chunky rosettes open like a head of lettuce: the big outer leaves lie
 * low and the young ones in the middle stand up and cup inward.
 */
export const CHUNKY_ROSETTE_INNER_PITCH_DEGREES = 20;
/**
 * Smallest leaf of a chunky rosette against its source's smallest leaf, so
 * the young leaves in the heart stay clearly smaller than the outer ones.
 */
export const CHUNKY_ROSETTE_INNER_SIZE_SCALE = 0.4;
/**
 * Chunky fronds, except a bush's, stand this much closer to upright: their
 * stalks are long and straight, and at the source's pitch a carrot opens
 * flat like a star.
 */
export const CHUNKY_FROND_PITCH_SCALE = 0.7;
/**
 * Chunky bushes, compound fronds on one branching stem like a tomato, fill
 * out into the leafy tiers of the mock-up while keeping their place in the
 * bed. The mock-up's bush is as wide as it is tall, but a tomato in the bed
 * stands about five fields tall, so the bush stays narrow and fills in
 * instead of spreading.
 *
 * Share of their rise above level that a bush's fronds keep: they lean out
 * nearly level instead of standing up, so they stack in tiers.
 */
export const CHUNKY_BUSH_FROND_RISE_SCALE = 0.5;
/**
 * Size of a bush's fronds against the source leaf. Their leaflets are
 * already several times the flat leaf's, so a frond keeps about its source
 * size and level fronds do not reach across the neighbouring fields.
 */
export const CHUNKY_BUSH_LEAF_SIZE_SCALE = 0.9;
/**
 * Length a bush's side branches keep. Leaves go to the main stem first, so
 * with half of them a tomato's fronds all sit on its main stem and its side
 * branches are bare truss stalks. Long and leaning, they carry the fruit out
 * over the bed's edge; shorter ones hold it close to the stem, between the
 * tiers of fronds, as in the mock-up.
 */
export const CHUNKY_BUSH_BRANCH_LENGTH_SCALE = 0.5;

/**
 * Share of nodes and branches a chunky plant without produce keeps. The
 * plant height is shared out over the nodes, so internodes grow longer:
 * with the 0.03 minimum stem width, a short internode or branch on a small
 * herb is a round knob, while a longer one reads as a stalk. Fruiting crops
 * keep every node, because produce hangs from them and would bunch up.
 */
export const CHUNKY_NODE_COUNT_SCALE = 0.5;

function scaleCount(count: number, minimum: number) {
    return count <= 0
        ? count
        : Math.max(
              Math.min(count, minimum),
              Math.round(count * CHUNKY_NODE_COUNT_SCALE),
          );
}

/** Leaf types drawn as leaflets along a petiole stalk in the chunky style. */
export function isChunkyFrondLeafType(type: PlantLeafType) {
    return type === 'compound' || type === 'feathery' || type === 'pinnate';
}

/**
 * Stalk a trifoliate leaf gains in the chunky style, in leaf units, so its
 * three leaflets fan out from the end of a visible stem like a strawberry's.
 */
export const CHUNKY_TRIFOLIATE_STALK_LENGTH = 0.6;

function getChunkyPetioleLengthScale(definition: PlantDefinition) {
    const { petioleLengthScale } = definition.development.foliage;
    const { type } = definition.leaf;
    if (isChunkyFrondLeafType(type)) {
        return petioleLengthScale + getChunkyFrondStalkLength(type);
    }
    if (type === 'trifoliate') {
        return petioleLengthScale + CHUNKY_TRIFOLIATE_STALK_LENGTH;
    }
    return petioleLengthScale < CHUNKY_MIN_PETIOLE_LENGTH_SCALE
        ? 0
        : petioleLengthScale * CHUNKY_PETIOLE_LENGTH_SCALE;
}

/** Compound fronds on one branching stem, like a tomato. */
export function isChunkyBush(definition: PlantDefinition) {
    const { axes, foliage } = definition.development;
    return (
        definition.leaf.type === 'compound' &&
        foliage.arrangement !== 'rosette' &&
        Math.round(axes.axisCount) <= 1 &&
        Math.round(axes.branchCount) > 0
    );
}

/** Pitch from vertical with a bush's share of its rise above level. */
function levelOut(pitchDegrees: number) {
    return 90 - (90 - pitchDegrees) * CHUNKY_BUSH_FROND_RISE_SCALE;
}

/**
 * Rosettes grow their pitch from the first leaf to the last, so a chunky
 * rosette starts at the flattest pitch: its big outer leaves lie low and the
 * young ones stand up in the middle, like a head of lettuce.
 */
function getChunkyPitchRange(
    definition: PlantDefinition,
): PlantDefinition['development']['foliage']['pitchRangeDegrees'] {
    const { foliage } = definition.development;
    const [first, last] = foliage.pitchRangeDegrees;
    if (isChunkyBush(definition)) {
        return [levelOut(first), levelOut(last)];
    }
    if (isChunkyFrondLeafType(definition.leaf.type)) {
        return [
            first * CHUNKY_FROND_PITCH_SCALE,
            last * CHUNKY_FROND_PITCH_SCALE,
        ];
    }
    if (foliage.arrangement !== 'rosette') {
        return foliage.pitchRangeDegrees;
    }
    return [
        Math.max(first, last),
        Math.min(first, last, CHUNKY_ROSETTE_INNER_PITCH_DEGREES),
    ];
}

function getChunkyAxes(
    definition: PlantDefinition,
): PlantDefinition['development']['axes'] {
    const { axes } = definition.development;
    if (
        !definition.vegetable.enabled ||
        definition.development.reproduction.produceCount <= 0
    ) {
        return {
            ...axes,
            branchCount: scaleCount(axes.branchCount, 1),
            branchNodeCount: scaleCount(axes.branchNodeCount, 1),
            nodeCount: scaleCount(axes.nodeCount, 2),
        };
    }
    if (isChunkyBush(definition)) {
        return {
            ...axes,
            branchLengthScale:
                axes.branchLengthScale * CHUNKY_BUSH_BRANCH_LENGTH_SCALE,
        };
    }
    return axes;
}

const chunkyPlantDefinitionCache = new WeakMap<
    PlantDefinition,
    PlantDefinition
>();
const chunkyPlantDefinitions = new WeakSet<PlantDefinition>();

/**
 * The definition a plant is drawn from: a preset shaped into the chunky
 * look. Every plant is drawn this way, so shape a preset once, where it
 * enters the generator, and derive other variants, such as the dead one,
 * from the result. The result is cached per source definition, so the same
 * object comes back on every render and template, LOD and sprite caches
 * keyed by the definition stay warm; passing a result back in returns it.
 */
export function getChunkyPlantDefinition(
    definition: PlantDefinition,
): PlantDefinition {
    if (chunkyPlantDefinitions.has(definition)) {
        return definition;
    }
    const cached = chunkyPlantDefinitionCache.get(definition);
    if (cached) {
        return cached;
    }

    const { foliage } = definition.development;
    const frond = isChunkyFrondLeafType(definition.leaf.type);
    const rosette = foliage.arrangement === 'rosette' && !frond;
    const bush = isChunkyBush(definition);
    const chunkyDefinition: PlantDefinition = {
        ...definition,
        development: {
            ...definition.development,
            axes: getChunkyAxes(definition),
            foliage: {
                ...foliage,
                count: Math.max(
                    Math.min(foliage.count, CHUNKY_MIN_FOLIAGE_COUNT),
                    Math.round(foliage.count * CHUNKY_FOLIAGE_COUNT_SCALE),
                ),
                petioleLengthScale: getChunkyPetioleLengthScale(definition),
                pitchRangeDegrees: getChunkyPitchRange(definition),
                sizeRange: rosette
                    ? [
                          foliage.sizeRange[0] *
                              CHUNKY_ROSETTE_INNER_SIZE_SCALE,
                          foliage.sizeRange[1],
                      ]
                    : foliage.sizeRange,
            },
        },
        leaf: {
            ...definition.leaf,
            size:
                definition.leaf.size *
                (bush ? CHUNKY_BUSH_LEAF_SIZE_SCALE : CHUNKY_LEAF_SIZE_SCALE),
        },
    };
    chunkyPlantDefinitionCache.set(definition, chunkyDefinition);
    chunkyPlantDefinitions.add(chunkyDefinition);
    return chunkyDefinition;
}
