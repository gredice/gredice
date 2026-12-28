import * as THREE from 'three';
import { cropLeafPalette } from '../lib/cropPalette';
import { isStrapLikeLeafType } from '../lib/deadPlantDefinition';
import type { PlantDefinition } from '../lib/plant-definition-types';
import { getPlantLeafGeometry } from '../lib/plantLeafGeometry';
import {
    getPlantPartSupportPoints,
    measurePlantPartExtent,
    type PlantPartExtent,
} from '../lib/plantPartSupport';
import { getPlantVegetableGeometry } from '../lib/plantVegetableGeometry';
import { SeededRNG } from '../lib/rng';
import {
    getWitheredLeafTip,
    getWitheredLeafTipHeight,
    isMattedFrondLeafType,
} from '../lib/witheredLeafShape';
import type {
    DevelopmentalPlantGraph,
    PlantLeafOrgan,
    PlantOrgan,
    PlantProduceOrgan,
    PlantSegmentOrgan,
} from './developmentalPlantGraph';

/**
 * How a dead plant falls. It follows from the plant's own growth habit, so
 * every preset collapses in a way that still tells the species apart.
 */
type Collapse =
    /** No stem: rosettes and clumps flop outward onto the soil. */
    | 'flop'
    /** A soft stem on its own bends over and hangs back to the soil. */
    | 'fold'
    /** A stem under a single heavy head leans but still carries it. */
    | 'lean'
    /** Trailing vines and basal stems lie down where they grew. */
    | 'sprawl'
    /** A stem tied to its stake stays up as a dry stalk with a limp tip. */
    | 'stand'
    /** Woody stems keep their shape and only lose their leaves. */
    | 'wood';

type LeafFate =
    /** Dropped onto the soil around the plant. */
    | 'fallen'
    /** Lying on the soil, still attached. */
    | 'flopped'
    /** Rotted away. */
    | 'gone'
    /** Hanging limp from its stem. */
    | 'hanging'
    /** Half up, bent over partway. */
    | 'stooped';

/** Shares of a plant's leaves by fate; the rest hang, or flop on the soil. */
interface LeafLoss {
    fallen: number;
    gone: number;
    stooped: number;
}

const leafLosses: Record<Collapse, LeafLoss> = {
    flop: { fallen: 0, gone: 0, stooped: 0.32 },
    fold: { fallen: 0.28, gone: 0.08, stooped: 0 },
    lean: { fallen: 0.35, gone: 0.05, stooped: 0 },
    sprawl: { fallen: 0, gone: 0.06, stooped: 0.35 },
    stand: { fallen: 0.32, gone: 0.12, stooped: 0 },
    wood: { fallen: 0.34, gone: 0.3, stooped: 0 },
};

/** Leaves of a stemmed plant that is too low to show its stems. */
const moundLeafLoss: LeafLoss = { fallen: 0.12, gone: 0, stooped: 0.3 };

/** Share of its thickness a stem or side branch keeps as it dries. */
const stemRadiusScales: Record<Collapse, number> = {
    flop: 0.62,
    fold: 0.66,
    lean: 0.72,
    sprawl: 0.6,
    stand: 0.72,
    wood: 0.92,
};
/** The same for a leaf stalk, runner or tendril. */
const STALK_RADIUS_SCALE = 0.55;

/**
 * Stalks, runners, tendrils and soft side shoots shorter than this, in plant
 * units, are not drawn on a dead plant. Every stem has a minimum width on
 * screen (`PLANT_STEM_MIN_WORLD_RADIUS`), so on a small herb each of them is
 * as thick as the main stem. Living leaves hide that; shrivelled ones do
 * not, and the plant would turn into a pile of tubes. Its leaves reach back
 * to the stem or crown instead.
 */
const MIN_STALK_LENGTH = 0.3;
const MIN_SIDE_SHOOT_LENGTH = 0.24;
/**
 * The same for the main stems of low cushion herbs like thyme, by the
 * plant's height: a dead one is a small mound of dry leaves.
 */
const MIN_STEM_HEIGHT = 0.52;
/** Plants up to this height hunch over instead of falling in a wide arch. */
const SMALL_PLANT_HEIGHT = 1.3;
/** Smallest dry leaf on a stem, so it still shows past the stem's girth. */
const MIN_STEM_LEAF_SIZE = 0.18;

/** Share of a plant's fruit that has dropped off its stem. */
const FALLEN_PRODUCE_SHARE = 0.6;
/** Height of a part's centre line where it lies on the soil, plant units. */
const SOIL_CLEARANCE = 0.02;
/** How far a dry blade may press into the soil, in plant units. */
const LEAF_SOIL_DEPTH = 0.005;
/** Most a dry leaf is tipped from its pose to settle on the soil, radians. */
const LEAF_SETTLE_LIMIT = 1;
/** Tips tried on the way there, then halved twice around the best one. */
const LEAF_SETTLE_STEP = 0.1;
/** How much of its sideways lean a leaf keeps once it lies on the soil. */
const SETTLED_LEAF_LEAN = 0.4;
/** Share of its own depth a fruit on the soil has pressed into it. */
const PRODUCE_SOIL_DEPTH = 0.1;
/** Farthest a leaf or fruit drops from the plant, in plant units. */
const FALL_RADIUS_LIMIT = 0.36;
/**
 * A bed grows tomatoes about five fields tall. Folded over at full length
 * one would bury its neighbours, so tall stems shrivel to about this length
 * and bend within this radius, and the heap stays on its own field.
 */
const FOLDED_STEM_LENGTH = 2.2;
const FOLD_RADIUS_LIMIT = 0.42;
/** Pitch from vertical of a folded stem's hanging end, in radians. */
const FOLDED_STEM_PITCH = 2.7;
/** The same for a small plant that hunches over. */
const HUNCHED_STEM_PITCH = 2.3;
/**
 * The leaves of tall plants are as long as a field is wide, and a heap of
 * them would lie across the neighbours and through the wall of the bed. A
 * plant's longest leaf, with its stalk, shrivels to this length and the
 * others with it. A limp leaf curls back rather than reach past the heap.
 */
const LONGEST_DRY_LEAF = 1.1;
const HEAP_RADIUS = 0.76;
/** Width a frond's ragged dry blade gains over a plain leaf's. */
const MATTED_FROND_WIDTH = 1.35;

const LEVEL = Math.PI / 2;
const UP = new THREE.Vector3(0, 1, 0);
const ORIGIN = new THREE.Vector3();

/** Unit vector `pitch` from straight up, turned by `azimuth` like the graph. */
function toDirection(pitch: number, azimuth: number) {
    return new THREE.Vector3(
        Math.sin(azimuth) * Math.sin(pitch),
        Math.cos(pitch),
        Math.cos(azimuth) * Math.sin(pitch),
    );
}

function getPitch(vector: THREE.Vector3) {
    return vector.angleTo(UP);
}

function getAzimuth(vector: THREE.Vector3) {
    return Math.atan2(vector.x, vector.z);
}

/** Length of the longest living leaf, from the stem to its tip. */
function getLongestLeaf(graph: DevelopmentalPlantGraph, leafTipLength: number) {
    const stalkLengths = new Map<string, number>();
    let longest = 0;
    for (const organ of graph.organs) {
        if (organ.type === 'petiole') {
            stalkLengths.set(organ.id, getMatureLength(organ));
        } else if (organ.type === 'leaf') {
            longest = Math.max(
                longest,
                (stalkLengths.get(organ.parentId ?? '') ?? 0) +
                    organ.transform.scale[1] * organ.health * leafTipLength,
            );
        }
    }
    return longest;
}

/** Full-grown length of a stem or stalk, whatever its growth stage. */
function getMatureLength(organ: PlantSegmentOrgan) {
    return Math.hypot(
        organ.end[0] - organ.start[0],
        organ.end[1] - organ.start[1],
        organ.end[2] - organ.start[2],
    );
}

function getCollapse(definition: PlantDefinition): Collapse {
    const { architecture, axes, reproduction } = definition.development;
    if (architecture === 'rosette' || architecture === 'clump') {
        return 'flop';
    }
    switch (axes.habit) {
        case 'woody':
            return 'wood';
        case 'basal':
        case 'prostrate':
            return 'sprawl';
        case 'climbing':
        case 'upright':
            if (axes.mainStemHorizontalScale !== undefined) {
                return 'stand';
            }
            return definition.vegetable.enabled &&
                reproduction.produceCount > 0 &&
                reproduction.site === 'terminal'
                ? 'lean'
                : 'fold';
    }
}

/**
 * How deep a leaf reaches below its node at a pitch, once it is scaled and
 * twisted about its own length. Turning it to an azimuth changes no height,
 * so settling a leaf only needs this.
 */
function getLeafDepths(
    support: Float32Array,
    scale: THREE.Vector3,
    twist: number,
) {
    const count = support.length / 3;
    const along = new Float32Array(count);
    const across = new Float32Array(count);
    const cos = Math.cos(twist);
    const sin = Math.sin(twist);
    for (let index = 0; index < count; index += 1) {
        const x = (support[index * 3] ?? 0) * scale.x;
        const z = (support[index * 3 + 2] ?? 0) * scale.z;
        along[index] = (support[index * 3 + 1] ?? 0) * scale.y;
        across[index] = z * cos - x * sin;
    }
    return (pitch: number) => {
        const up = Math.cos(pitch);
        const down = Math.sin(pitch);
        let lowest = 0;
        for (let index = 0; index < count; index += 1) {
            lowest = Math.min(
                lowest,
                (along[index] ?? 0) * up - (across[index] ?? 0) * down,
            );
        }
        return lowest;
    };
}

/** Whether a fruit is longer along its own axis than it is wide. */
function isLongProduce(support: Float32Array) {
    let length = 0;
    let width = 0;
    for (let offset = 0; offset < support.length; offset += 3) {
        length = Math.max(length, Math.abs(support[offset + 1] ?? 0));
        width = Math.max(
            width,
            Math.hypot(support[offset] ?? 0, support[offset + 2] ?? 0),
        );
    }
    return length > width;
}

interface StemPlace {
    /** Azimuth the whole axis falls toward. */
    lean: number;
    /** Middle of the segment along its stem, 0 at the base and 1 at the tip. */
    progress: number;
}

/** Places every stem segment along its own axis or side branch. */
function placeStems(
    graph: DevelopmentalPlantGraph,
    singleAxisLean: number | null,
) {
    interface Chain {
        count: number;
        lean: number;
        type: PlantOrgan['type'];
    }
    const chainByOrganId = new Map<string, { chain: Chain; index: number }>();
    for (const organ of graph.organs) {
        if (organ.type !== 'internode' && organ.type !== 'branch') {
            continue;
        }
        const parent = organ.parentId
            ? chainByOrganId.get(organ.parentId)
            : undefined;
        const chain =
            parent?.chain.type === organ.type
                ? parent.chain
                : {
                      count: 0,
                      lean:
                          singleAxisLean !== null && organ.type === 'internode'
                              ? singleAxisLean
                              : Math.atan2(
                                    organ.end[0] - organ.start[0],
                                    organ.end[2] - organ.start[2],
                                ),
                      type: organ.type,
                  };
        chainByOrganId.set(organ.id, { chain, index: chain.count });
        chain.count += 1;
    }
    const places = new Map<string, StemPlace>();
    for (const [organId, { chain, index }] of chainByOrganId) {
        places.set(organId, {
            lean: chain.lean,
            progress: (index + 0.5) / chain.count,
        });
    }
    return places;
}

export interface DeadPlantSegment {
    end: THREE.Vector3;
    /** Share of the living stem's thickness that is left. */
    radiusScale: number;
    start: THREE.Vector3;
}

export interface DeadPlantLeaf {
    color: THREE.Color;
    /** Where the whole blade lies, for the size of the plant's far cards. */
    extent: PlantPartExtent;
    matrix: THREE.Matrix4;
}

export interface DeadPlantProduce {
    color: THREE.Color;
    matrix: THREE.Matrix4;
    position: THREE.Vector3;
}

/**
 * The pose of a dead plant. It takes the organ graph of the living plant and
 * lets it collapse: every stem, stalk, leaf and fruit gets a new direction,
 * and the builder carries the parts attached to it along, so the plant stays
 * in one piece without a second skeleton for any of the presets. Everything
 * comes to rest on the soil, never below it: leaves and fruit are rested by
 * their own shape, not by their centre line.
 *
 * The pose only depends on the graph's seed and organ ids, so the near
 * plant, its sprite and its far card all show the same heap.
 */
export function createDeadPlantPose(
    graph: DevelopmentalPlantGraph,
    definition: PlantDefinition,
) {
    const collapse = getCollapse(definition);
    const { axes } = definition.development;
    const style = definition.style ?? 'default';
    const leafType = definition.leaf.type;
    const strap = isStrapLikeLeafType(leafType);
    // A tomato frond keeps its stalk with big leaflets along it; the small
    // leaflets of a carrot or parsley frond mat into a single ragged blade.
    const frond = leafType === 'compound' && style === 'chunky';
    const mattedFrond = isMattedFrondLeafType(leafType);
    const leafTip = getWitheredLeafTip(leafType, style);
    const leafTipHeight = getWitheredLeafTipHeight(leafType, style);
    const leafSupport = getPlantPartSupportPoints(
        getPlantLeafGeometry(leafType, 'full', style, 'dead'),
    );
    const organById = new Map(graph.organs.map((organ) => [organ.id, organ]));
    const createRng = (id: string) =>
        new SeededRNG(`${graph.seed}:${graph.plantKey}:dead:${id}`);

    const places = placeStems(
        graph,
        Math.round(axes.axisCount) <= 1
            ? createRng('lean').nextRange(0, Math.PI * 2)
            : null,
    );
    const stemLength = Math.max(
        definition.height * axes.internodeLengthScale,
        0.01,
    );
    const small = definition.height <= SMALL_PLANT_HEIGHT;
    const drawsStems =
        collapse === 'wood' || definition.height > MIN_STEM_HEIGHT;
    const foldScale = small
        ? 0.82
        : THREE.MathUtils.clamp(FOLDED_STEM_LENGTH / stemLength, 0.5, 0.82);
    const foldedLength = stemLength * foldScale;
    const archShare =
        Math.min(foldedLength * 0.6, FOLD_RADIUS_LIMIT * FOLDED_STEM_PITCH) /
        foldedLength;
    const archStart = (1 - archShare) * 0.3;
    const fallRadius = Math.min(
        FALL_RADIUS_LIMIT,
        definition.height * 0.4 + definition.leaf.size * 0.6,
    );
    const leafShrink = Math.min(
        1,
        LONGEST_DRY_LEAF /
            Math.max(getLongestLeaf(graph, leafTip.y), LONGEST_DRY_LEAF),
    );
    const leafGrowth =
        collapse === 'flop' || strap
            ? 1
            : Math.max(1, MIN_STEM_LEAF_SIZE / definition.leaf.size);
    const lies = collapse === 'flop' || collapse === 'sprawl' || !drawsStems;
    const loss =
        drawsStems || collapse === 'flop'
            ? leafLosses[collapse]
            : moundLeafLoss;
    const dryColor = new THREE.Color(cropLeafPalette.dry);
    const crumpledColor = new THREE.Color(cropLeafPalette.crumpled);
    const leafColor = new THREE.Color(definition.leaf.color);
    const variationColor = strap ? crumpledColor : dryColor;

    const directionByOrganId = new Map<string, THREE.Vector3>();
    const fateByOrganId = new Map<string, LeafFate>();
    /** Living length of the stalks that are not drawn. */
    const witheredStalks = new Map<string, number>();

    /** Lays a straight part down where it would otherwise dig into the soil. */
    const settle = (
        start: THREE.Vector3,
        pitch: number,
        azimuth: number,
        length: number,
    ) => {
        const end = toDirection(pitch, azimuth)
            .multiplyScalar(length)
            .add(start);
        if (end.y >= SOIL_CLEARANCE) {
            return end;
        }
        const drop = SOIL_CLEARANCE - start.y;
        const reach = Math.sqrt(Math.max(length * length - drop * drop, 0));
        return new THREE.Vector3(
            start.x + Math.sin(azimuth) * reach,
            SOIL_CLEARANCE,
            start.z + Math.cos(azimuth) * reach,
        );
    };

    /**
     * Pitch at which a drooping leaf's tip just touches the soil. `tip` is
     * the tip in leaf space and `twist` the leaf's turn around its midrib. A
     * larger pitch would push the tip into the soil.
     */
    const getRestingPitch = (
        height: number,
        tip: { y: number; z: number },
        twist: number,
    ) => {
        const drop = tip.z * Math.cos(twist);
        const reach = Math.max(Math.hypot(tip.y, drop), 0.0001);
        const above = Math.max(height - SOIL_CLEARANCE, 0);
        return (
            Math.acos(THREE.MathUtils.clamp(-above / reach, -1, 1)) -
            Math.atan2(drop, tip.y)
        );
    };

    /** Everything but a woody plant's branches comes down onto its heap. */
    const joinsHeap = (fate?: LeafFate) =>
        collapse !== 'wood' || fate === 'fallen';

    /**
     * Turns a limp part, `reach` long seen from above, just far enough for
     * its tip to stay on the heap around the foot of the plant.
     */
    const turnToHeap = (
        start: THREE.Vector3,
        azimuth: number,
        reach: number,
    ) => {
        const distance = Math.hypot(start.x, start.z);
        if (distance * reach === 0) {
            return azimuth;
        }
        const outward = getAzimuth(start);
        const turn =
            THREE.MathUtils.euclideanModulo(
                azimuth - outward + Math.PI,
                Math.PI * 2,
            ) - Math.PI;
        const smallestTurn = Math.acos(
            THREE.MathUtils.clamp(
                (HEAP_RADIUS ** 2 - distance ** 2 - reach ** 2) /
                    (2 * distance * reach),
                -1,
                1,
            ),
        );
        return Math.abs(turn) >= smallestTurn
            ? azimuth
            : outward + (turn < 0 ? -smallestTurn : smallestTurn);
    };

    /** A resting place on the soil near the foot of the plant. */
    const dropToSoil = (rng: SeededRNG, azimuth: number, radius: number) => {
        const angle = azimuth + rng.nextRange(-0.8, 0.8);
        const distance = radius * Math.sqrt(rng.nextRange(0.06, 1));
        return new THREE.Vector3(
            Math.sin(angle) * distance,
            SOIL_CLEARANCE + rng.nextRange(0, 0.025),
            Math.cos(angle) * distance,
        );
    };

    const resolveFate = (rng: SeededRNG): LeafFate => {
        const roll = rng.nextFloat();
        if (roll < loss.gone) return 'gone';
        if (roll < loss.gone + loss.fallen) return 'fallen';
        if (lies) {
            return roll < loss.gone + loss.fallen + loss.stooped
                ? 'stooped'
                : 'flopped';
        }
        return 'hanging';
    };

    const poseMainStem = (
        rng: SeededRNG,
        living: THREE.Vector3,
        { lean, progress }: StemPlace,
    ) => {
        const pitch = getPitch(living);
        const azimuth = getAzimuth(living);
        switch (collapse) {
            case 'fold': {
                const fold = small
                    ? THREE.MathUtils.smoothstep(progress, 0.1, 0.95)
                    : THREE.MathUtils.smoothstep(
                          progress,
                          archStart,
                          archStart + archShare,
                      );
                return {
                    azimuth: lean + rng.nextRange(-0.24, 0.24),
                    pitch:
                        THREE.MathUtils.lerp(
                            0.16,
                            small ? HUNCHED_STEM_PITCH : FOLDED_STEM_PITCH,
                            fold,
                        ) + rng.nextRange(-0.14, 0.14),
                    scale: foldScale,
                };
            }
            case 'lean':
                return {
                    azimuth: lean + rng.nextRange(-0.12, 0.12),
                    pitch: 0.14 + progress * 0.5,
                    scale: 0.8,
                };
            case 'stand': {
                const droop = THREE.MathUtils.smoothstep(progress, 0.72, 1);
                return {
                    azimuth: droop > 0 ? lean : azimuth,
                    pitch: THREE.MathUtils.lerp(pitch, 2.3, droop),
                    scale: 0.94,
                };
            }
            case 'wood':
                return { azimuth, pitch: pitch + 0.2 * progress, scale: 0.98 };
            default:
                return {
                    azimuth: azimuth + rng.nextRange(-0.28, 0.28),
                    pitch: THREE.MathUtils.lerp(1.2, 1.65, progress),
                    scale: axes.habit === 'basal' ? 0.62 : 0.8,
                };
        }
    };

    const poseSideShoot = (
        rng: SeededRNG,
        living: THREE.Vector3,
        { progress }: StemPlace,
    ) => {
        const pitch = getPitch(living);
        const azimuth = getAzimuth(living);
        switch (collapse) {
            case 'wood':
                return {
                    azimuth,
                    pitch: pitch + 0.18 + 0.28 * progress,
                    scale: 0.96,
                };
            case 'sprawl':
                return {
                    azimuth: azimuth + rng.nextRange(-0.3, 0.3),
                    pitch: LEVEL,
                    scale: 0.8,
                };
            default:
                return {
                    azimuth: azimuth + rng.nextRange(-0.3, 0.3),
                    pitch:
                        THREE.MathUtils.lerp(
                            Math.max(pitch, 1.75),
                            2.75,
                            progress,
                        ) + rng.nextRange(-0.18, 0.18),
                    scale: collapse === 'fold' ? foldScale : 0.8,
                };
        }
    };

    /** Tip of a frond seen from the foot of its stalk, in plant units. */
    const getFrondTip = (stalk: PlantSegmentOrgan, stalkLength: number) => {
        const leaf = stalk.children
            .map((id) => organById.get(id))
            .find((organ) => organ?.type === 'leaf');
        const size =
            leaf?.type === 'leaf'
                ? leaf.transform.scale[1] * leaf.health * leafShrink * 0.8
                : 0;
        return { y: stalkLength + leafTip.y * size, z: leafTip.z * size };
    };

    const poseStalk = (
        organ: PlantSegmentOrgan,
        rng: SeededRNG,
        fate: LeafFate,
        start: THREE.Vector3,
        living: THREE.Vector3,
    ) => {
        const scale = (frond ? 0.76 : 0.85) * leafShrink;
        const length = living.length() * scale;
        const azimuth =
            getAzimuth(living) +
            (fate === 'fallen'
                ? rng.nextRange(-2.6, 2.6)
                : rng.nextRange(-0.35, 0.35));
        if (!frond) {
            const pitch = {
                fallen: LEVEL,
                flopped: rng.nextRange(1.35, 1.52),
                gone: LEVEL,
                hanging: rng.nextRange(1.7, 2.4),
                stooped: rng.nextRange(0.45, 0.9),
            }[fate];
            return {
                azimuth: joinsHeap(fate)
                    ? turnToHeap(start, azimuth, length * Math.sin(pitch))
                    : azimuth,
                pitch,
                scale,
            };
        }

        // The leaflets of a frond sit along its stalk, so the whole frond
        // is laid down at once, with its tip on the soil.
        const tip = getFrondTip(organ, length);
        const resting = getRestingPitch(start.y, tip, 0);
        const pitch = {
            fallen: resting,
            flopped: resting - rng.nextRange(0, 0.18),
            gone: resting,
            hanging: Math.min(resting, rng.nextRange(1.9, 2.6)),
            stooped: Math.min(resting, rng.nextRange(0.5, 0.85)),
        }[fate];
        return {
            azimuth: joinsHeap(fate)
                ? turnToHeap(start, azimuth, tip.y * Math.sin(pitch))
                : azimuth,
            pitch,
            scale,
        };
    };

    const poseBlade = (
        rng: SeededRNG,
        fate: LeafFate,
        height: number,
        scale: THREE.Vector3,
        stalked: boolean,
    ) => {
        const twist = (() => {
            const lean = rng.nextRange(-0.45, 0.45);
            const flipped = rng.nextFloat() < 0.5;
            if (fate === 'flopped' && strap) {
                // A snapped strap leaf lies half on its side, so its kink
                // bends along the soil and its flat face still shows.
                return (flipped ? -1.25 : 1.25) + lean * 0.6;
            }
            // Half of the fallen leaves land on their backs.
            return fate === 'fallen' && flipped ? Math.PI + lean : lean;
        })();
        if (Math.cos(twist) < 0) {
            return { pitch: LEVEL, twist };
        }

        const resting = getRestingPitch(
            height,
            { y: leafTip.y * scale.y, z: leafTip.z * scale.z },
            twist,
        );
        const pitch = {
            fallen: resting,
            flopped: resting - rng.nextRange(0, 0.12),
            gone: resting,
            hanging: Math.min(resting, rng.nextRange(1.5, 2.2)),
            stooped: Math.min(
                resting,
                strap
                    ? rng.nextRange(0.2, 0.6)
                    : stalked
                      ? rng.nextRange(1.15, 1.65)
                      : rng.nextRange(0.3, 0.7),
            ),
        }[fate];
        return { pitch, twist };
    };

    /** Size of a dry leaf, stretched over the stalk it no longer shows. */
    const getLeafScale = (
        organ: PlantLeafOrgan,
        rng: SeededRNG,
        witheredStalk: number,
    ) => {
        const size =
            organ.health * leafShrink * leafGrowth * rng.nextRange(0.82, 1);
        const scale = new THREE.Vector3(
            ...organ.transform.scale,
        ).multiplyScalar(size);
        if (style === 'chunky') {
            // Flat leaves are centred on their node and cover the stalk as
            // they are; chunky ones only start there.
            scale.y += (witheredStalk * leafShrink * 0.85) / leafTipHeight;
        }
        if (mattedFrond && style === 'chunky') {
            scale.x *= MATTED_FROND_WIDTH;
            scale.z *= MATTED_FROND_WIDTH;
        }
        return scale;
    };

    return {
        /**
         * New ends of a stem, side branch or stalk whose living direction
         * and length are `living`; null when it is not drawn.
         */
        poseSegment(
            organ: PlantSegmentOrgan,
            start: THREE.Vector3,
            living: THREE.Vector3,
        ): DeadPlantSegment | null {
            const rng = createRng(organ.id);
            const length = living.length();
            let from = start;
            let pose: { azimuth: number; pitch: number; scale: number };
            switch (organ.type) {
                case 'petiole': {
                    const fate = resolveFate(rng);
                    fateByOrganId.set(organ.id, fate);
                    if (
                        mattedFrond ||
                        getMatureLength(organ) < MIN_STALK_LENGTH
                    ) {
                        witheredStalks.set(organ.id, length);
                        return null;
                    }
                    if (fate === 'gone') {
                        return null;
                    }
                    if (fate === 'fallen') {
                        from = dropToSoil(
                            rng,
                            getAzimuth(living),
                            fallRadius * (frond ? 0.5 : 0.8),
                        );
                    }
                    pose = poseStalk(organ, rng, fate, from, living);
                    break;
                }
                case 'runner':
                case 'tendril':
                    if (getMatureLength(organ) < MIN_STALK_LENGTH) {
                        return null;
                    }
                    pose = {
                        azimuth: getAzimuth(living),
                        pitch: rng.nextRange(2.1, 2.7),
                        scale: 0.8,
                    };
                    break;
                default: {
                    const sideShoot = organ.type === 'branch';
                    if (
                        !drawsStems ||
                        (sideShoot &&
                            collapse !== 'wood' &&
                            getMatureLength(organ) < MIN_SIDE_SHOOT_LENGTH)
                    ) {
                        return null;
                    }
                    const place = places.get(organ.id) ?? {
                        lean: getAzimuth(living),
                        progress: 0,
                    };
                    pose = sideShoot
                        ? poseSideShoot(rng, living, place)
                        : poseMainStem(rng, living, place);
                    if (joinsHeap()) {
                        pose.azimuth = turnToHeap(
                            from,
                            pose.azimuth,
                            length * pose.scale * Math.sin(pose.pitch),
                        );
                    }
                }
            }
            const end = settle(
                from,
                pose.pitch,
                pose.azimuth,
                length * pose.scale,
            );
            if (length > 0) {
                directionByOrganId.set(
                    organ.id,
                    end.clone().sub(from).normalize(),
                );
            }
            return {
                end,
                radiusScale:
                    organ.type === 'internode' || organ.type === 'branch'
                        ? stemRadiusScales[collapse]
                        : STALK_RADIUS_SCALE,
                start: from,
            };
        },

        /** A dry leaf at the end of its stalk; null when it is gone. */
        poseLeaf(
            organ: PlantLeafOrgan,
            position: THREE.Vector3,
        ): DeadPlantLeaf | null {
            const rng = createRng(organ.id);
            const parentId = organ.parentId ?? '';
            const fate = fateByOrganId.get(parentId) ?? resolveFate(rng);
            if (fate === 'gone') {
                return null;
            }

            const witheredStalk = witheredStalks.get(parentId);
            const stalked =
                fateByOrganId.has(parentId) && witheredStalk === undefined;
            const azimuth = organ.transform.rotationRadians[1];
            const scale = getLeafScale(organ, rng, witheredStalk ?? 0);
            const stalkDirection = directionByOrganId.get(parentId);
            const from =
                fate === 'fallen' && !stalked
                    ? dropToSoil(rng, azimuth, fallRadius)
                    : position;
            const pose = (() => {
                if (frond && stalked && stalkDirection) {
                    return {
                        azimuth: getAzimuth(stalkDirection),
                        pitch: getPitch(stalkDirection),
                        twist: rng.nextRange(-0.3, 0.3),
                    };
                }
                const turned =
                    azimuth +
                    (fate === 'fallen'
                        ? rng.nextRange(-2.6, 2.6)
                        : rng.nextRange(-0.4, 0.4));
                const blade = poseBlade(rng, fate, from.y, scale, stalked);
                return {
                    ...blade,
                    azimuth: joinsHeap(fate)
                        ? turnToHeap(
                              from,
                              turned,
                              leafTip.y * scale.y * Math.sin(blade.pitch),
                          )
                        : turned,
                };
            })();
            const place = (pitch: number, twist: number, lift: number) => {
                const matrix = new THREE.Matrix4().compose(
                    lift > 0 ? from.clone().setY(from.y + lift) : from,
                    new THREE.Quaternion()
                        .setFromEuler(
                            new THREE.Euler(pitch, pose.azimuth, 0, 'YXZ'),
                        )
                        .multiply(
                            new THREE.Quaternion().setFromAxisAngle(UP, twist),
                        ),
                    scale,
                );
                return {
                    extent: measurePlantPartExtent(leafSupport, matrix),
                    matrix,
                };
            };
            let placed = place(pose.pitch, pose.twist, 0);
            if (placed.extent.bottom < -LEAF_SOIL_DEPTH) {
                // A dry blade is wide, rolled and twisted, so its rims and
                // its far end reach lower than its midrib. A leaf that would
                // dip into the soil settles on it instead: it lies flatter
                // on its side and tips over until it rests on its lowest
                // points, and what the soil still holds up lifts it off its
                // node.
                const flat = Math.cos(pose.twist) < 0 ? Math.PI : 0;
                const twist = strap
                    ? pose.twist
                    : flat +
                      Math.atan2(
                          Math.sin(pose.twist - flat),
                          Math.cos(pose.twist - flat),
                      ) *
                          SETTLED_LEAF_LEAN;
                const lowest = getLeafDepths(leafSupport, scale, twist);
                const getLift = (pitch: number) =>
                    Math.max(0, -LEAF_SOIL_DEPTH - from.y - lowest(pitch));
                // The smallest tip that frees it, or else the pose that
                // lifts it least.
                let pitch = pose.pitch;
                let lift = getLift(pitch);
                const tryTip = (candidate: number) => {
                    const needed = getLift(candidate);
                    if (needed < lift - 0.0001) {
                        lift = needed;
                        pitch = candidate;
                    }
                };
                for (
                    let tip = LEAF_SETTLE_STEP;
                    tip <= LEAF_SETTLE_LIMIT + 0.001 && lift > 0;
                    tip += LEAF_SETTLE_STEP
                ) {
                    tryTip(pose.pitch - tip);
                    tryTip(pose.pitch + tip);
                }
                for (const step of [
                    LEAF_SETTLE_STEP / 2,
                    LEAF_SETTLE_STEP / 4,
                ]) {
                    if (lift > 0) {
                        const best = pitch;
                        tryTip(best - step);
                        tryTip(best + step);
                    }
                }
                placed = place(pitch, twist, lift);
            }
            const color = leafColor
                .clone()
                .lerp(variationColor, rng.nextRange(0, 0.45))
                .offsetHSL(
                    rng.nextRange(-0.012, 0.008),
                    rng.nextRange(-0.01, 0.05),
                    rng.nextRange(-0.03, 0.02),
                );
            return { color, ...placed };
        },

        /**
         * Shrivelled produce, hanging on or dropped onto the soil. `growth`
         * is the share of its full size it is drawn at.
         */
        poseProduce(
            organ: PlantProduceOrgan,
            position: THREE.Vector3,
            livingColor: THREE.Color,
            growth: number,
        ): DeadPlantProduce {
            const rng = createRng(organ.id);
            const size = organ.transform.scale[0];
            const [pitch, azimuth, roll] = organ.transform.rotationRadians;
            const quaternion = new THREE.Quaternion().setFromEuler(
                new THREE.Euler(pitch, azimuth, roll, 'YXZ'),
            );
            // Red and purple fruit only fades, but green fruit would still
            // look alive, so it yellows like an overripe cucumber.
            const green =
                livingColor.g > Math.max(livingColor.r, livingColor.b);
            const color = livingColor
                .clone()
                .lerp(green ? dryColor : crumpledColor, green ? 0.8 : 0.6);
            if (organ.type === 'root') {
                return {
                    color,
                    matrix: new THREE.Matrix4().compose(
                        position,
                        quaternion,
                        new THREE.Vector3(0.92, 0.9, 0.92).multiplyScalar(size),
                    ),
                    position,
                };
            }

            const scale = new THREE.Vector3(0.72, 0.82, 0.72).multiplyScalar(
                size,
            );
            const support = getPlantPartSupportPoints(
                getPlantVegetableGeometry(organ.produceType, 'full'),
            );
            /**
             * Height of the fruit's centre where it rests on the soil, turned
             * like this: it lies on its own lowest point, pressed in a little.
             */
            const getRestHeight = (turn: THREE.Quaternion) =>
                -measurePlantPartExtent(
                    support,
                    new THREE.Matrix4().compose(ORIGIN, turn, scale),
                    growth,
                ).bottom *
                (1 - PRODUCE_SOIL_DEPTH);
            const stemDirection = organ.parentId
                ? directionByOrganId.get(organ.parentId)
                : undefined;
            if (collapse === 'lean' && stemDirection) {
                quaternion.premultiply(
                    new THREE.Quaternion().setFromUnitVectors(
                        UP,
                        stemDirection,
                    ),
                );
                scale.set(0.88, 0.8, 0.88).multiplyScalar(size);
                return {
                    color,
                    matrix: new THREE.Matrix4().compose(
                        position,
                        quaternion,
                        scale,
                    ),
                    position,
                };
            }

            const attached =
                stemDirection !== undefined &&
                collapse !== 'sprawl' &&
                rng.nextFloat() >= FALLEN_PRODUCE_SHARE;
            const place = position.clone();
            if (attached) {
                place.y = Math.max(place.y, getRestHeight(quaternion));
            } else {
                // The fruit of a sprawling plant grew on the soil and stays
                // where it lay; any other has dropped off its stem.
                const sprawled = collapse === 'sprawl';
                if (organ.parentId !== null && !sprawled) {
                    place.copy(
                        dropToSoil(
                            rng,
                            azimuth + rng.nextRange(-1.2, 1.2),
                            fallRadius * 0.85 + size * 0.15,
                        ),
                    );
                }
                // A pumpkin sits as it grew. Anything long, or fallen, ends
                // up on its side.
                if (!sprawled || isLongProduce(support)) {
                    quaternion.setFromEuler(
                        new THREE.Euler(
                            LEVEL + rng.nextRange(-0.25, 0.25),
                            azimuth + rng.nextRange(-1.4, 1.4),
                            0,
                            'YXZ',
                        ),
                    );
                }
                place.y = getRestHeight(quaternion);
            }
            return {
                color,
                matrix: new THREE.Matrix4().compose(place, quaternion, scale),
                position: place,
            };
        },
    };
}
