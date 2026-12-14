import type { BlockData } from '@gredice/client';
import { isWinterIce } from '@gredice/js/winterCollection';
import { BufferGeometry, Float32BufferAttribute } from 'three';
import { snowTerrainSide } from '../snow/snowTerrainSides';
import type { GardenStack } from '../types/Stack';
import {
    createTerrainColumnLookup,
    mod4,
    rotateQuarter,
    sideOffsets,
    terrainBlockSideHeights,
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

function getTerrainColumns(
    stacks: readonly GardenStack[],
    data: BlockData[] | null | undefined,
) {
    let lookup = lookups.get(stacks);
    if (!lookup || lookup.data !== data) {
        lookup = { data, columns: createTerrainColumnLookup(data, stacks) };
        lookups.set(stacks, lookup);
    }
    return lookup.columns;
}

export function getSnowTileHiddenSides(
    stacks: readonly GardenStack[],
    data: BlockData[] | null | undefined,
    position: Pick<GardenStack['position'], 'x' | 'z'>,
    base: number,
) {
    const columns = getTerrainColumns(stacks, data);
    const top = base + winterTileHeight;
    return sideOffsets.reduce((mask, offset, side) => {
        const neighbour = columns.columnAt(
            position.x + offset.x,
            position.z + offset.z,
        );
        const buried = neighbour?.some(
            (tile) =>
                tile.base <= base + epsilon &&
                Math.min(...terrainBlockSideHeights(tile, side + 2)) >=
                    top - epsilon,
        );
        return buried ? mask | (1 << side) : mask;
    }, 0);
}

const snowTileGeometries = new WeakMap<
    BufferGeometry,
    Map<number, BufferGeometry>
>();

export function hideSnowTileSides(source: BufferGeometry, hiddenSides: number) {
    const index = source.getIndex();
    if (!hiddenSides || !index) return source;
    let variants = snowTileGeometries.get(source);
    if (!variants) {
        variants = new Map();
        snowTileGeometries.set(source, variants);
    }
    const cached = variants.get(hiddenSides);
    if (cached) return cached;

    // At a shared edge, MSAA can sample the coincident walls instead of the
    // top. Drop only the buried walls and keep the original outer silhouette.
    const position = source.getAttribute('position');
    const indices = [];
    for (let i = 0; i < index.count; i += 3) {
        const a = index.getX(i);
        const b = index.getX(i + 1);
        const c = index.getX(i + 2);
        if (!(snowTerrainSide(position, a, b, c) & hiddenSides))
            indices.push(a, b, c);
    }
    const geometry = source.clone();
    geometry.setIndex(indices);
    variants.set(hiddenSides, geometry);
    source.addEventListener('dispose', () => geometry.dispose());
    return geometry;
}

export function getWinterTerrainLayout(
    stacks: readonly GardenStack[],
    data: BlockData[] | null | undefined,
    position: Pick<GardenStack['position'], 'x' | 'z'>,
    base: number,
    rotation: number,
) {
    const columns = getTerrainColumns(stacks, data);
    const { x, z } = position;
    const top = base + winterTileHeight;
    let shore = 0;
    const clearance = sideOffsets.map((_, localSide) => {
        const side = mod4(localSide + rotation);
        const offset = sideOffsets[side];
        const neighbour = columns.columnAt(x + offset.x, z + offset.z);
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

// A cut through the frosted bank that rims a pond, from the ice out to the
// edge: distance from the tile centre and height above the ice. It rolls up
// from the ice, crests just inside the edge and drops over the tile's side,
// so an exposed pond edge is rounded and a bank against snow stays low.
export const winterShoreProfile = [
    [0.456, 0.0008],
    [0.468, 0.008],
    [0.482, 0.011],
    [0.494, 0.007],
    [0.5015, -0.003],
    [0.5015, -0.035],
] as const;

// One strip per exposed side, shared across the fifteen exposed masks.
// Adjacent strips meet along the tile's diagonal so corners never double up.
export function createWinterShoreGeometry(mask: number) {
    const positions: number[] = [];
    const indices: number[] = [];
    const exposed = (side: number) => mask & (1 << mod4(side));
    for (let side = 0; side < 4; side++) {
        if (!exposed(side)) continue;
        const start = positions.length / 3;
        for (const [reach, rise] of winterShoreProfile) {
            for (const [end, next] of [
                [1, side - 1],
                [-1, side + 1],
            ]) {
                const [x, z] = rotateQuarter(
                    [reach, end * (exposed(next) ? reach : 0.5)],
                    side,
                );
                positions.push(x, winterTileHeight + rise, z);
            }
        }
        for (let row = 0; row < winterShoreProfile.length - 1; row++) {
            const inner = start + row * 2;
            const outer = inner + 2;
            indices.push(outer, outer + 1, inner + 1, outer, inner + 1, inner);
        }
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    return geometry;
}
