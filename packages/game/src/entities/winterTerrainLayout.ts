import type { BlockData } from '@gredice/client';
import { isWinterIce } from '@gredice/js/winterCollection';
import { BufferGeometry, Color, Float32BufferAttribute } from 'three';
import { seasonalRoles } from '../scene/seasonalRoles';
import {
    createWeatherSurfaceGeometry,
    WEATHER_SURFACE_ATTRIBUTE_NAMES,
} from '../scene/weatherSurfaceGeometry';
import { snowPresets } from '../snow/snowPresets';
import { snowTerrainSide } from '../snow/snowTerrainSides';
import type { GardenStack } from '../types/Stack';
import {
    type BlockBoundaryFace,
    blockBoundaryFace,
    indexBlockFaces,
    readTriangle,
    type Triangle3,
} from './blockFaceCoverage';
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

/**
 * The overlay preset for a snow terrain tile when the integrated weather
 * surface is unavailable. Plain tiles and tracks both need the terrain
 * overlay mode, so the overlay drops buried walls and lifts the cap evenly.
 */
export function getSnowTileOverlayPreset(track: boolean) {
    return track ? snowPresets.winterTrack : snowPresets.snowTile;
}

export function getSnowTileHiddenSides(
    stacks: readonly GardenStack[],
    data: BlockData[] | null | undefined,
    position: Pick<GardenStack['position'], 'x' | 'z'>,
    base: number,
    rotation = 0,
) {
    const columns = getTerrainColumns(stacks, data);
    const top = base + winterTileHeight;
    return sideOffsets.reduce((mask, _, side) => {
        const worldSide = mod4(side + rotation);
        const offset = sideOffsets[worldSide];
        const neighbour = columns.columnAt(
            position.x + offset.x,
            position.z + offset.z,
        );
        const buried = neighbour?.some(
            (tile) =>
                tile.base <= base + epsilon &&
                Math.min(...terrainBlockSideHeights(tile, worldSide + 2)) >=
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

// Individual terrain belongs to the same solid face neighborhood as the
// batch, even when its own internal walls are removed from the draw.
export function getIndividualSnowFaceCoverage(
    geometry: BufferGeometry,
    x: number,
    y: number,
    z: number,
    rotation: number,
) {
    const position = geometry.getAttribute('position');
    const faces: BlockBoundaryFace[] = [];
    const index = geometry.getIndex();
    const transform = ([px, py, pz]: Triangle3[number]): Triangle3[number] => {
        const [rx, rz] = rotateQuarter([px, pz], rotation);
        // The chunk compiler bakes a Float32 instance matrix into a
        // Float32 position buffer. Use the same rounding before comparing
        // triangles so a nominally covered wall has no leftover sliver.
        return [
            Math.fround(rx + Math.fround(x)),
            Math.fround(py + Math.fround(y)),
            Math.fround(rz + Math.fround(z)),
        ];
    };
    for (let i = 0; i < (index?.count ?? position.count); i += 3) {
        const a = index?.getX(i) ?? i;
        const b = index?.getX(i + 1) ?? i + 1;
        const c = index?.getX(i + 2) ?? i + 2;
        if (!snowTerrainSide(position, a, b, c)) continue;
        const [p, q, r] = readTriangle(geometry, i);
        const face = blockBoundaryFace([
            transform(p),
            transform(q),
            transform(r),
        ]);
        if (face) faces.push(face);
    }
    return indexBlockFaces(faces);
}

const trackSnowSources = new WeakMap<BufferGeometry, BufferGeometry>();
const trackSnowAlbedo = new Color(seasonalRoles.snow.albedo);

export function getWinterSnowSurfaceGeometry(
    source: BufferGeometry,
    hiddenSides: number,
    track?: 'flat' | 'ramp',
) {
    if (track) {
        let painted = trackSnowSources.get(source);
        if (!painted) {
            painted = source.clone();
            const position = source.getAttribute('position');
            const paint = source.getAttribute('color');
            const tint = [];
            const distances = [];
            for (let i = 0; i < position.count; i++) {
                const x = position.getX(i);
                const z = position.getZ(i);
                // Keep the groove tint underneath the snow and fade it to
                // the plain snow colour at the tile boundary.
                const share = paint
                    ? 0.35 *
                      Math.min(
                          1,
                          Math.max(
                              0,
                              0.5 - Math.max(Math.abs(x), Math.abs(z)),
                          ) * 16,
                      )
                    : 0;
                if (paint) {
                    tint.push(
                        1 + (paint.getX(i) / trackSnowAlbedo.r - 1) * share,
                        1 + (paint.getY(i) / trackSnowAlbedo.g - 1) * share,
                        1 + (paint.getZ(i) / trackSnowAlbedo.b - 1) * share,
                    );
                } else {
                    tint.push(1, 1, 1);
                }
                if (track === 'ramp') {
                    // Its walls meet a crest that rises along local x.
                    distances.push(
                        Math.max(
                            (x + 0.5) * winterTileHeight - position.getY(i),
                            0,
                        ),
                    );
                }
            }
            painted.setAttribute(
                'aSnowTerrainTint',
                new Float32BufferAttribute(tint, 3),
            );
            if (track === 'ramp') {
                painted.setAttribute(
                    WEATHER_SURFACE_ATTRIBUTE_NAMES.snowTopDistance,
                    new Float32BufferAttribute(distances, 1),
                );
            }
            trackSnowSources.set(source, painted);
            const resource = painted;
            source.addEventListener('dispose', () => resource.dispose());
        }
        source = painted;
    }
    // The full-height walls meet the raised surface themselves. Extra skirts
    // are for open mesh edges and would double up the walls and grooves here.
    return createWeatherSurfaceGeometry(
        hideSnowTileSides(source, hiddenSides),
        {
            includeSnowSkirts: false,
        },
    );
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
