import type { BlockData } from '@gredice/client';
import {
    type ActiveDragPreviewTransform,
    findActiveDragPreviewTargetOffset,
} from '../../dragPreviewIdentity';
import type { Block } from '../../types/Block';
import type { GardenStack } from '../../types/Stack';
import { getRaisedBedFootprintSegments } from '../../utils/raisedBedBlocks';
import { getStackHeight } from '../../utils/stackHeightCore';
import { chunkInstanceKey } from '../chunkedMeshGeometry';
import { isMulchBlockName } from '../raisedBed/mulchPatchGeometry';
import {
    mod4,
    resolveTerrainColumn,
    rotateQuarter,
    sideOffsets,
    type TerrainColumnBlock,
    terrainBlockSideHeights,
    terrainTopY,
} from '../terrainRim/terrainShapes';
import type { TerrainVergePlacement } from '../terrainRim/terrainVergePlacements';
import { isWaterBlockName } from '../waterBlockNames';
import { resolveGroundDecorationSurface } from './groundDecorationConfig';

type MeadowBox = Readonly<{
    halfWidth: number;
    halfDepth: number;
    offsetX?: number;
    offsetZ?: number;
}>;

type MeadowFootprint = Readonly<
    {
        lowCover?: boolean;
        span?: readonly [width: number, depth: number];
    } & (
        | { radius: number; offsetX?: number; offsetZ?: number }
        | MeadowBox
        | { parts: readonly MeadowBox[] }
    )
>;

// Both carts share the same low trim, large wheels and front casters.
const cart: MeadowFootprint = {
    halfWidth: 1.16,
    halfDepth: 0.56,
    span: [3, 2],
    lowCover: true,
};

// Keep grass clear of overhanging parts too, even where the shadow core
// only covers the feet. Offsets and half sizes are in the prop's local frame.
const meadowFootprints = new Map<string, MeadowFootprint>([
    // The paving meets all four edges. The planks run along local Z.
    ['StoneWalkway', { halfWidth: 0.5, halfDepth: 0.5, lowCover: true }],
    ['WoodenWalkway', { halfWidth: 0.43, halfDepth: 0.489, lowCover: true }],
    [
        'FallenLog',
        { halfWidth: 0.92, halfDepth: 0.24, offsetX: 0.5, lowCover: true },
    ],
    [
        'WinterSteppingStones',
        {
            // Include the blue lips, leaving grass between the two treads.
            parts: [
                {
                    halfWidth: 0.35,
                    halfDepth: 0.18,
                    offsetX: -0.045,
                    offsetZ: -0.255,
                },
                {
                    halfWidth: 0.345,
                    halfDepth: 0.18,
                    offsetX: 0.05,
                    offsetZ: 0.258,
                },
            ],
            lowCover: true,
        },
    ],
    // World extents after the summer entities' model scales, including
    // the chair's rear rail, towel fringe and outer inflatable ring.
    [
        'BeachChair',
        {
            halfWidth: 0.3,
            halfDepth: 0.45,
            offsetZ: -0.043,
            lowCover: true,
        },
    ],
    [
        'BeachTowelStriped',
        { halfWidth: 0.75, halfDepth: 0.282, lowCover: true },
    ],
    ['InflatablePoolSmall', { radius: 0.59, lowCover: true }],
    ['SummerHat', { radius: 0.398, lowCover: true }],
    [
        'PaintRoller',
        {
            // Roller, handle and the steel frame arching between them.
            parts: [
                {
                    halfWidth: 0.308,
                    halfDepth: 0.092,
                    offsetX: -0.038,
                    offsetZ: 0.275,
                },
                {
                    halfWidth: 0.06,
                    halfDepth: 0.139,
                    offsetX: 0.106,
                    offsetZ: -0.217,
                },
                {
                    halfWidth: 0.125,
                    halfDepth: 0.155,
                    offsetX: 0.235,
                    offsetZ: 0.065,
                },
            ],
            lowCover: true,
        },
    ],
    ['StoneSmall', { radius: 0.25, offsetX: 0.005, offsetZ: -0.005 }],
    ['StoneMedium', { radius: 0.35 }],
    ['StoneLarge', { halfWidth: 0.43, halfDepth: 0.41 }],
    // The pressed straw; loose straws at the ends may sit in the grass.
    ['BaleHey', { halfWidth: 0.2, halfDepth: 0.39 }],
    ['DesertStoneSmall', { halfWidth: 0.21, halfDepth: 0.15 }],
    ['DesertStoneMedium', { halfWidth: 0.31, halfDepth: 0.22 }],
    ['DesertStoneLarge', { halfWidth: 0.38, halfDepth: 0.29 }],
    ['IceCreamCart', cart],
    ['LemonadeStand', cart],
    ['StackedFirewood', { halfWidth: 0.39, halfDepth: 0.37 }],
    ['HarvestCrate', { halfWidth: 0.42, halfDepth: 0.355, lowCover: true }],
    [
        'HarvestCrateOrchard',
        { halfWidth: 0.42, halfDepth: 0.355, lowCover: true },
    ],
    [
        'HarvestWheelbarrow',
        {
            // Narrow the clearing beyond the tray to the width of the wheel.
            parts: [
                { halfWidth: 0.52, halfDepth: 0.355, offsetX: 0.5 },
                { halfWidth: 0.91, halfDepth: 0.09, offsetX: 0.5 },
            ],
            lowCover: true,
        },
    ],
    ['SeedDryingRack', { halfWidth: 0.43, halfDepth: 0.31 }],
    ['BirdFeeder', { radius: 0.33 }],
    [
        'BirdHouse',
        {
            parts: [
                { halfWidth: 0.33, halfDepth: 0.055 },
                { halfWidth: 0.055, halfDepth: 0.33 },
            ],
            lowCover: true,
        },
    ],
    // The coop's run, the hutch ramp and the dog bowl reach the next cell.
    [
        'ChickenCoop',
        {
            parts: [
                { halfWidth: 0.315, halfDepth: 0.255, offsetZ: 0.035 },
                { halfWidth: 0.415, halfDepth: 0.27, offsetZ: -0.405 },
            ],
            lowCover: true,
        },
    ],
    [
        'RabbitHutch',
        {
            parts: [
                { halfWidth: 0.4, halfDepth: 0.3, offsetZ: 0.03 },
                { halfWidth: 0.13, halfDepth: 0.18, offsetZ: -0.4 },
            ],
            lowCover: true,
        },
    ],
    [
        'DogHouse',
        {
            parts: [
                { halfWidth: 0.32, halfDepth: 0.285, offsetZ: -0.035 },
                {
                    halfWidth: 0.11,
                    halfDepth: 0.11,
                    offsetX: 0.475,
                    offsetZ: -0.36,
                },
            ],
            lowCover: true,
        },
    ],
    // Straw, walls and posts, measured at floor level under the eaves.
    ['GoatShelter', { halfWidth: 0.42, halfDepth: 0.395, lowCover: true }],
    ['PigletPen', { halfWidth: 0.47, halfDepth: 0.44, lowCover: true }],
    [
        'CowShelter',
        {
            halfWidth: 0.86,
            halfDepth: 0.69,
            offsetZ: 0.03,
            span: [2, 2],
            lowCover: true,
        },
    ],
    [
        'HorseStable',
        {
            halfWidth: 0.86,
            halfDepth: 0.74,
            offsetZ: 0.04,
            span: [2, 2],
            lowCover: true,
        },
    ],
    [
        'SheepFold',
        {
            halfWidth: 0.84,
            halfDepth: 0.715,
            span: [2, 2],
            lowCover: true,
        },
    ],
    ['DeadTreeStump', { radius: 0.34 }],
    ['DeadTreeTall', { radius: 0.3 }],
    // Leave room for leaning tips along the lantern's low wooden rail.
    ['WoodenHandLantern', { halfWidth: 0.26, halfDepth: 0.2, lowCover: true }],
    ['HedgehogShelter', { halfWidth: 0.42, halfDepth: 0.4, offsetZ: -0.03 }],
    ['GardenBrazier', { radius: 0.4 }],
    ['AutumnLeafPileMound', { radius: 0.36 }],
    [
        'AutumnLeafPileCrescent',
        { halfWidth: 0.29, halfDepth: 0.41, offsetX: 0.12 },
    ],
    ['LeafRake', { radius: 0.34, offsetZ: 0.09 }],
    ['AutumnGrassTuft', { radius: 0.14 }],
    ['AutumnSeedHeads', { radius: 0.16 }],
    ['WoodlandAcorns', { radius: 0.34, offsetX: 0.04 }],
    ['WoodlandConkers', { radius: 0.36, offsetX: 0.04 }],
    ['Composter', { halfWidth: 0.4, halfDepth: 0.4 }],
    ['Stool', { halfWidth: 0.295, halfDepth: 0.295 }],
    // Castle, shell and the loose sand at its foot.
    ['SandcastleSmallA', { halfWidth: 0.36, halfDepth: 0.17 }],
    ['WoodlandMushrooms', { radius: 0.39 }],
    // The basket wall rises clear of the grass.
    ['WoodlandMushroomBasket', { radius: 0.3 }],
    // The candle shows through the gaps between the four tiles.
    ['RoofTileLantern', { radius: 0.24 }],
    // The pictures and the fuse on the front corner stay clear of the grass.
    ['FireworkBoxPeony', { halfWidth: 0.35, halfDepth: 0.35 }],
    ['FireworkBoxWillow', { halfWidth: 0.27, halfDepth: 0.27 }],
    ['FireworkBoxRing', { radius: 0.35 }],
    ['FireworkBoxCrackle', { halfWidth: 0.42, halfDepth: 0.42 }],
    ['FireworkBoxGarden', { halfWidth: 0.38, halfDepth: 0.34 }],
    ['FireworkBoxFountain', { halfWidth: 0.37, halfDepth: 0.37 }],
    ['FireworkBoxFinale', { halfWidth: 0.42, halfDepth: 0.42 }],
    // Holly leaves and berries lie low around the lantern.
    ['WinterIceLantern', { radius: 0.4 }],
    ['WinterHollowTree', { radius: 0.42 }],
    ['WinterWheat', { radius: 0.21 }],
    [
        'WinterWheelbarrow',
        {
            // Wheel and both feet; grass may grow under the raised tray.
            parts: [
                { halfWidth: 0.1, halfDepth: 0.08, offsetX: -0.69 },
                {
                    halfWidth: 0.12,
                    halfDepth: 0.08,
                    offsetX: 0.39,
                    offsetZ: 0.31,
                },
                {
                    halfWidth: 0.12,
                    halfDepth: 0.08,
                    offsetX: 0.39,
                    offsetZ: -0.31,
                },
            ],
        },
    ],
    // The banks run edge to edge so joined pieces leave no grass between them.
    ['WinterSnowBorder', { halfWidth: 0.5, halfDepth: 0.164 }],
    [
        'WinterSnowBorderCurve',
        {
            parts: [
                { halfWidth: 0.25, halfDepth: 0.164, offsetX: 0.25 },
                { halfWidth: 0.164, halfDepth: 0.25, offsetZ: -0.25 },
                { halfWidth: 0.164, halfDepth: 0.164 },
            ],
        },
    ],
]);
const stem = { radius: 0.1 };
const bush = { radius: 0.32 };
const defaultProp = { radius: 0.18 };
const sledTrackToe = { halfWidth: 0.095, halfDepth: 0.5, offsetX: -0.5 };

function meadowPropRotation(block: Block) {
    // Both span the next cell along +X or +Z even when flipped end for end.
    if (block.name === 'FallenLog' || block.name === 'HarvestWheelbarrow')
        return block.rotation % 2 ? 3 : 0;
    return mod4(block.rotation);
}

function defaultFootprint(name?: string) {
    if (!name) return undefined;
    if (name === 'Tree' || name === 'Sunflower') return stem;
    return name === 'Bush' ? bush : defaultProp;
}

export type MeadowTile = {
    x: number;
    z: number;
    top: TerrainColumnBlock;
    footprint?: MeadowFootprint;
    propRotation: number;
    neighbors?: NeighborFootprint[];
    edges: number;
    lifted: boolean;
    vergeOnly: boolean;
    verges: Pick<
        TerrainVergePlacement,
        'turn' | 'variant' | 'taperStart' | 'taperEnd'
    >[];
};

type NeighborFootprint = {
    x: number;
    z: number;
    footprint: MeadowFootprint;
    propRotation: number;
};

export const meadowMargin = 0.031;

function boxDistance(box: MeadowBox, x: number, z: number) {
    const dx = Math.max(0, Math.abs(x - (box.offsetX ?? 0)) - box.halfWidth);
    const dz = Math.max(0, Math.abs(z - (box.offsetZ ?? 0)) - box.halfDepth);
    return Math.sqrt(dx * dx + dz * dz);
}

export function propDistance(
    { footprint, propRotation }: Pick<MeadowTile, 'footprint' | 'propRotation'>,
    x: number,
    z: number,
) {
    if (!footprint) return 1;
    // Large homes and carts rotate about the middle of their occupied
    // cells. The owner stays at the same corner, even when flipped.
    if (footprint.span) {
        const [width, depth] = footprint.span;
        x -= ((propRotation % 2 ? depth : width) - 1) / 2;
        z -= ((propRotation % 2 ? width : depth) - 1) / 2;
    }
    if (propRotation) [x, z] = rotateQuarter([x, z], -propRotation);
    if ('parts' in footprint) {
        let distance = 1;
        for (const part of footprint.parts)
            distance = Math.min(distance, boxDistance(part, x, z));
        return distance;
    }
    if ('radius' in footprint) {
        x -= footprint.offsetX ?? 0;
        z -= footprint.offsetZ ?? 0;
        return Math.sqrt(x * x + z * z) - footprint.radius;
    }
    return boxDistance(footprint, x, z);
}

// The owner and its four direct neighbours are already checked separately.
function* cellsBeyondSides({ footprint, propRotation }: NeighborFootprint) {
    if (!footprint.span) return;
    const [width, depth] = footprint.span;
    for (let x = 0; x < width; x++) {
        for (let z = 0; z < depth; z++) {
            if (x + z > 1) yield propRotation % 2 ? { x: z, z: x } : { x, z };
        }
    }
}

// Only low, broad objects displace the seeded blooms. Use the same
// world-space test for the sprite and its pollinator target, including
// overhanging fringe on the next tile. Other flowers keep their IDs.
export function meadowFlowerMask(
    stacks: readonly GardenStack[],
    blockData: BlockData[] | null | undefined,
) {
    const props = new Map<string, NeighborFootprint & { height: number }>();
    for (const stack of stacks) {
        const { x, z } = stack.position;
        for (const block of stack.blocks) {
            const footprint = meadowFootprints.get(block.name);
            if (!footprint?.lowCover) continue;
            const prop = {
                x,
                z,
                footprint,
                propRotation: meadowPropRotation(block),
                height: getStackHeight(blockData, stack, block),
            };
            props.set(`${x}|${z}`, prop);
            for (const d of cellsBeyondSides(prop)) {
                props.set(`${x + d.x}|${z + d.z}`, prop);
            }
            break;
        }
    }
    if (!props.size) return undefined;
    return (x: number, y: number, z: number) => {
        const col = Math.round(x),
            row = Math.round(z);
        for (const d of flowerOffsets) {
            const prop = props.get(`${col + d.x}|${row + d.z}`);
            if (
                prop &&
                Math.abs(y - prop.height) < 0.2 &&
                propDistance(prop, x - prop.x, z - prop.z) <= meadowMargin
            )
                return true;
        }
        return false;
    };
}

const flowerOffsets = [{ x: 0, z: 0 }, ...sideOffsets];

export function meadowHeight({ top }: MeadowTile, x: number, z: number) {
    return terrainTopY(top, x, z);
}

function joined(a: MeadowTile, b: MeadowTile, side: number) {
    if (a.lifted || b.lifted || a.vergeOnly || b.vergeOnly) return false;
    const left = terrainBlockSideHeights(a.top, side);
    const right = terrainBlockSideHeights(b.top, side + 2);
    return left.every((h, i) => Math.abs(h - right[3 - i]) < 0.001);
}

/** The terrain run ends at water, mulch or a prop. A bed has only one
 * owner block but occupies two columns, even across a chunk boundary. */
export function meadowChunks(
    stacks: readonly GardenStack[],
    blockData: BlockData[] | null | undefined,
    targets: ActiveDragPreviewTransform['targets'],
    verges: readonly TerrainVergePlacement[] = [],
) {
    const tiles = new Map<string, MeadowTile>();
    const overhangs = new Map<string, NeighborFootprint & { height: number }>();
    const ramps: Pick<MeadowTile, 'x' | 'z' | 'top'>[] = [];
    const beds = new Set<string>();
    const chunks = new Map<string, MeadowTile[]>();
    if (!blockData) return chunks;
    for (const stack of stacks) {
        const { x, z } = stack.position;
        const top = resolveTerrainColumn(blockData, stack).at(-1);
        for (const block of stack.blocks) {
            if (block.name !== 'Raised_Bed') continue;
            for (const { offset } of getRaisedBedFootprintSegments(
                block.rotation,
            )) {
                beds.add(
                    `${x + Math.round(offset.x)}|${z + Math.round(offset.z)}`,
                );
            }
        }
        if (!top || top.height <= 0) continue;
        if (top.block.name === 'WinterSledTrack_Angle')
            ramps.push({ x, z, top });
        const prop = stack.blocks[top.blockIndex + 1];
        const footprint = prop && meadowFootprints.get(prop.name);
        const propRotation = footprint ? meadowPropRotation(prop) : 0;
        // A towel or pool can reach grass even from a neighbouring sand tile.
        if (footprint?.lowCover)
            overhangs.set(`${x}|${z}`, {
                x,
                z,
                footprint,
                propRotation,
                height: top.base + top.height,
            });
        if (resolveGroundDecorationSurface(top.block.name) !== 'grass')
            continue;
        const above = stack.blocks.slice(top.blockIndex + 1);
        if (
            above.some(
                (b) => isWaterBlockName(b.name) || isMulchBlockName(b.name),
            )
        )
            continue;
        const lifted = Boolean(
            findActiveDragPreviewTargetOffset(targets, {
                blockId: top.block.id,
                blockIndex: top.blockIndex,
                stackPosition: stack.position,
            }),
        );
        tiles.set(`${x}|${z}`, {
            x,
            z,
            top,
            footprint: footprint ?? defaultFootprint(prop?.name),
            propRotation,
            lifted,
            edges: 0,
            verges: [],
            vergeOnly: false,
        });
    }
    for (const prop of overhangs.values()) {
        const { x, z, height } = prop;
        if (!prop.footprint.span || tiles.get(`${x}|${z}`)?.lifted) continue;
        for (const d of cellsBeyondSides(prop)) {
            const tile = tiles.get(`${x + d.x}|${z + d.z}`);
            if (!tile || tile.lifted) continue;
            const y = meadowHeight(tile, d.x ? -0.5 : 0, d.z ? -0.5 : 0);
            if (Math.abs(height - y) >= 0.001) continue;
            tile.neighbors ??= [];
            tile.neighbors.push(prop);
        }
    }
    // The local -X toe is level with the base of the ramp. Only a meadow
    // touching it needs room for leaning tips. Joined tracks have no meadow.
    for (const { x, z, top } of ramps) {
        const toe = sideOffsets[mod4(top.rotation + 2)];
        const tile = tiles.get(`${x + toe.x}|${z + toe.z}`);
        if (!tile || tile.lifted) continue;
        const height = meadowHeight(tile, -toe.x / 2, -toe.z / 2);
        if (Math.abs(height - top.base) >= 0.001) continue;
        tile.neighbors ??= [];
        tile.neighbors.push({
            x,
            z,
            footprint: sledTrackToe,
            propRotation: top.rotation,
        });
    }
    for (const verge of verges) {
        if (verge.kind !== 'edge') continue;
        const { x, z } = verge.stack.position;
        const tile = tiles.get(`${x}|${z}`);
        if (!tile || tile.lifted || tile.top.block !== verge.block) continue;
        const { turn, variant, taperStart, taperEnd } = verge;
        tile.verges.push({ turn, variant, taperStart, taperEnd });
    }
    // The bank is outside the bed footprint, even on its second tile.
    for (const key of beds) {
        const tile = tiles.get(key);
        if (tile?.verges.length) tile.vergeOnly = true;
        else tiles.delete(key);
    }
    for (const tile of tiles.values()) {
        const { x, z } = tile;
        for (const [side, offset] of sideOffsets.entries()) {
            const key = `${x + offset.x}|${z + offset.z}`;
            const other = tiles.get(key);
            if (!other || !joined(tile, other, side)) tile.edges |= 1 << side;
            const prop = overhangs.get(key);
            if (
                prop &&
                !tile.lifted &&
                !other?.lifted &&
                Math.abs(
                    prop.height -
                        meadowHeight(tile, offset.x / 2, offset.z / 2),
                ) < 0.001
            ) {
                tile.neighbors ??= [];
                tile.neighbors.push(prop);
            }
        }
        const key = tile.lifted
            ? `drag:${x}:${z}`
            : chunkInstanceKey([x, 0, z]);
        const group = chunks.get(key);
        if (group) group.push(tile);
        else chunks.set(key, [tile]);
    }
    return chunks;
}

/** Exclude server object identity and drag translation from the geometry key. */
export function sameMeadowTiles(left: MeadowTile[], right: MeadowTile[]) {
    return (
        left.length === right.length &&
        left.every((a, i) => {
            const b = right[i];
            return (
                a.x === b.x &&
                a.z === b.z &&
                a.edges === b.edges &&
                // Footprints are shared constants, independent of server objects.
                a.footprint === b.footprint &&
                a.propRotation === b.propRotation &&
                a.neighbors?.length === b.neighbors?.length &&
                (!a.neighbors ||
                    a.neighbors.every((prop, j) => {
                        const other = b.neighbors?.[j];
                        return (
                            other &&
                            prop.x === other.x &&
                            prop.z === other.z &&
                            prop.footprint === other.footprint &&
                            prop.propRotation === other.propRotation
                        );
                    })) &&
                a.vergeOnly === b.vergeOnly &&
                a.verges.length === b.verges.length &&
                a.verges.every((v, j) => {
                    const other = b.verges[j];
                    return (
                        v.turn === other.turn &&
                        v.variant === other.variant &&
                        v.taperStart === other.taperStart &&
                        v.taperEnd === other.taperEnd
                    );
                }) &&
                a.top.base === b.top.base &&
                a.top.height === b.top.height &&
                a.top.shape === b.top.shape &&
                a.top.rotation === b.top.rotation
            );
        })
    );
}
