import type { BlockData } from '@gredice/client';
import {
    type ActiveDragPreviewTransform,
    findActiveDragPreviewTargetOffset,
} from '../../dragPreviewIdentity';
import type { GardenStack } from '../../types/Stack';
import { getRaisedBedFootprintSegments } from '../../utils/raisedBedBlocks';
import { chunkInstanceKey } from '../chunkedMeshGeometry';
import { getSlopedGroundNormalizedHeight } from '../groundSurfaceHeight';
import { isMulchBlockName } from '../raisedBed/mulchPatchGeometry';
import {
    resolveTerrainColumn,
    rotateQuarter,
    sideOffsets,
    type TerrainColumnBlock,
    terrainBlockSideHeights,
} from '../terrainRim/terrainShapes';
import { isWaterBlockName } from '../waterBlockNames';
import { resolveGroundDecorationSurface } from './groundDecorationConfig';

export type MeadowTile = {
    x: number;
    z: number;
    top: TerrainColumnBlock;
    radius: number;
    edges: number;
    lifted: boolean;
};

export function meadowHeight({ top }: MeadowTile, x: number, z: number) {
    if (top.shape === 'flat') return top.base + top.height;
    // The corner GLBs rise towards +X/-Z. Height sampling uses positive
    // coordinates for both uphill axes, so reflect local Z after rotation.
    const [localX, localZ] = rotateQuarter([x, z], -top.rotation);
    return (
        top.base +
        top.height *
            (getSlopedGroundNormalizedHeight(top.block.name, localX, -localZ) ??
                1)
    );
}

function joined(a: MeadowTile, b: MeadowTile, side: number) {
    if (a.lifted || b.lifted) return false;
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
        const prop = above[0]?.name;
        const radius = !prop
            ? 0
            : prop === 'Tree' || prop === 'Sunflower'
              ? 0.1
              : prop === 'Bush'
                ? 0.32
                : 0.18;
        const lifted = Boolean(
            findActiveDragPreviewTargetOffset(targets, {
                blockId: top.block.id,
                blockIndex: top.blockIndex,
                stackPosition: stack.position,
            }),
        );
        tiles.set(`${x}|${z}`, { x, z, top, radius, lifted, edges: 0 });
    }
    for (const key of beds) tiles.delete(key);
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
                a.radius === b.radius &&
                a.top.base === b.top.base &&
                a.top.height === b.top.height &&
                a.top.shape === b.top.shape &&
                a.top.rotation === b.top.rotation
            );
        })
    );
}
