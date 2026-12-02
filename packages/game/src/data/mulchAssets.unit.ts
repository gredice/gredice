import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { type BufferGeometry, Color, Mesh } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { resolveGroundMulchPatch } from '../entities/raisedBed/groundMulchBatches';
import {
    createMulchBlockPatchGeometry,
    createMulchPatchGeometry,
    fullMulchPatchConnectionMask,
    getMulchPatchConnectionMask,
    getMulchPatchConnectionsFromMask,
    getReducedMulchPieceSet,
    growMulchPiece,
    isolatedMulchPatchConnectionMask,
    layMulchPatchPieces,
    type MulchBlockName,
    type MulchPiece,
    type MulchPieceDetail,
    mulchBedColors,
    mulchBlockNames,
    mulchPatchConnectionMasks,
    mulchPatchTopY,
    type ReducedMulchPieces,
    readMulchPieces,
    readReducedMulchPieces,
    resolveMulchPatchConnectionMask,
    turnMulchPatchConnectionMask,
} from '../entities/raisedBed/mulchPatchGeometry';
import {
    getFieldMulchPatch,
    getRaisedBedSoilBounds,
    getWholeBedMulchPatch,
} from '../entities/raisedBed/raisedBedMulchPlacement';
import {
    resolveRaisedBedMulchPieceDetail,
    resolveRaisedBedMulchPieceOptions,
} from '../entities/raisedBed/raisedBedMulchRenderGroups';
import {
    reducedMulchPieceRules,
    selectReducedMulchPieces,
    wholeRaisedBedMulchScales,
} from '../entities/raisedBed/reducedMulchPieceSelection';
import { reducedMulchPieceTable } from '../entities/raisedBed/reducedMulchPieceTable';
import { getRaisedBedFootprintSegments } from '../utils/raisedBedBlocks';
import { gameAssetModels } from './models';

const manifestPath = fileURLToPath(
    new URL('../../../../assets/game-assets.json', import.meta.url),
);

/** The node and mesh name of each model, which the game looks up. */
const mulchObjectNames = {
    MulchCoconut: 'Mulch Coconut',
    MulchHey: 'Mulch Hey',
    MulchWood: 'Mulch Wood',
} satisfies Record<MulchBlockName, string>;

/**
 * Triangles a tile alone or in a bed's middle may draw: its pieces and the
 * bed. Mulch covers whole areas, so such a tile stays under the stone
 * walkway (396) and the gravel block (492) beside it. A tile round an inner
 * corner draws seam pieces on both its joined sides and the corner's arc,
 * up to `mostOnATile` in `recordedMulchTriangles`.
 */
const maxTileTriangles = 400;
/** Pieces start in the bed and stay low, so props stand on mulch as before. */
const pieceFoot = 0.02;
const maxPieceTop = 0.06;

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
}

function readModel(name: MulchBlockName) {
    return readFileSync(
        fileURLToPath(
            new URL(
                `../../../../apps/garden/public/assets/models/${name}.glb`,
                import.meta.url,
            ),
        ),
    );
}

async function loadModelGeometry(name: MulchBlockName) {
    const gltf = await new GLTFLoader().parseAsync(
        Uint8Array.from(readModel(name)).buffer,
        '',
    );
    const model = gltf.scene.getObjectByName(
        mulchObjectNames[name].replace(' ', '_'),
    );
    assert.ok(model instanceof Mesh, `${name}: mesh ${mulchObjectNames[name]}`);
    const geometry: unknown = model.geometry;
    assert.ok(isBufferGeometry(geometry), name);

    return geometry;
}

function isBufferGeometry(value: unknown): value is BufferGeometry {
    return isRecord(value) && value.isBufferGeometry === true;
}

function triangleCount(geometry: BufferGeometry) {
    return (
        (geometry.getIndex()?.count ??
            geometry.getAttribute('position').count) / 3
    );
}

/**
 * The soil of one raised-bed block, as `raisedBedMulchPlacement.unit.ts`
 * measures it on the `Raised Bed U` model.
 */
const raisedBedBlockSoil = { maxX: 0.5, maxZ: 0.39, minX: -0.39, minZ: -0.39 };

/** The connections of a ground tile joined to mulch on some of its sides. */
const groundTileJoins = {
    alone: isolatedMulchPatchConnectionMask,
    oneSide: getMulchPatchConnectionMask({
        e: false,
        n: true,
        s: false,
        w: false,
    }),
    twoSidesInLine: getMulchPatchConnectionMask({
        e: false,
        n: true,
        s: true,
        w: false,
    }),
    twoSidesAtCorner: getMulchPatchConnectionMask({
        e: true,
        n: true,
        ne: true,
        s: false,
        w: false,
    }),
    // Joined on two sides that meet, with no mulch on the diagonal between
    // them: the bed has an inner corner there.
    twoSidesAtInnerCorner: getMulchPatchConnectionMask({
        e: true,
        n: true,
        s: false,
        w: false,
    }),
    threeSides: getMulchPatchConnectionMask({
        e: true,
        n: true,
        ne: true,
        s: true,
        se: true,
        w: false,
    }),
    allSides: fullMulchPatchConnectionMask,
};

/**
 * Triangles a mulch draws, as the game builds its patches: a ground tile
 * alone and joined to mulch on one to four sides, and a raised bed covered
 * whole or one field at a time. A ground tile's pieces lie the same way
 * whichever side its neighbour is on, so each joined case gives the fewest
 * and the most triangles over the four sides it can face; `mostOnATile` is
 * the most over every way a tile can be joined. `reduced` is the detail of
 * the low tier; medium and high draw `full`.
 */
function measureMulchTriangles(
    blockName: MulchBlockName,
    model: BufferGeometry,
    detail: MulchPieceDetail,
) {
    const ground = Object.fromEntries(
        Object.entries(groundTileJoins).map(([join, mask]) => {
            const counts = [0, 1, 2, 3].map((turns) => {
                const geometry = createMulchBlockPatchGeometry({
                    blockName,
                    detail,
                    mask: turnMulchPatchConnectionMask(mask, turns),
                    model,
                });
                const triangles = triangleCount(geometry);
                geometry.dispose();
                return triangles;
            });
            return [join, [Math.min(...counts), Math.max(...counts)]];
        }),
    );
    const segments = getRaisedBedFootprintSegments(0).map((segment) => ({
        origin: [segment.offset.x, 0, segment.offset.z] as const,
        rotationQuarterTurns: segment.shapeRotation,
    }));
    const wholeBed = getWholeBedMulchPatch(
        getRaisedBedSoilBounds(raisedBedBlockSoil, segments),
        0,
    );
    const field = getFieldMulchPatch({
        blockIndex: 0,
        localPositionIndex: 4,
        orientation: 'vertical',
        origin: [0, 0, 0],
        y: 0,
    });
    const raisedBed = (
        mask: number,
        { scale }: { scale: [number, number, number] },
    ) => {
        const geometry = createMulchBlockPatchGeometry({
            blockName,
            detail: resolveRaisedBedMulchPieceDetail({ scale }, detail),
            mask,
            model,
            ...resolveRaisedBedMulchPieceOptions({ mask, scale }),
        });
        const triangles = triangleCount(geometry);
        geometry.dispose();
        return triangles;
    };

    const mostOnATile = Math.max(
        ...mulchPatchConnectionMasks.map((mask) => {
            const geometry = createMulchBlockPatchGeometry({
                blockName,
                detail,
                mask,
                model,
            });
            const triangles = triangleCount(geometry);
            geometry.dispose();
            return triangles;
        }),
    );

    return {
        ground,
        mostOnATile,
        raisedBed: {
            wholeBed: raisedBed(fullMulchPatchConnectionMask, wholeBed),
            fieldAlone: raisedBed(isolatedMulchPatchConnectionMask, field),
            fieldAmongMulch: raisedBed(fullMulchPatchConnectionMask, field),
        },
    };
}

function footprint(geometry: BufferGeometry) {
    geometry.computeBoundingBox();
    const box = geometry.boundingBox;
    assert.ok(box);

    return box;
}

/**
 * Triangles per patch, from `measureMulchTriangles`: every piece on medium
 * and high (`full`), and the low tier's pieces (`reduced`). GAME_ART.md
 * records the same numbers under Mulch.
 */
const recordedMulchTriangles = {
    MulchCoconut: {
        full: {
            ground: {
                alone: [292, 292],
                oneSide: [287, 311],
                twoSidesInLine: [297, 306],
                twoSidesAtCorner: [309, 321],
                twoSidesAtInnerCorner: [324, 336],
                threeSides: [322, 331],
                allSides: [356, 356],
            },
            mostOnATile: 416,
            raisedBed: { wholeBed: 710, fieldAlone: 94, fieldAmongMulch: 92 },
        },
        reduced: {
            ground: {
                alone: [238, 238],
                oneSide: [224, 233],
                twoSidesInLine: [210, 219],
                twoSidesAtCorner: [225, 234],
                twoSidesAtInnerCorner: [240, 249],
                threeSides: [235, 244],
                allSides: [230, 230],
            },
            mostOnATile: 320,
            raisedBed: { wholeBed: 458, fieldAlone: 94, fieldAmongMulch: 92 },
        },
    },
    MulchHey: {
        full: {
            ground: {
                alone: [232, 232],
                oneSide: [232, 264],
                twoSidesInLine: [234, 272],
                twoSidesAtCorner: [265, 291],
                twoSidesAtInnerCorner: [266, 306],
                threeSides: [290, 322],
                allSides: [362, 362],
            },
            mostOnATile: 402,
            raisedBed: { wholeBed: 722, fieldAlone: 86, fieldAmongMulch: 78 },
        },
        reduced: {
            ground: {
                alone: [166, 166],
                oneSide: [152, 164],
                twoSidesInLine: [138, 152],
                twoSidesAtCorner: [157, 171],
                twoSidesAtInnerCorner: [166, 186],
                threeSides: [164, 176],
                allSides: [198, 198],
            },
            mostOnATile: 248,
            raisedBed: { wholeBed: 394, fieldAlone: 86, fieldAmongMulch: 78 },
        },
    },
    MulchWood: {
        full: {
            ground: {
                alone: [246, 246],
                oneSide: [262, 278],
                twoSidesInLine: [294, 294],
                twoSidesAtCorner: [293, 309],
                twoSidesAtInnerCorner: [308, 324],
                threeSides: [340, 340],
                allSides: [386, 386],
            },
            mostOnATile: 446,
            raisedBed: { wholeBed: 770, fieldAlone: 134, fieldAmongMulch: 66 },
        },
        reduced: {
            ground: {
                alone: [182, 182],
                oneSide: [182, 198],
                twoSidesInLine: [198, 198],
                twoSidesAtCorner: [197, 213],
                twoSidesAtInnerCorner: [212, 228],
                threeSides: [228, 228],
                allSides: [226, 226],
            },
            mostOnATile: 318,
            raisedBed: { wholeBed: 450, fieldAlone: 134, fieldAmongMulch: 66 },
        },
    },
} satisfies Record<
    MulchBlockName,
    Record<MulchPieceDetail, ReturnType<typeof measureMulchTriangles>>
>;

/**
 * SHA-256 of every full-detail patch, built before the low tier existed:
 * each ground mask, each mask as a raised-bed field, and the whole bed at
 * each size the game lays it (`wholeRaisedBedMulchScales`).
 */
const fullDetailDigests = {
    MulchCoconut:
        'c0a16c1cab8b0292e5ca92d69e70f6ecf65de1853ade8fffe7458b5bfa2a958e',
    MulchHey:
        'd1176422b6be7f2366993476e865a6533b766bde146a8f862aa5bc75745f3c01',
    MulchWood:
        'ad0ba59ce3272d6bc7fce68d2b63d2c24ef79df5c7c62fb42d635610a97f39b6',
} satisfies Record<MulchBlockName, string>;

function updateGeometryHash(
    hash: ReturnType<typeof createHash>,
    geometry: BufferGeometry,
) {
    for (const name of Object.keys(geometry.attributes).sort()) {
        const { array } = geometry.getAttribute(name);
        hash.update(name);
        hash.update(
            Buffer.from(array.buffer, array.byteOffset, array.byteLength),
        );
    }
    const index = geometry.getIndex();
    if (index) {
        const { array } = index;
        hash.update(
            Buffer.from(array.buffer, array.byteOffset, array.byteLength),
        );
    }
}

function geometryDigest(geometry: BufferGeometry) {
    const hash = createHash('sha256');
    updateGeometryHash(hash, geometry);
    return hash.digest('hex');
}

/** A patch as its instance draws it, in tiles. */
type LaidPatch = {
    depth: number;
    geometry: BufferGeometry;
    /** Quarter turns of the instance. */
    turns: number;
    width: number;
    x: number;
    z: number;
};

/** Raster cells along a tile in `measureVisibleCover`. */
const coverCellsPerTile = 64;

/**
 * Where pieces show from above over laid patches, as a raster of
 * `coverCellsPerTile` cells to a tile from the origin. A piece starts in the
 * bed, so it covers only where it rises over the bed's top; the bed itself
 * covers nothing.
 */
function measureVisibleCover(
    patches: readonly LaidPatch[],
    columns: number,
    rows: number,
) {
    const size = coverCellsPerTile;
    const covered = new Uint8Array(columns * rows);
    for (const patch of patches) {
        const position = patch.geometry.getAttribute('position');
        const index = patch.geometry.getIndex();
        assert.ok(index);
        for (let offset = 0; offset < index.count; offset += 3) {
            const [a, b, c] = [0, 1, 2].map((corner) => {
                const vertex = index.getX(offset + corner);
                let x = position.getX(vertex) * patch.width;
                let z = position.getZ(vertex) * patch.depth;
                for (let turn = 0; turn < patch.turns; turn += 1) {
                    [x, z] = [z, -x];
                }
                return {
                    x: (x + patch.x) * size,
                    y: position.getY(vertex),
                    z: (z + patch.z) * size,
                };
            });
            if (!a || !b || !c) continue;
            // The bed's own faces lie at or under its top: only pieces count.
            if (Math.max(a.y, b.y, c.y) <= mulchPatchTopY + 0.000_01) continue;
            const area = (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x);
            if (Math.abs(area) < 1e-9) continue;
            const weight = (
                x: number,
                z: number,
                from: { x: number; z: number },
                to: { x: number; z: number },
            ) =>
                ((to.x - from.x) * (z - from.z) -
                    (to.z - from.z) * (x - from.x)) /
                area;
            const fromColumn = Math.max(0, Math.floor(Math.min(a.x, b.x, c.x)));
            const toColumn = Math.min(
                columns - 1,
                Math.ceil(Math.max(a.x, b.x, c.x)),
            );
            const fromRow = Math.max(0, Math.floor(Math.min(a.z, b.z, c.z)));
            const toRow = Math.min(
                rows - 1,
                Math.ceil(Math.max(a.z, b.z, c.z)),
            );
            for (let column = fromColumn; column <= toColumn; column += 1) {
                for (let row = fromRow; row <= toRow; row += 1) {
                    const x = column + 0.5;
                    const z = row + 0.5;
                    const toA = weight(x, z, b, c);
                    const toB = weight(x, z, c, a);
                    const toC = weight(x, z, a, b);
                    if (
                        toA >= 0 &&
                        toB >= 0 &&
                        toC >= 0 &&
                        toA * a.y + toB * b.y + toC * c.y > mulchPatchTopY
                    ) {
                        covered[row * columns + column] = 1;
                    }
                }
            }
        }
    }

    return covered;
}

/**
 * The share of the cells of each zone that pieces cover. `zoneOf` names the
 * zone of a point, in tiles from the origin, or leaves it out.
 */
function measureZoneCover(
    covered: Uint8Array,
    columns: number,
    zoneOf: (x: number, z: number) => string | undefined,
) {
    const cells = new Map<string, { count: number; covered: number }>();
    for (const [cell, value] of covered.entries()) {
        const zone = zoneOf(
            ((cell % columns) + 0.5) / coverCellsPerTile,
            (Math.floor(cell / columns) + 0.5) / coverCellsPerTile,
        );
        if (zone === undefined) continue;
        const entry = cells.get(zone) ?? { count: 0, covered: 0 };
        entry.count += 1;
        entry.covered += value;
        cells.set(zone, entry);
    }

    return new Map(
        [...cells].map(([zone, entry]) => [zone, entry.covered / entry.count]),
    );
}

/**
 * The share of each zone's cover on medium and high that the low tier
 * keeps, given the cover on each tier.
 */
function keptCoverShares(
    measure: (detail: MulchPieceDetail) => Map<string, number>,
) {
    const full = measure('full');
    const reduced = measure('reduced');

    return [...full].map(([zone, share]) => ({
        kept: (reduced.get(zone) ?? 0) / share,
        zone,
    }));
}

/** Ground tiles laid as the game lays them, each turned by its position. */
function layGroundTiles(
    blockName: MulchBlockName,
    model: BufferGeometry,
    detail: MulchPieceDetail,
    tiles: readonly (readonly [number, number])[],
): LaidPatch[] {
    const targets = tiles.map(([x, z]) => ({
        position: [x, 0, z] as const,
        size: [1, 1] as const,
    }));

    return targets.map((target) => {
        const [x, , z] = target.position;
        const { mask, turns } = resolveGroundMulchPatch(
            blockName,
            x,
            z,
            0,
            resolveMulchPatchConnectionMask(target, targets),
        );
        return {
            depth: 1,
            geometry: createMulchBlockPatchGeometry({
                blockName,
                detail,
                mask,
                model,
            }),
            turns,
            width: 1,
            x,
            z,
        };
    });
}

describe('mulch assets', () => {
    it('keep the object and material names the game looks up', () => {
        for (const name of mulchBlockNames) {
            const model = readModel(name);
            const document: unknown = JSON.parse(
                model
                    .subarray(20, 20 + model.readUInt32LE(12))
                    .toString('utf8'),
            );
            assert.ok(isRecord(document));
            for (const kind of ['nodes', 'meshes']) {
                const entries: unknown = document[kind];
                assert.ok(Array.isArray(entries));
                assert.deepEqual(
                    entries.map((entry) => isRecord(entry) && entry.name),
                    [mulchObjectNames[name]],
                    `${name} ${kind}`,
                );
            }
            assert.ok(Array.isArray(document.materials));
            assert.deepEqual(
                document.materials.map(
                    (material) => isRecord(material) && material.name,
                ),
                ['Material.ColorPaletteMain'],
            );
        }
    });

    it('stay a third of a tile wide and rest on the ground', async () => {
        for (const name of mulchBlockNames) {
            const { max, min } = footprint(await loadModelGeometry(name));
            // The flat models they replace were 0.33 wide and 0.033 tall.
            for (const size of [max.x - min.x, max.z - min.z]) {
                assert.ok(size > 0.33 && size < 0.36, `${name}: ${size} wide`);
            }
            assert.ok(Math.abs(min.y) < 0.000_01, name);
            assert.ok(max.y <= maxPieceTop, `${name}: ${max.y} tall`);
        }
    });

    it('use a cache version matching the exported model', () => {
        const manifest: unknown = JSON.parse(
            readFileSync(manifestPath, 'utf8'),
        );
        assert.ok(isRecord(manifest));
        assert.ok(Array.isArray(manifest.assets));

        for (const name of mulchBlockNames) {
            const version = createHash('sha256')
                .update(readModel(name))
                .digest('hex')
                .slice(0, 12);
            const asset: unknown = manifest.assets.find(
                (entry) => isRecord(entry) && entry.name === name,
            );
            assert.ok(isRecord(asset));
            assert.equal(asset.version, version, name);
            assert.equal(
                gameAssetModels[name].url,
                `/assets/models/${name}.glb?v=${version}`,
            );
        }
    });

    it('carry pieces the game can tell apart, low enough to stand on', async () => {
        for (const name of mulchBlockNames) {
            const pieces = readMulchPieces(await loadModelGeometry(name));
            assert.ok(pieces.length >= 12, `${name}: ${pieces.length} pieces`);

            for (const piece of pieces) {
                assert.equal(piece.colors.length, piece.positions.length);
                assert.equal(piece.indices.length % 3, 0);
                for (
                    let offset = 0;
                    offset < piece.positions.length;
                    offset += 3
                ) {
                    const [x = 0, y = 0, z = 0] = piece.positions.slice(
                        offset,
                        offset + 3,
                    );
                    // Tile units: a piece may reach a little over the tile
                    // edge, onto a mulch neighbour.
                    assert.ok(Math.abs(x) <= 0.536 && Math.abs(z) <= 0.536);
                    assert.ok(
                        y >= pieceFoot - 0.000_01 && y <= maxPieceTop,
                        `${name}: piece vertex at ${y}`,
                    );
                }
            }
        }
    });

    it('are built with the bed colour the game draws under the pieces', async () => {
        for (const name of mulchBlockNames) {
            const model = await loadModelGeometry(name);
            const uv = model.getAttribute('uv');
            const color = model.getAttribute('color');
            const expected = new Color(mulchBedColors[name]);
            let bedVertices = 0;
            for (let index = 0; index < uv.count; index += 1) {
                // Bed vertices carry a UV outside the tile.
                if (uv.getX(index) <= 1.5) {
                    continue;
                }

                bedVertices += 1;
                assert.ok(
                    Math.abs(color.getX(index) - expected.r) < 0.003 &&
                        Math.abs(color.getY(index) - expected.g) < 0.003 &&
                        Math.abs(color.getZ(index) - expected.b) < 0.003,
                    `${name}: bed is not ${mulchBedColors[name]}`,
                );
            }
            assert.ok(bedVertices > 0, name);
        }
    });

    it('keep a tile within the triangle budget', async () => {
        for (const name of mulchBlockNames) {
            const pieces = readMulchPieces(await loadModelGeometry(name));
            const pieceTriangles = (mask: number) => {
                const connections = getMulchPatchConnectionsFromMask(mask);
                const bed = createMulchPatchGeometry({ connections });
                const tile = createMulchPatchGeometry({
                    connections,
                    layout: { bedColor: mulchBedColors[name], pieces },
                });
                const counts = {
                    pieces: triangleCount(tile) - triangleCount(bed),
                    tile: triangleCount(tile),
                };
                bed.dispose();
                tile.dispose();

                return counts;
            };
            const joined = pieceTriangles(fullMulchPatchConnectionMask);
            const alone = pieceTriangles(isolatedMulchPatchConnectionMask);

            assert.ok(
                joined.tile <= maxTileTriangles,
                `${name}: ${joined.tile} triangles joined`,
            );
            assert.ok(
                alone.tile <= maxTileTriangles,
                `${name}: ${alone.tile} triangles alone`,
            );
            // A joined tile draws every piece. A tile alone leaves out the
            // ones along its sides, and still shows a covered bed.
            assert.ok(
                alone.pieces < joined.pieces &&
                    alone.pieces >= joined.pieces / 3,
                `${name}: ${alone.pieces} of ${joined.pieces} piece triangles alone`,
            );
        }
    });

    it('draw the triangles recorded in GAME_ART.md on every tier', async () => {
        for (const name of mulchBlockNames) {
            const model = await loadModelGeometry(name);
            assert.deepEqual(
                {
                    full: measureMulchTriangles(name, model, 'full'),
                    reduced: measureMulchTriangles(name, model, 'reduced'),
                },
                recordedMulchTriangles[name],
                name,
            );
        }
    });

    it('draw medium and high byte for byte as before the low tier', async () => {
        for (const name of mulchBlockNames) {
            const model = await loadModelGeometry(name);
            const hash = createHash('sha256');
            const add = (
                options: Omit<
                    Parameters<typeof createMulchBlockPatchGeometry>[0],
                    'blockName' | 'model'
                >,
            ) => {
                const geometry = createMulchBlockPatchGeometry({
                    blockName: name,
                    model,
                    ...options,
                });
                // Leaving the detail out draws every piece, as before.
                const full = createMulchBlockPatchGeometry({
                    blockName: name,
                    detail: 'full',
                    model,
                    ...options,
                });
                assert.equal(geometryDigest(full), geometryDigest(geometry));
                updateGeometryHash(hash, geometry);
                geometry.dispose();
                full.dispose();
            };
            for (const mask of mulchPatchConnectionMasks) {
                add({ mask });
                add({
                    mask,
                    ...resolveRaisedBedMulchPieceOptions({
                        mask,
                        scale: [0.285, 1, 0.27],
                    }),
                });
            }
            for (const scale of wholeRaisedBedMulchScales) {
                add({
                    mask: fullMulchPatchConnectionMask,
                    ...resolveRaisedBedMulchPieceOptions({
                        mask: fullMulchPatchConnectionMask,
                        scale,
                    }),
                });
            }
            // Every ground and raised-bed patch, measured on the code before
            // the low tier's pieces were added (#5926).
            assert.equal(hash.digest('hex'), fullDetailDigests[name], name);
        }
    });

    it('keep the low tier picks up to date with the models', async () => {
        for (const name of mulchBlockNames) {
            const model = await loadModelGeometry(name);
            assert.deepEqual(
                selectReducedMulchPieces(name, readMulchPieces(model)),
                reducedMulchPieceTable[name],
                `${name}: run pnpm --filter @gredice/game generate:reduced-mulch`,
            );
        }
    });

    it('size the whole raised bed the selection lays as the game does', () => {
        const scales = [0, 1, 2, 3].map((rotation) => {
            const segments = getRaisedBedFootprintSegments(rotation).map(
                (segment) => ({
                    origin: [segment.offset.x, 0, segment.offset.z] as const,
                    rotationQuarterTurns: segment.shapeRotation,
                }),
            );
            return getWholeBedMulchPatch(
                getRaisedBedSoilBounds(raisedBedBlockSoil, segments),
                0,
            ).scale.map((value) => Number(value.toFixed(6)));
        });
        for (const scale of scales) {
            assert.ok(
                wholeRaisedBedMulchScales.some(
                    (sampled) => sampled.join() === scale.join(),
                ),
                `${scale.join()}`,
            );
        }
    });

    it('draw the low tier pieces as the model has them, only fewer and grown', async () => {
        for (const name of mulchBlockNames) {
            const model = await loadModelGeometry(name);
            const pieces = readMulchPieces(model);
            for (const [set, mask] of [
                ['bed', fullMulchPatchConnectionMask],
                ['edge', isolatedMulchPatchConnectionMask],
            ] as const) {
                assert.equal(getReducedMulchPieceSet(mask), set);
                const pick: ReducedMulchPieces =
                    reducedMulchPieceTable[name][set];
                const reduced = readReducedMulchPieces(name, model, mask);
                assert.equal(
                    readReducedMulchPieces(name, model, mask),
                    reduced,
                );
                assert.equal(pieces.length, pick.pieceCount, name);
                assert.equal(reduced.length, pick.keep.length, name);
                for (const [slot, index] of pick.keep.entries()) {
                    const piece = pieces[index];
                    assert.ok(piece, `${name}: piece ${index}`);
                    const [scale = 1, anchorX = 0, anchorZ = 0] =
                        pick.grow[index] ?? [];
                    // Shape, colours and heights stay; only x and z grow, by
                    // at most a quarter, and straw not at all.
                    assert.deepEqual(
                        reduced[slot],
                        growMulchPiece(piece, scale, [anchorX, anchorZ]),
                    );
                    assert.ok(
                        scale >= 1 &&
                            scale <= reducedMulchPieceRules[name].scale,
                        `${name}: piece ${index} grows ${scale} times`,
                    );
                    assert.ok(
                        [anchorX, anchorZ].every((value) =>
                            [-1, 0, 1].includes(value),
                        ),
                    );
                }
            }
        }
    });

    it('draw each low tier piece exactly where medium and high draw it', async () => {
        const patches = [
            ...mulchPatchConnectionMasks.map((mask) => ({
                connections: getMulchPatchConnectionsFromMask(mask),
                layout: {},
            })),
            ...wholeRaisedBedMulchScales.map((scale) => {
                const options = resolveRaisedBedMulchPieceOptions({
                    mask: fullMulchPatchConnectionMask,
                    scale,
                });
                return {
                    connections: getMulchPatchConnectionsFromMask(
                        fullMulchPatchConnectionMask,
                    ),
                    layout: {
                        repeat: options.pieceRepeat,
                        scale: options.pieceScale,
                        turns: options.pieceTurns,
                        wallInset: options.pieceWallInset,
                    },
                };
            }),
        ];
        for (const name of mulchBlockNames) {
            const model = await loadModelGeometry(name);
            const pieces = readMulchPieces(model);
            for (const set of ['bed', 'edge'] as const) {
                const pick: ReducedMulchPieces =
                    reducedMulchPieceTable[name][set];
                for (const index of pick.keep) {
                    const piece = pieces[index];
                    assert.ok(piece);
                    const [scale = 1, anchorX = 0, anchorZ = 0] =
                        pick.grow[index] ?? [];
                    for (const { connections, layout } of patches) {
                        const laid = (drawn: MulchPiece) =>
                            layMulchPatchPieces({
                                connections,
                                layout: { ...layout, pieces: [drawn] },
                            }).length;
                        const drawn = laid(piece);
                        // Grown, a piece still keeps to the tile's edges, its
                        // rounded and inner corners and a raised bed's frame,
                        // and comes onto no tile that leaves it out, at its
                        // size and every size on the way to it.
                        for (
                            let step = 1;
                            step <= Math.round((scale - 1) * 100);
                            step += 1
                        ) {
                            assert.equal(
                                laid(
                                    growMulchPiece(piece, 1 + step / 100, [
                                        anchorX,
                                        anchorZ,
                                    ]),
                                ),
                                drawn,
                                `${name}: piece ${index} at ${1 + step / 100}`,
                            );
                        }
                    }
                }
            }
        }
    });

    it("cover a bed's middle evenly on the low tier, out to where tiles meet", async () => {
        const size = coverCellsPerTile;
        const tiles = Array.from(
            { length: 64 },
            (_, index) => [1 + (index % 8), 1 + Math.floor(index / 8)] as const,
        );
        for (const name of mulchBlockNames) {
            const model = await loadModelGeometry(name);
            // The tiles of a bed of eight by eight whose neighbours are all
            // joined on every side, from each tile's middle out to where it
            // meets its neighbours, whose pieces reach over, and its corners,
            // where four tiles meet.
            const shares = keptCoverShares((detail) =>
                measureZoneCover(
                    measureVisibleCover(
                        layGroundTiles(name, model, detail, tiles),
                        10 * size,
                        10 * size,
                    ),
                    10 * size,
                    (x, z) => {
                        const tileX = Math.round(x);
                        const tileZ = Math.round(z);
                        if (
                            Math.min(tileX, tileZ) < 3 ||
                            Math.max(tileX, tileZ) > 6
                        ) {
                            return undefined;
                        }
                        const across = Math.abs(x - tileX);
                        const along = Math.abs(z - tileZ);
                        return Math.min(across, along) >= 0.3
                            ? 'corners'
                            : `band ${Math.min(4, Math.floor(Math.max(across, along) * 10))}`;
                    },
                ),
            );
            // Each band keeps about as much of its cover as the others: a
            // bare strip where tiles meet would frame every tile of the bed,
            // and a bare ring round the middle would show a ring on each.
            for (const { kept, zone } of shares) {
                assert.ok(
                    kept >= 0.8,
                    `${name}, ${zone}: the low tier keeps ${kept.toFixed(3)} of the cover`,
                );
            }
        }
    });

    it('fill a raised bed up to its frame on the low tier', async () => {
        const size = coverCellsPerTile;
        for (const name of mulchBlockNames) {
            const model = await loadModelGeometry(name);
            for (const scale of wholeRaisedBedMulchScales) {
                const [width, , depth] = scale;
                const raisedBed = keptCoverShares((detail) =>
                    measureZoneCover(
                        measureVisibleCover(
                            [
                                {
                                    depth,
                                    geometry: createMulchBlockPatchGeometry({
                                        blockName: name,
                                        detail: resolveRaisedBedMulchPieceDetail(
                                            { scale },
                                            detail,
                                        ),
                                        mask: fullMulchPatchConnectionMask,
                                        model,
                                        ...resolveRaisedBedMulchPieceOptions({
                                            mask: fullMulchPatchConnectionMask,
                                            scale,
                                        }),
                                    }),
                                    turns: 0,
                                    width,
                                    x: width / 2,
                                    z: depth / 2,
                                },
                            ],
                            Math.ceil(width * size),
                            Math.ceil(depth * size),
                        ),
                        Math.ceil(width * size),
                        (x, z) => {
                            if (x > width || z > depth) return undefined;
                            const sides = [
                                ['frame +x', width - x],
                                ['frame -x', x],
                                ['frame +z', depth - z],
                                ['frame -z', z],
                            ] as const;
                            const [side, fromFrame] = sides.reduce(
                                (nearest, next) =>
                                    next[1] < nearest[1] ? next : nearest,
                            );
                            return fromFrame < 0.12 ? side : 'middle';
                        },
                    ),
                );
                for (const { kept, zone } of raisedBed) {
                    assert.ok(
                        kept >= 0.8,
                        `${name}, raised bed ${width} by ${depth}, ${zone}: the low tier keeps ${kept.toFixed(3)} of the cover`,
                    );
                }
            }
        }
    });

    it('keep a tile alone and the edge of a bed covered, ragged edge and all, on the low tier', async () => {
        const size = coverCellsPerTile;
        // A tile alone, and an L two tiles wide: its tiles are joined on one
        // side, at a corner and round an inner corner, each turned by its
        // place as the game turns it.
        const alone = [[1, 1]] as const;
        const edge = [
            ...Array.from({ length: 12 }, (_, index) => [
                4 + (index % 6),
                1 + Math.floor(index / 6),
            ]),
            ...Array.from({ length: 8 }, (_, index) => [
                4 + (index % 2),
                3 + Math.floor(index / 2),
            ]),
        ].map(([x = 0, z = 0]) => [x, z] as const);
        const inShape = new Set(edge.map((tile) => tile.join()));
        for (const name of mulchBlockNames) {
            const model = await loadModelGeometry(name);
            const shares = keptCoverShares((detail) =>
                measureZoneCover(
                    measureVisibleCover(
                        layGroundTiles(name, model, detail, [
                            ...alone,
                            ...edge,
                        ]),
                        11 * size,
                        8 * size,
                    ),
                    11 * size,
                    (x, z) => {
                        const tileX = Math.round(x);
                        const tileZ = Math.round(z);
                        const across = x - tileX;
                        const along = z - tileZ;
                        if (tileX === 1 && tileZ === 1) {
                            if (
                                Math.max(Math.abs(across), Math.abs(along)) <
                                0.2
                            ) {
                                return 'alone: middle';
                            }
                            return Math.abs(across) > Math.abs(along)
                                ? `alone: side ${across > 0 ? '+x' : '-x'}`
                                : `alone: side ${along > 0 ? '+z' : '-z'}`;
                        }
                        if (!inShape.has(`${tileX},${tileZ}`)) {
                            return undefined;
                        }
                        // The strip along each open side, where the pieces
                        // hang over the bed's edge.
                        const open = [
                            ['+x', [1, 0], 0.5 - across],
                            ['-x', [-1, 0], 0.5 + across],
                            ['+z', [0, 1], 0.5 - along],
                            ['-z', [0, -1], 0.5 + along],
                        ] as const;
                        for (const [side, [stepX, stepZ], fromSide] of open) {
                            if (
                                fromSide < 0.25 &&
                                !inShape.has(
                                    `${tileX + stepX},${tileZ + stepZ}`,
                                )
                            ) {
                                return `edge: ragged ${side}`;
                            }
                        }
                        return 'edge: inside';
                    },
                ),
            );
            for (const { kept, zone } of shares) {
                assert.ok(
                    kept >= 0.8,
                    `${name}, ${zone}: the low tier keeps ${kept.toFixed(3)} of the cover`,
                );
            }
        }
    });

    it("keep the seams between the tiles at a bed's edge as covered as their middles on the low tier", async () => {
        const size = coverCellsPerTile;
        // Every tile not joined on every side draws the edge pick: the whole
        // of a bed up to two tiles wide, and the outer ring of a larger one.
        // Where two such tiles meet, a bare strip would frame each tile.
        const shapes = {
            'bed of 2 by 2': [2, 2],
            'bed of 3 by 3': [3, 3],
            'bed of 5 by 5': [5, 5],
            'strip along x': [6, 2],
            'strip along z': [2, 6],
            'row along x': [6, 1],
            'row along z': [1, 6],
        } satisfies Record<string, [number, number]>;
        for (const name of mulchBlockNames) {
            const model = await loadModelGeometry(name);
            for (const [shape, [width, depth]] of Object.entries(shapes)) {
                // Tiles turn their pieces by where they lie, so the shape is
                // laid four times, each starting on a different turn, and
                // the cover is counted over all four.
                const stride = 4 * Math.ceil((width + 2) / 4) + 1;
                const tiles = [0, 1, 2, 3].flatMap((copy) =>
                    Array.from(
                        { length: width * depth },
                        (_, index) =>
                            [
                                1 + copy * stride + (index % width),
                                1 + Math.floor(index / width),
                            ] as const,
                    ),
                );
                const inShape = new Set(tiles.map((tile) => tile.join()));
                // The open sides, toward +x, -x, +z and -z, of each tile that
                // draws the edge pick: every tile not joined all round.
                const openSides = new Map(
                    tiles.flatMap(([tileX, tileZ]) => {
                        const joined = (stepX: number, stepZ: number) =>
                            inShape.has(`${tileX + stepX},${tileZ + stepZ}`);
                        const joinedAllRound = [-1, 0, 1].every((stepX) =>
                            [-1, 0, 1].every((stepZ) => joined(stepX, stepZ)),
                        );
                        return joinedAllRound
                            ? []
                            : [
                                  [
                                      `${tileX},${tileZ}`,
                                      [
                                          !joined(1, 0),
                                          !joined(-1, 0),
                                          !joined(0, 1),
                                          !joined(0, -1),
                                      ],
                                  ] as const,
                              ];
                    }),
                );
                const columns = (4 * stride + 2) * size;
                const rows = (depth + 2) * size;
                const shares = keptCoverShares((detail) =>
                    measureZoneCover(
                        measureVisibleCover(
                            layGroundTiles(name, model, detail, tiles),
                            columns,
                            rows,
                        ),
                        columns,
                        (x, z) => {
                            const tileX = Math.round(x);
                            const tileZ = Math.round(z);
                            const open = openSides.get(`${tileX},${tileZ}`);
                            if (!open) {
                                return undefined;
                            }
                            const across = x - tileX;
                            const along = z - tileZ;
                            if (
                                [
                                    0.5 - across,
                                    0.5 + across,
                                    0.5 - along,
                                    0.5 + along,
                                ].some(
                                    (fromSide, side) =>
                                        open[side] && fromSide < 0.25,
                                )
                            ) {
                                // The ragged edge has a test of its own.
                                return undefined;
                            }
                            const fromMiddle = Math.max(
                                Math.abs(across),
                                Math.abs(along),
                            );
                            if (
                                Math.min(Math.abs(across), Math.abs(along)) >=
                                0.3
                            ) {
                                return 'corners';
                            }
                            if (fromMiddle < 0.4) {
                                return `band ${Math.floor(fromMiddle * 10)}`;
                            }
                            return Math.abs(across) > Math.abs(along)
                                ? 'seam with the next tile along x'
                                : 'seam with the next tile along z';
                        },
                    ),
                );
                // Each band from a tile's middle out to the seams, the
                // seams each way and the corners where tiles meet keep at
                // least 80% of their cover, as a bed's middle does.
                for (const { kept, zone } of shares) {
                    assert.ok(
                        kept >= 0.8,
                        `${name}, ${shape}, ${zone}: the low tier keeps ${kept.toFixed(3)} of the cover`,
                    );
                }
            }
        }
    });

    it('keep the cover round each corner where four tiles meet on the low tier', async () => {
        const size = coverCellsPerTile;
        // Neighbouring tiles turn their pieces, so three of the four tiles
        // round such a corner show one corner of their layout there, and the
        // fourth the opposite one. A corner of the layout that one pick
        // leaves bare leaves a bare spot round every corner of that turn: in
        // the middle of a bed of two by two, at every other joint along a
        // strip, and in diagonal lanes across a large bed. The seam and bed
        // tests above count each corner within the bands round a tile's
        // middle, where the rest of the tile hides it.
        const shapes = {
            'bed of 2 by 2': [2, 2],
            'bed of 3 by 3': [3, 3],
            'bed of 5 by 5': [5, 5],
            'bed of 8 by 8': [8, 8],
            'strip along x': [6, 2],
            'strip along z': [2, 6],
        } satisfies Record<string, [number, number]>;
        for (const name of mulchBlockNames) {
            const model = await loadModelGeometry(name);
            for (const [shape, [width, depth]] of Object.entries(shapes)) {
                // Laid four times, each starting on a different turn.
                const stride = 4 * Math.ceil((width + 2) / 4) + 1;
                const tiles = [0, 1, 2, 3].flatMap((copy) =>
                    Array.from(
                        { length: width * depth },
                        (_, index) =>
                            [
                                1 + copy * stride + (index % width),
                                1 + Math.floor(index / width),
                            ] as const,
                    ),
                );
                const inShape = new Set(tiles.map((tile) => tile.join()));
                const columns = (4 * stride + 2) * size;
                const rows = (depth + 2) * size;
                const shares = keptCoverShares((detail) =>
                    measureZoneCover(
                        measureVisibleCover(
                            layGroundTiles(name, model, detail, tiles),
                            columns,
                            rows,
                        ),
                        columns,
                        (x, z) => {
                            // The corner of the tiles nearest the point.
                            const cornerX = Math.floor(x) + 0.5;
                            const cornerZ = Math.floor(z) + 0.5;
                            const fourTiles = [-0.5, 0.5].every((stepX) =>
                                [-0.5, 0.5].every((stepZ) =>
                                    inShape.has(
                                        `${cornerX + stepX},${cornerZ + stepZ}`,
                                    ),
                                ),
                            );
                            const fromCorner = Math.max(
                                Math.abs(x - cornerX),
                                Math.abs(z - cornerZ),
                            );
                            if (!fourTiles || fromCorner >= 0.35) {
                                return undefined;
                            }
                            return `corner at ${cornerX}, ${cornerZ}, ${fromCorner < 0.2 ? 'where the tiles meet' : 'round it'}`;
                        },
                    ),
                );
                // Round every such corner, the low tier keeps at least 80%
                // of the cover, as the rest of a bed does.
                for (const { kept, zone } of shares) {
                    assert.ok(
                        kept >= 0.8,
                        `${name}, ${shape}, ${zone}: the low tier keeps ${kept.toFixed(3)} of the cover`,
                    );
                }
            }
        }
    });

    it("keep most of a tile's cover on the low tier, however it is joined", async () => {
        const size = coverCellsPerTile;
        for (const name of mulchBlockNames) {
            const model = await loadModelGeometry(name);
            const cover = (mask: number, detail: MulchPieceDetail) =>
                measureVisibleCover(
                    [
                        {
                            depth: 1,
                            geometry: createMulchBlockPatchGeometry({
                                blockName: name,
                                detail,
                                mask,
                                model,
                            }),
                            turns: 0,
                            width: 1,
                            x: 0.5,
                            z: 0.5,
                        },
                    ],
                    size,
                    size,
                ).reduce((total, cell) => total + cell, 0);
            for (const mask of mulchPatchConnectionMasks) {
                const kept = cover(mask, 'reduced') / cover(mask, 'full');
                assert.ok(
                    kept >= 0.8,
                    `${name}, mask ${mask}: the low tier keeps ${kept.toFixed(3)} of the cover`,
                );
            }
        }
    });
});
