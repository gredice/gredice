import {
    Box3,
    Float32BufferAttribute,
    InstancedBufferAttribute,
    InstancedBufferGeometry,
    MathUtils,
    Sphere,
    type Vector3,
} from 'three';
import {
    type LocalSnowCoverField,
    localSnowCoverReaches,
} from '../../snow/localSnowCover';
import { grassSettleCm } from '../../snow/snowPresets';
import {
    resolveSnowSettle,
    resolveSnowSettleAmountRange,
} from '../../snow/snowShader';
import type { CameraFrame } from '../../spatial/cameraFrame';
import { rotateQuarter } from '../terrainRim/terrainShapes';
import { terrainVergeCrest } from '../terrainRim/terrainVergeGeometry';
import {
    type MeadowTile,
    meadowHeight,
    meadowMargin,
    propDistance,
} from './meadowTiles';
import { createVisibleInstances, terrainTileBounds } from './terrainBatch';

const settleRange = resolveSnowSettleAmountRange(grassSettleCm, 1);
export function meadowGrowth(coverage: number) {
    return 1 - resolveSnowSettle(coverage, settleRange);
}

// Three straight blades or three bent ribbons. Both use the same instance
// buffers. Switching just changes the index range and active prefix length.
function tuftGeometry() {
    const positions: number[] = [],
        colors: number[] = [],
        normals: number[] = [],
        indices: number[] = [];
    for (const curved of [false, true]) {
        const sections = curved
            ? [
                  [-0.08, -0.57, 0.08, 0],
                  [-0.08, 0.57, 0.08, 0],
                  [0.62, -0.305, 0.51, 0.6],
                  [0.62, 0.305, 0.51, 0.6],
                  [1, 0, 1, 1],
              ]
            : [
                  [-0.06, -0.7, 0.12, 0],
                  [-0.06, 0.7, 0.12, 0],
                  [1, 0, 1, 1],
              ];
        for (const [angle, distance, height, width, shade] of [
            [0.45, 0.074, 0.109, 0.055, 1],
            [2.46, 0.077, 0.09, 0.059, 0.96],
            [4.42, 0.064, 0.132, 0.051, 1.04],
        ]) {
            const start = positions.length / 3,
                dx = Math.cos(angle),
                dz = Math.sin(angle);
            for (const [t, u, v, level] of sections) {
                const scale = curved ? 1.24 : 1.28;
                positions.push(
                    scale * (dx * v * distance - dz * width * u),
                    // Lower both blade profiles without thinning the field or the verge.
                    t * height * (curved ? 1.23 : 1.15),
                    scale * (dz * v * distance + dx * width * u),
                );
                normals.push(
                    0.17 * dx - u * 0.22 * dz,
                    1,
                    0.17 * dz + u * 0.22 * dx,
                );
                colors.push(
                    (0.06 + 0.079 * level) * shade,
                    (0.189 + 0.101 * level) * shade,
                    (0.024 + 0.023 * level) * shade,
                );
            }
            for (const i of curved ? [0, 2, 1, 1, 2, 3, 2, 4, 3] : [0, 2, 1])
                indices.push(start + i);
        }
    }
    const geometry = new InstancedBufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
    geometry.setIndex(indices);
    return geometry;
}

function nearestProp(tile: MeadowTile, x: number, z: number) {
    let distance = propDistance(tile, x, z);
    if (tile.neighbors)
        for (const other of tile.neighbors)
            distance = Math.min(
                distance,
                propDistance(other, tile.x - other.x + x, tile.z - other.z + z),
            );
    return distance;
}

function clearance(tile: MeadowTile, x: number, z: number) {
    const { edges } = tile;
    const distance = Math.min(
        edges & 1 ? 0.5 - x : 1,
        edges & 2 ? 0.5 + z : 1,
        edges & 4 ? 0.5 + x : 1,
        edges & 8 ? 0.5 - z : 1,
        nearestProp(tile, x, z),
    );
    return MathUtils.clamp((distance - meadowMargin) * 7.26, 0, 1);
}

// The first 3, 6 and 8 samples cover the whole bank at each detail level.
const vergeOrder = [1, 6, 3, 5, 0, 7, 2, 4];

// Interleave four passes over an 8x8 grid. Every prefix covers the whole
// patch. Stable cell seeds also keep crop edits from reshuffling nearby grass.
export function createMeadowGeometry(
    tiles: MeadowTile[],
    gardenId: number,
    batchTiles = false,
) {
    const capacity = tiles.reduce(
        (total, tile) =>
            total +
            (tile.vergeOnly ? 0 : 64) +
            tile.verges.length * vergeOrder.length,
        0,
    );
    const roots = new Float32Array(capacity * 4);
    const detail = new Uint8Array(roots.length);
    const owners = batchTiles ? new Uint16Array(capacity) : undefined;
    const bounds = new Box3();
    const counts = [0];
    let count = 0;
    let hash = 0;
    function random() {
        hash = (hash + 0x6d2b79f5) | 0;
        let v = Math.imul(hash ^ (hash >>> 15), 1 | hash);
        v = (v + Math.imul(v ^ (v >>> 7), 61 | v)) ^ v;
        return ((v ^ (v >>> 14)) >>> 0) / 4294967296;
    }

    function seed(tile: MeadowTile, rank: number) {
        hash =
            Math.imul(tile.x + 812, 73856093) ^
            Math.imul(tile.z + 1136, 19349663) ^
            Math.imul(gardenId, 16777619) ^
            Math.imul(rank + 1, 0x6d2b79f5);
    }
    function addRoot(
        index: number,
        x: number,
        y: number,
        z: number,
        scale: number,
    ) {
        const patch =
            0.48 * Math.sin(x * 2.35 + z * 1.6 + Math.cos(z * 3.2)) +
            0.32 * Math.sin(z * 3.8 - x * 1.3 + Math.sin(x * 3 + 4)) +
            0.2 * Math.cos(x * 5 + z * 4.2);
        const angle = random() * 2 * Math.PI;
        if (owners) owners[count] = index;
        const i = count++ * 4;
        roots[i] = x;
        roots[i + 1] = y;
        roots[i + 2] = z;
        roots[i + 3] = (0.91 + 0.24 * patch + 0.46 * (random() - 0.5)) * scale;
        detail[i] = Math.round(127.5 * (1 + Math.cos(angle)));
        detail[i + 1] = Math.round(127.5 * (1 + Math.sin(angle)));
        detail[i + 2] = Math.round(
            255 *
                MathUtils.clamp(
                    0.5 + 0.42 * patch + 0.4 * (random() - 0.5),
                    0,
                    1,
                ),
        );
        detail[i + 3] = 255; // Full growth until local snow reaches this root.
    }

    for (let rank = 0; rank < 64; rank++) {
        const pass = rank >> 4;
        const col = ((rank & 3) << 1) + (pass & 1);
        const row =
            (((rank >> 2) & 1) << 2) +
            ((((rank >> 3) & 1) ^ (rank & 1)) << 1) +
            ((pass ^ (pass >> 1)) & 1);
        for (let index = 0; index < tiles.length; index++) {
            const tile = tiles[index];
            if (tile.vergeOnly) continue;
            seed(tile, rank);
            const dx = (col + 0.06 + 0.88 * random()) / 8 - 0.5,
                dz = (row + 0.06 + 0.88 * random()) / 8 - 0.5;
            const edge = clearance(tile, dx, dz);
            if (edge === 0) continue;
            const x = tile.x + dx,
                z = tile.z + dz;
            addRoot(
                index,
                x,
                meadowHeight(tile, dx, dz),
                z,
                0.52 + 0.48 * edge,
            );
        }
        // Pack the raised verge into the same LOD prefixes and owner buffers
        // as the lawn, leaving its seeded interior placements untouched.
        if (rank % 8 === 7) {
            const slot = vergeOrder[rank >> 3];
            for (let index = 0; index < tiles.length; index++) {
                const tile = tiles[index];
                for (const verge of tile.verges) {
                    seed(tile, 64 + verge.turn * 8 + slot);
                    const along = (slot + 0.08 + random() * 0.84) / 8;
                    const crest = terrainVergeCrest(along, verge.variant, {
                        start: verge.taperStart,
                        end: verge.taperEnd,
                    });
                    const [dx, dz] = rotateQuarter(
                        [
                            0.5 + crest.reach * (0.25 + 0.7 * random()),
                            along - 0.5,
                        ],
                        verge.turn,
                    );
                    if (
                        (tile.footprint?.lowCover || tile.neighbors) &&
                        nearestProp(tile, dx, dz) <= meadowMargin
                    )
                        continue;
                    addRoot(
                        index,
                        tile.x + dx,
                        tile.top.base + tile.top.height + crest.height,
                        tile.z + dz,
                        0.39 + 0.43 * random(),
                    );
                }
            }
        }
        counts.push(count);
    }
    const geometry = tuftGeometry();
    const points = new InstancedBufferAttribute(roots, 4);
    geometry.setAttribute('meadowRoot', points);
    const variations = new InstancedBufferAttribute(detail, 4, true);
    geometry.setAttribute('meadowDetail', variations);
    // Use the same margin for a single tile as for the original patch,
    // including the tallest tips at full growth and the maximum gust.
    const tileBounds = tiles.map((tile) => terrainTileBounds(tile, 0.95, 0.34));
    for (const tile of tileBounds) bounds.union(tile);
    const compact =
        owners &&
        createVisibleInstances(tileBounds, owners, [points, variations]);
    let snowChanged = false;
    function visibleCount(frame: CameraFrame, level: MeadowLevel) {
        if (!compact) return counts[level];
        const instances = compact(frame, counts[level], snowChanged);
        snowChanged = false;
        return instances;
    }
    geometry.boundingBox = bounds;
    geometry.boundingSphere = bounds.getBoundingSphere(new Sphere());
    // Only the fourth byte changes with magic snow. The shader takes the
    // lower of local and weather growth, without visiting areas per vertex.
    let version = -1;
    let offsetX = 0,
        offsetZ = 0;
    let affected = false;
    let visible = true;
    function localSnow(
        field: LocalSnowCoverField | undefined,
        offset: Vector3,
    ) {
        const nextVersion = field?.getVersion() ?? -1;
        if (
            version === nextVersion &&
            offsetX === offset.x &&
            offsetZ === offset.z
        )
            return visible;
        version = nextVersion;
        offsetX = offset.x;
        offsetZ = offset.z;
        const reach = field?.getReach();
        const nearby =
            reach?.length &&
            tiles.some(({ x, z }) =>
                localSnowCoverReaches(reach, x + offsetX, z + offsetZ),
            );
        if (!nearby && !affected) return true;
        let changed = false;
        affected = false;
        visible = false;
        for (let i = 0; i < count * 4; i += 4) {
            const growth =
                nearby && field
                    ? Math.round(
                          255 *
                              meadowGrowth(
                                  field.resolveCover(
                                      roots[i] + offsetX,
                                      roots[i + 2] + offsetZ,
                                  ),
                              ),
                      )
                    : 255;
            if (detail[i + 3] !== growth) {
                detail[i + 3] = growth;
                changed = true;
            }
            if (growth < 255) affected = true;
            if (growth > 0) visible = true;
        }
        if (changed) {
            if (compact) snowChanged = true;
            else variations.needsUpdate = true;
        }
        return visible;
    }
    return { geometry, counts, bounds, localSnow, visibleCount };
}

export type MeadowLevel = 0 | 24 | 48 | 64;

/** CSS pixels per tile, adjusted by the same model-detail scale as props. */
export function meadowLevel(
    pixels: number,
    density: number,
    previous: MeadowLevel = 0,
): MeadowLevel {
    if (density <= 0 || pixels < (previous ? 23 : 27)) return 0;
    if (density <= 0.25 || pixels < (previous >= 48 ? 57 : 66)) return 24;
    if (pixels < (previous === 64 ? 110 : 126)) return 48;
    return 64;
}
