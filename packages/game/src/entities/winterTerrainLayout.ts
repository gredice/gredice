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
import { terrainSnowLipStandsUpright } from './terrainRim/terrainRimPlacements';
import {
    cornerOffset,
    createTerrainColumnLookup,
    mod4,
    rotateQuarter,
    sideOffsets,
    type TerrainShape,
    terrainBlockSideHeights,
    terrainColumnCornerHeight,
    terrainNeighbourSideHeights,
    terrainSideProfile,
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
    shape: TerrainShape = 'flat',
) {
    const columns = getTerrainColumns(stacks, data);
    return sideOffsets.reduce((mask, _, side) => {
        const worldSide = mod4(side + rotation);
        const offset = sideOffsets[worldSide];
        const neighbour = columns.columnAt(
            position.x + offset.x,
            position.z + offset.z,
        );
        const profile = terrainSideProfile(shape, rotation, worldSide);
        const buried = neighbour?.some(
            (tile) =>
                tile.base <= base + epsilon &&
                terrainNeighbourSideHeights([tile], worldSide).every(
                    (height, at) =>
                        height >=
                        base + winterTileHeight * profile[at] - epsilon,
                ),
        );
        return buried ? mask | (1 << side) : mask;
    }, 0);
}

/**
 * The rim lip that runs along the upper of two snow steps on one side:
 * `none` where the ground beside it is as high, else how its snow stands
 * (`terrainSnowLipStandsUpright`).
 */
export type WinterStepsSideLip = 'none' | 'folded' | 'upright';

/** The lips on the steps' own -Z and +Z sides. */
export function getWinterStepsSideLips(
    stacks: readonly GardenStack[],
    data: BlockData[] | null | undefined,
    position: Pick<GardenStack['position'], 'x' | 'z'>,
    base: number,
    rotation = 0,
): [WinterStepsSideLip, WinterStepsSideLip] {
    const columns = getTerrainColumns(stacks, data);
    const top = base + winterTileHeight;
    // The upper step is the second half of the -Z side and the first half of
    // the +Z side.
    const lipOn = (side: 1 | 3, half: 0 | 1) => {
        const worldSide = mod4(side + rotation);
        const offset = sideOffsets[worldSide];
        const beside = terrainNeighbourSideHeights(
            columns.columnAt(position.x + offset.x, position.z + offset.z),
            worldSide,
        );
        // The point beside the riser.
        if (beside[half + 1] >= top - epsilon) return 'none';
        return terrainSnowLipStandsUpright([top, top, top, top], beside, half)
            ? 'upright'
            : 'folded';
    };
    return [lipOn(1, 1), lipOn(3, 0)];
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

// Local sides in the same order as sideOffsets (+X, -Z, -X, +Z).
function trackEnds(name: string) {
    switch (name) {
        case 'WinterSledTrack':
            return 0b1010;
        case 'WinterSledTrackCurve':
            return 0b0011;
        case 'WinterSledTrack_Angle':
            return 0b0101;
        default:
            return 0;
    }
}

// A buried wall need not meet a runner, and the ramp toe has no wall.
// Match the two ends in world space at their actual walking heights.
export function getWinterTrackJoins(
    stacks: readonly GardenStack[],
    data: BlockData[] | null | undefined,
    position: Pick<GardenStack['position'], 'x' | 'z'>,
    base: number,
    name: string,
    rotation: number,
) {
    const columns = getTerrainColumns(stacks, data);
    const ends = trackEnds(name);
    let joins = 0;
    for (let side = 0; side < sideOffsets.length; side++) {
        if (!(ends & (1 << side))) continue;
        const worldSide = mod4(side + rotation);
        const offset = sideOffsets[worldSide];
        const neighbour = columns.columnAt(
            position.x + offset.x,
            position.z + offset.z,
        );
        const toe = name === 'WinterSledTrack_Angle' && side === 2;
        const height = base + (toe ? 0 : winterTileHeight);
        if (
            neighbour?.some((tile) => {
                const opposite = mod4(worldSide + 2 - tile.rotation);
                return (
                    (trackEnds(tile.block.name) & (1 << opposite)) !== 0 &&
                    Math.abs(
                        terrainBlockSideHeights(tile, worldSide + 2)[0] -
                            height,
                    ) < epsilon
                );
            })
        )
            joins |= 1 << side;
    }
    return joins;
}

const trackSnowSources = new WeakMap<
    BufferGeometry,
    Map<number, BufferGeometry>
>();
const trackSnowAlbedo = new Color(seasonalRoles.snow.albedo);

export function getWinterSnowSurfaceGeometry(
    source: BufferGeometry,
    hiddenSides: number,
    track?: 'flat' | 'ramp',
    joins = 0,
    includeSnowSkirts = false,
) {
    if (track) {
        let variants = trackSnowSources.get(source);
        if (!variants) {
            variants = new Map();
            trackSnowSources.set(source, variants);
        }
        let painted = variants.get(joins);
        if (!painted) {
            painted = source.clone();
            const position = source.getAttribute('position');
            const paint = source.getAttribute('color');
            const tint = [];
            const distances = [];
            for (let i = 0; i < position.count; i++) {
                const x = position.getX(i);
                const z = position.getZ(i);
                // Carry the pressed ice through joins. Fade into plain snow
                // only where a run ends.
                const edge = Math.max(
                    joins & 1 ? 0 : x,
                    joins & 2 ? 0 : -z,
                    joins & 4 ? 0 : -x,
                    joins & 8 ? 0 : z,
                );
                const share = paint
                    ? 0.65 * Math.min(1, Math.max(0, 0.5 - edge) * 16)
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
            variants.set(joins, painted);
            const resource = painted;
            source.addEventListener('dispose', () => resource.dispose());
        }
        source = painted;
    }
    // Closed flat blocks and tracks lift their own walls. A slope needs
    // vertical faces where its raised edge meets a shallower snow cap.
    return createWeatherSurfaceGeometry(
        hideSnowTileSides(source, hiddenSides),
        { includeSnowSkirts },
    );
}

export function getWinterTerrainLayout(
    stacks: readonly GardenStack[],
    data: BlockData[] | null | undefined,
    position: Pick<GardenStack['position'], 'x' | 'z'>,
    base: number,
    rotation: number,
    cliff = false,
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
    // A cliff side is exposed once the neighbour is clearly lower.
    const open = clearance.reduce(
        (mask, gap, side) => (gap > 0.03 ? mask | (1 << side) : mask),
        0,
    );
    // An exposed run normally ends flush against the next run. Where the
    // diagonal also reaches the cap it turns into an inside corner instead.
    let inner = 0;
    if (cliff) {
        for (let corner = 0; corner < 4; corner++) {
            const previous = mod4(corner - 1);
            if (((open >> corner) & 1) === ((open >> previous) & 1)) continue;
            const world = mod4(corner + rotation);
            const offset = cornerOffset(world);
            const diagonal = columns.columnAt(x + offset.x, z + offset.z);
            if (terrainColumnCornerHeight(diagonal, world + 2) >= top - epsilon)
                inner |= 1 << corner;
        }
    }
    const isolated = shore === 15;
    // Keep an isolated tile recognisable. On a pond the bubbles collect
    // sparsely along its banks, without repeating a highlight on each tile.
    const seed = Math.imul(x, 73856093) ^ Math.imul(z, 19349663);
    const glints = isolated || (shore !== 0 && Math.abs(seed) % 3 === 0);
    return {
        shore,
        clearance,
        open,
        inner,
        glints,
        detailTurn: isolated ? 0 : mod4(seed),
    };
}

export function icicleScale(clearance: number) {
    // The icicles hang from y=.29 to y=.03. Leave 0.015 above the next
    // terrace and keep the blue ledge at the same height around the corner.
    return clearance < 0.15 ? 0 : Math.min(1, (clearance - 0.125) / 0.26);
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
