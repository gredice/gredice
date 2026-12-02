import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { type BufferGeometry, Color, Mesh } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
    createMulchBlockPatchGeometry,
    createMulchPatchGeometry,
    fullMulchPatchConnectionMask,
    getMulchPatchConnectionMask,
    getMulchPatchConnectionsFromMask,
    isolatedMulchPatchConnectionMask,
    type MulchBlockName,
    type MulchPieceDetail,
    mulchBedColors,
    mulchBlockNames,
    mulchPatchConnectionMasks,
    readMulchPieces,
    readReducedMulchPieces,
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
 * Triangles one tile may draw: its pieces and the bed. Mulch covers whole
 * areas, so a tile stays under the stone walkway (396) and the gravel block
 * (492) beside it.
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
 * and the most triangles over the four sides it can face. `low` is the
 * reduced detail of the low tier; medium and high draw `full`.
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

    return {
        ground,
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
                threeSides: [322, 331],
                allSides: [356, 356],
            },
            raisedBed: { wholeBed: 710, fieldAlone: 94, fieldAmongMulch: 92 },
        },
        reduced: {
            ground: {
                alone: [196, 196],
                oneSide: [173, 191],
                twoSidesInLine: [159, 168],
                twoSidesAtCorner: [174, 192],
                threeSides: [175, 193],
                allSides: [209, 209],
            },
            raisedBed: { wholeBed: 416, fieldAlone: 94, fieldAmongMulch: 92 },
        },
    },
    MulchHey: {
        full: {
            ground: {
                alone: [232, 232],
                oneSide: [232, 264],
                twoSidesInLine: [234, 272],
                twoSidesAtCorner: [265, 291],
                threeSides: [290, 322],
                allSides: [362, 362],
            },
            raisedBed: { wholeBed: 722, fieldAlone: 86, fieldAmongMulch: 78 },
        },
        reduced: {
            ground: {
                alone: [144, 144],
                oneSide: [130, 144],
                twoSidesInLine: [116, 130],
                twoSidesAtCorner: [137, 151],
                threeSides: [146, 160],
                allSides: [182, 182],
            },
            raisedBed: { wholeBed: 362, fieldAlone: 86, fieldAmongMulch: 78 },
        },
    },
    MulchWood: {
        full: {
            ground: {
                alone: [246, 246],
                oneSide: [262, 278],
                twoSidesInLine: [294, 294],
                twoSidesAtCorner: [293, 309],
                threeSides: [340, 340],
                allSides: [386, 386],
            },
            raisedBed: { wholeBed: 770, fieldAlone: 134, fieldAmongMulch: 66 },
        },
        reduced: {
            ground: {
                alone: [150, 150],
                oneSide: [134, 182],
                twoSidesInLine: [134, 182],
                twoSidesAtCorner: [149, 181],
                threeSides: [164, 196],
                allSides: [194, 194],
            },
            raisedBed: { wholeBed: 386, fieldAlone: 134, fieldAmongMulch: 66 },
        },
    },
} satisfies Record<
    MulchBlockName,
    Record<MulchPieceDetail, ReturnType<typeof measureMulchTriangles>>
>;

/**
 * SHA-256 of every full-detail patch, built before the low tier existed:
 * each ground mask, each mask as a raised-bed field, and a whole bed.
 */
const fullDetailDigests = {
    MulchCoconut:
        'd0968edb324c4c2f5937d0d876c89c1236ad81b798216f26a74f5bcf9d7b2700',
    MulchHey:
        '25a6419cb4de8a0ec5eee43a00ad0d8365f0b21183f3eb86ec7c9ddc4a608ecb',
    MulchWood:
        '142af70bd27a6519b57d7e042d6b26d3366a61beaf8c05f321a76be03079475c',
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

/**
 * The share of a patch, seen from above, that its pieces cover. The patch
 * is stretched to `width` by `depth`, as its instance draws it.
 */
function pieceCover(geometry: BufferGeometry, width: number, depth: number) {
    const size = 128;
    const position = geometry.getAttribute('position');
    const index = geometry.getIndex();
    assert.ok(index);
    const covered = new Uint8Array(size * size);
    for (let offset = 0; offset < index.count; offset += 3) {
        const corners = [0, 1, 2].map((corner) => index.getX(offset + corner));
        // Bed triangles lie at or under the bed top; pieces rise above it.
        if (!corners.some((vertex) => position.getY(vertex) > 0.0275)) {
            continue;
        }

        const [a, b, c] = corners.map((vertex) => [
            position.getX(vertex) * width,
            position.getZ(vertex) * depth,
        ]);
        if (!a || !b || !c) continue;
        const [ax = 0, az = 0] = a;
        const [bx = 0, bz = 0] = b;
        const [cx = 0, cz = 0] = c;
        const area = (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
        if (Math.abs(area) < 1e-12) continue;
        const side = (
            x: number,
            z: number,
            x0: number,
            z0: number,
            x1: number,
            z1: number,
        ) =>
            ((x1 - x0) * (z - z0) - (z1 - z0) * (x - x0)) * Math.sign(area) >=
            0;
        for (let cellX = 0; cellX < size; cellX += 1) {
            const x = ((cellX + 0.5) / size - 0.5) * width;
            for (let cellZ = 0; cellZ < size; cellZ += 1) {
                const z = ((cellZ + 0.5) / size - 0.5) * depth;
                if (
                    side(x, z, ax, az, bx, bz) &&
                    side(x, z, bx, bz, cx, cz) &&
                    side(x, z, cx, cz, ax, az)
                ) {
                    covered[cellX * size + cellZ] = 1;
                }
            }
        }
    }

    return covered.reduce((total, cell) => total + cell, 0) / covered.length;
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
            add({
                mask: fullMulchPatchConnectionMask,
                ...resolveRaisedBedMulchPieceOptions({
                    mask: fullMulchPatchConnectionMask,
                    scale: [1.78, 1, 0.78],
                }),
            });
            // Every ground and raised-bed patch, measured on the code before
            // the low tier's pieces were added (#5926).
            assert.equal(hash.digest('hex'), fullDetailDigests[name], name);
        }
    });

    it('keep most of the cover on the low tier', async () => {
        const wholeBedScale = [1.78, 0.78] as const;
        for (const name of mulchBlockNames) {
            const model = await loadModelGeometry(name);
            for (const [patch, options, [width, depth]] of [
                ['ground tile in a bed', {}, [1, 1]],
                [
                    'whole raised bed',
                    resolveRaisedBedMulchPieceOptions({
                        mask: fullMulchPatchConnectionMask,
                        scale: [wholeBedScale[0], 1, wholeBedScale[1]],
                    }),
                    wholeBedScale,
                ],
            ] as const) {
                const cover = (detail: MulchPieceDetail) => {
                    const geometry = createMulchBlockPatchGeometry({
                        blockName: name,
                        detail,
                        mask: fullMulchPatchConnectionMask,
                        model,
                        ...options,
                    });
                    const share = pieceCover(geometry, width, depth);
                    geometry.dispose();
                    return share;
                };
                const full = cover('full');
                const reduced = cover('reduced');
                assert.ok(
                    reduced >= full * 0.8,
                    `${name}, ${patch}: the low tier covers ${reduced.toFixed(3)} of the bed, against ${full.toFixed(3)}`,
                );
            }
        }
    });

    it('keep the low tier pieces as the model has them, only fewer and wider', async () => {
        for (const name of mulchBlockNames) {
            const model = await loadModelGeometry(name);
            const pieces = readMulchPieces(model);
            const reduced = readReducedMulchPieces(name, model);
            assert.equal(readReducedMulchPieces(name, model), reduced);
            assert.ok(reduced.length < pieces.length, name);

            let from = 0;
            for (const piece of reduced) {
                // Kept pieces come in the model's order, with their shape,
                // colours and heights: props still stand on mulch.
                const heights = (positions: readonly number[]) =>
                    positions.filter((_, offset) => offset % 3 === 1).join();
                const sourceIndex = pieces.findIndex(
                    (source, index) =>
                        index >= from &&
                        source.indices.join() === piece.indices.join() &&
                        source.colors.join() === piece.colors.join() &&
                        heights(source.positions) === heights(piece.positions),
                );
                const source = pieces[sourceIndex];
                assert.ok(
                    source,
                    `${name}: a reduced piece is not in the model`,
                );
                from = sourceIndex + 1;
                const reach = (positions: readonly number[]) =>
                    Math.max(
                        ...positions.filter((_, offset) => offset % 3 !== 1),
                        ...positions
                            .filter((_, offset) => offset % 3 !== 1)
                            .map((value) => -value),
                    );
                // A piece of the core still fits on a tile alone, and a seam
                // piece over the edge of a joined one.
                assert.ok(
                    reach(piece.positions) <=
                        (reach(source.positions) <= 0.45 + 0.0001
                            ? 0.45
                            : 0.535) +
                            0.000_01,
                    `${name}: a reduced piece reaches ${reach(piece.positions)}`,
                );
                assert.ok(
                    reach(piece.positions) >=
                        reach(source.positions) - 0.000_01,
                );
            }
        }
    });
});
