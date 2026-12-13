import type { BlockData } from '@gredice/client';
import { isWinterIce } from '@gredice/js/winterCollection';
import { BufferGeometry, Float32BufferAttribute } from 'three';
import type { GardenStack } from '../types/Stack';
import {
    createTerrainColumnLookup,
    mod4,
    rotateQuarter,
    sideOffsets,
    terrainNeighbourSideHeights,
} from './terrainRim/terrainShapes';

export const winterTileHeight = 0.4;
const epsilon = 0.0001;

// Retained chunks share the full immutable scene snapshot. Resolve columns
// once per edit, including adjacent tiles that fall in a different chunk.
const lookups = new WeakMap<
    readonly GardenStack[],
    {
        data: BlockData[] | null | undefined;
        columns: ReturnType<typeof createTerrainColumnLookup>;
    }
>();

export function getWinterTerrainLayout(
    stacks: readonly GardenStack[],
    data: BlockData[] | null | undefined,
    position: Pick<GardenStack['position'], 'x' | 'z'>,
    base: number,
    rotation: number,
) {
    let lookup = lookups.get(stacks);
    if (!lookup || lookup.data !== data) {
        lookup = { data, columns: createTerrainColumnLookup(data, stacks) };
        lookups.set(stacks, lookup);
    }
    const { x, z } = position;
    const top = base + winterTileHeight;
    let shore = 0;
    const clearance = sideOffsets.map((_, localSide) => {
        const side = mod4(localSide + rotation);
        const offset = sideOffsets[side];
        const neighbour = lookup.columns.columnAt(x + offset.x, z + offset.z);
        const adjacent = neighbour?.at(-1);
        if (
            !adjacent ||
            !isWinterIce(adjacent.block.name) ||
            Math.abs(adjacent.base + adjacent.height - top) > epsilon
        ) {
            shore |= 1 << localSide;
        }
        // A sloped neighbour can hide part of a cluster. Use the higher
        // endpoint so even its longest icicle never pokes through the slope.
        const highest = Math.max(
            ...terrainNeighbourSideHeights(neighbour, side),
        );
        return Math.max(0, Math.min(winterTileHeight, top - highest));
    });
    const isolated = shore === 15;
    // Keep an isolated tile recognisable. On a pond the bubbles collect
    // sparsely along its banks, without repeating a highlight on each tile.
    const seed = Math.imul(x, 73856093) ^ Math.imul(z, 19349663);
    const glints = isolated || (shore !== 0 && Math.abs(seed) % 3 === 0);
    return { shore, clearance, glints, detailTurn: isolated ? 0 : mod4(seed) };
}

export function icicleScale(clearance: number) {
    // The exported edge hangs from y=.319 to y=.03. Leave a small gap
    // above the next terrace and suppress tiny tips hidden by the shelf.
    return clearance < 0.15 ? 0 : Math.min(1, (clearance - 0.095) / 0.289);
}

// One surface per perimeter tile, shared across the fifteen exposed masks.
// Adjacent strips share their diagonal so corners never double up.
export function createWinterShoreGeometry(mask: number) {
    const positions: number[] = [];
    const indices: number[] = [];
    const exposed = (side: number) => mask & (1 << mod4(side));
    for (let side = 0; side < 4; side++) {
        if (!exposed(side)) continue;
        const start = positions.length / 3;
        for (const [x, z] of [
            [0.5, 0.5],
            [0.5, -0.5],
            [0.472, exposed(side + 1) ? -0.472 : -0.5],
            [0.472, exposed(side - 1) ? 0.472 : 0.5],
        ]) {
            const [px, pz] = rotateQuarter([x, z], side);
            positions.push(px, winterTileHeight + 0.001, pz);
        }
        indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    return geometry;
}
