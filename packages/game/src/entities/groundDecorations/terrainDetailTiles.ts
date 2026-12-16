import type { BlockData } from '@gredice/client';
import {
    type LocalSnowCoverRect,
    resolveLocalSnowCover,
} from '../../snow/localSnowCover';
import type { Stack } from '../../types/Stack';
import { getRaisedBedFootprintSegments } from '../../utils/raisedBedBlocks';
import { getStackHeight } from '../../utils/stackHeightCore';
import { chunkInstanceKey } from '../chunkedMeshGeometry';
import {
    isTerrainRimBlockName,
    resolveTerrainColumn,
    sideOffsets,
    type TerrainColumnBlock,
    terrainRimBlockShapes,
    terrainTopY,
} from '../terrainRim/terrainShapes';
import { getWaterBlockVerticalRange } from '../waterBlockHeight';
import { isWaterBlockName, swampWaterBlockName } from '../waterBlockNames';
import type { TerrainSettings } from './terrainFeatures';

const surfaces = {
    swampDirt: 'swamp',
    swampWater: 'swamp',
    sand: 'sand',
    // Both use the wind-swept surface marks switch. The magic snowfall
    // and sled tracks supply their own cover and stay clear.
    snow: 'sand',
    dirt: 'soil',
    dryDirt: 'soil',
    raisedBedSoil: 'soil',
    stone: 'stone',
    polishedStone: 'stone',
    gravel: 'stone',
} as const;

export type DetailSurface = keyof typeof surfaces;
export type DetailFeature = (typeof surfaces)[DetailSurface];

export type DetailTile = {
    x: number;
    z: number;
    surface: DetailSurface;
    feature: DetailFeature;
    top: TerrainColumnBlock;
    shore: number;
    edges: number;
};

function key(x: number, z: number) {
    return `${x}|${z}`;
}

// Index the actual exposed surface before checking any switches. For example,
// turning off the swamp must not move shells on the neighbouring sand.
export function terrainDetailChunks(
    stacks: Stack[],
    blockData: BlockData[],
    settings: TerrainSettings,
    snow: readonly LocalSnowCoverRect[],
    lifted: ReadonlySet<string>,
) {
    const beds = new Map<string, DetailTile | undefined>();
    const water = new Map<string, number>();
    const tiles = new Map<string, DetailTile>();
    const chunks = new Map<string, DetailTile[]>();
    for (const stack of stacks) {
        const { x, z } = stack.position;
        const id = key(x, z);
        const block = stack.blocks.at(-1);
        for (const item of stack.blocks) {
            if (item.name !== 'Raised_Bed') continue;
            const exposed =
                settings.soil && item === block && !lifted.has(item.id);
            const base = exposed ? getStackHeight(blockData, stack, item) : 0;
            for (const {
                offset,
                shapeRotation,
            } of getRaisedBedFootprintSegments(item.rotation)) {
                const bx = x + Math.round(offset.x);
                const bz = z + Math.round(offset.z);
                const id = key(bx, bz);
                // Both U halves use the owner's height, even across a chunk
                // boundary. Always mask the ground below the second half.
                if (
                    !exposed ||
                    snow.some(
                        (area) => resolveLocalSnowCover(area, bx, bz) >= 0.12,
                    )
                ) {
                    beds.set(id, undefined);
                    continue;
                }
                beds.set(id, {
                    x: bx,
                    z: bz,
                    surface: 'raisedBedSoil',
                    feature: 'soil',
                    top: {
                        block: item,
                        blockIndex: stack.blocks.length - 1,
                        base,
                        // Raised_Bed_U_1 has a +1 node offset and a -0.75 soil top.
                        height: 0.25,
                        shape: 'flat',
                        rotation: shapeRotation,
                    },
                    shore: 0,
                    edges: 0,
                });
            }
        }
        // Leave the entire footprint clear under props, mulch and moving stacks.
        if (
            !block ||
            lifted.has(block.id) ||
            snow.some((area) => resolveLocalSnowCover(area, x, z) >= 0.12)
        )
            continue;
        let top: TerrainColumnBlock | undefined;
        let surface: DetailSurface;
        if (isWaterBlockName(block.name)) {
            const range = getWaterBlockVerticalRange({
                block,
                blockData,
                stack,
            });
            if (!range) continue;
            water.set(id, range.max);
            if (block.name !== swampWaterBlockName || !settings.swamp) continue;
            surface = 'swampWater';
            top = {
                block,
                blockIndex: stack.blocks.length - 1,
                base: range.min,
                height: range.max - range.min,
                shape: 'flat',
                rotation: 0,
            };
        } else {
            if (!isTerrainRimBlockName(block.name)) continue;
            const shape = terrainRimBlockShapes[block.name];
            if (shape.shape === 'stairs' || shape.shape === 'stairsCorner')
                continue;
            const name = shape.surface;
            if (
                name === 'grass' ||
                (name === 'snow' &&
                    (!block.name.startsWith('Block_Snow') ||
                        block.name === 'Block_Snow_Falling'))
            )
                continue;
            surface = name;
            if (!settings[surfaces[surface]]) continue;
            top = resolveTerrainColumn(blockData, stack).at(-1);
            if (!top || top.block !== block || top.height <= 0) continue;
        }
        tiles.set(id, {
            x,
            z,
            surface,
            feature: surfaces[surface],
            top,
            shore: 0,
            edges: 0,
        });
    }
    for (const [id, bed] of beds) {
        if (bed) tiles.set(id, bed);
        else tiles.delete(id);
    }
    for (const tile of tiles.values()) {
        const { x, z, top } = tile;
        for (const [side, d] of sideOffsets.entries()) {
            const neighbor = key(x + d.x, z + d.z);
            const other = tiles.get(neighbor);
            const y = terrainTopY(top, d.x / 2, d.z / 2);
            // Both earth colours share a path. A change of moisture alone
            // should not line the join with clods and tufts.
            const sameSoil =
                tile.feature === 'soil' && other?.feature === 'soil';
            if (
                !other ||
                (!sameSoil && other.surface !== tile.surface) ||
                Math.abs(y - terrainTopY(other.top, -d.x / 2, -d.z / 2)) > 0.01
            )
                tile.edges |= 1 << side;
            const level = water.get(neighbor);
            if (level !== undefined && Math.abs(y - level) < 0.16)
                tile.shore |= 1 << side;
        }
        const id = chunkInstanceKey([x, 0, z]);
        const chunk = chunks.get(id);
        if (chunk) chunk.push(tile);
        else chunks.set(id, [tile]);
    }
    return chunks;
}

export function sameDetailTiles(a: DetailTile[], b: DetailTile[]) {
    return (
        a.length === b.length &&
        a.every((t, i) => {
            const u = b[i];
            return (
                t.x === u.x &&
                t.z === u.z &&
                t.surface === u.surface &&
                t.shore === u.shore &&
                t.edges === u.edges &&
                t.top.height === u.top.height &&
                t.top.base === u.top.base &&
                t.top.rotation === u.top.rotation &&
                t.top.shape === u.top.shape
            );
        })
    );
}
