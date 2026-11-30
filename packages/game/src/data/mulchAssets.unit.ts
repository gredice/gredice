import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { type BufferGeometry, Color, Mesh } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
    createMulchPatchGeometry,
    fullMulchPatchConnectionMask,
    getMulchPatchConnectionsFromMask,
    isolatedMulchPatchConnectionMask,
    type MulchBlockName,
    mulchBedColors,
    mulchBlockNames,
    readMulchPieces,
} from '../entities/raisedBed/mulchPatchGeometry';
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

function footprint(geometry: BufferGeometry) {
    geometry.computeBoundingBox();
    const box = geometry.boundingBox;
    assert.ok(box);

    return box;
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
});
