import type { BlockData } from '@gredice/client';
import {
    type ActiveDragPreviewTransform,
    findActiveDragPreviewTargetOffset,
} from '../../dragPreviewIdentity';
import type { GardenStack } from '../../types/Stack';
import { getRaisedBedFootprintSegments } from '../../utils/raisedBedBlocks';
import { chunkInstanceKey } from '../chunkedMeshGeometry';
import { isMulchBlockName } from '../raisedBed/mulchPatchGeometry';
import {
    mod4,
    resolveTerrainColumn,
    sideOffsets,
    type TerrainColumnBlock,
    terrainBlockSideHeights,
    terrainTopY,
} from '../terrainRim/terrainShapes';
import type { TerrainVergePlacement } from '../terrainRim/terrainVergePlacements';
import { isWaterBlockName } from '../waterBlockNames';
import { resolveGroundDecorationSurface } from './groundDecorationConfig';

type MeadowFootprint = Readonly<
    {
        offsetX?: number;
        offsetZ?: number;
    } & ({ radius: number } | { halfWidth: number; halfDepth: number })
>;

// Keep grass clear of overhanging parts too, even where the shadow core
// only covers the feet. Offsets and half sizes are in the prop's local frame.
const meadowFootprints = new Map<string, MeadowFootprint>([
    ['StackedFirewood', { halfWidth: 0.39, halfDepth: 0.37 }],
    ['SeedDryingRack', { halfWidth: 0.43, halfDepth: 0.31 }],
    ['BirdFeeder', { radius: 0.33 }],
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
]);
const stem = { radius: 0.1 };
const bush = { radius: 0.32 };
const defaultProp = { radius: 0.18 };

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
    edges: number;
    lifted: boolean;
    vergeOnly: boolean;
    verges: Pick<
        TerrainVergePlacement,
        'turn' | 'variant' | 'taperStart' | 'taperEnd'
    >[];
};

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
        if (
            !top ||
            top.height <= 0 ||
            resolveGroundDecorationSurface(top.block.name) !== 'grass'
        )
            continue;
        const above = stack.blocks.slice(top.blockIndex + 1);
        if (
            above.some(
                (b) => isWaterBlockName(b.name) || isMulchBlockName(b.name),
            )
        )
            continue;
        const prop = above[0];
        const footprint = prop && meadowFootprints.get(prop.name);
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
            propRotation: footprint ? mod4(prop.rotation) : 0,
            lifted,
            edges: 0,
            verges: [],
            vergeOnly: false,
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
            const other = tiles.get(`${x + offset.x}|${z + offset.z}`);
            if (!other || !joined(tile, other, side)) tile.edges |= 1 << side;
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
