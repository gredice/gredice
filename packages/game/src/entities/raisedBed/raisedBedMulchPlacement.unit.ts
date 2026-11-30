import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { type BufferGeometry, Mesh, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { getRaisedBedFootprintSegments } from '../../utils/raisedBedBlocks';
import {
    createMulchBlockPatchGeometry,
    fullMulchPatchConnectionMask,
    isolatedMulchPatchConnectionMask,
    type MulchBlockName,
    type MulchPatchTarget,
    mulchBlockNames,
    mulchPatchTopY,
    resolveMulchPatchConnectionMask,
} from './mulchPatchGeometry';
import {
    getFieldMulchPatch,
    getRaisedBedInnerFrame,
    getRaisedBedSoilBounds,
    getWholeBedMulchPatch,
    type RaisedBedMulchPatchPlacement,
    type RaisedBedSoilBounds,
    raisedBedFrameInset,
    turnRaisedBedSoilBounds,
} from './raisedBedMulchPlacement';
import { resolveRaisedBedMulchPieceOptions } from './raisedBedMulchRenderGroups';

function readModel(name: string) {
    return readFileSync(
        fileURLToPath(
            new URL(
                `../../../../../apps/garden/public/assets/models/${name}.glb`,
                import.meta.url,
            ),
        ),
    );
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
}

function isBufferGeometry(value: unknown): value is BufferGeometry {
    return isRecord(value) && value.isBufferGeometry === true;
}

/**
 * Positions of one material of one node of a model, read straight from the
 * file: the raised bed carries textures, which the loader cannot decode
 * outside a browser.
 */
function readNodePositions(model: Buffer, nodeName: string, material: string) {
    const jsonLength = model.readUInt32LE(12);
    const document: unknown = JSON.parse(
        model.subarray(20, 20 + jsonLength).toString('utf8'),
    );
    const binary = model.subarray(20 + jsonLength + 8);
    assert.ok(isRecord(document));
    const { accessors, bufferViews, materials, meshes, nodes } = document;
    assert.ok(Array.isArray(accessors) && Array.isArray(bufferViews));
    assert.ok(Array.isArray(materials) && Array.isArray(meshes));
    assert.ok(Array.isArray(nodes));

    const node: unknown = nodes.find(
        (entry) => isRecord(entry) && entry.name === nodeName,
    );
    assert.ok(isRecord(node) && typeof node.mesh === 'number', nodeName);
    const mesh: unknown = meshes[node.mesh];
    assert.ok(isRecord(mesh) && Array.isArray(mesh.primitives));
    const primitive: unknown = mesh.primitives.find((entry) => {
        if (!isRecord(entry) || typeof entry.material !== 'number') {
            return false;
        }
        const candidate: unknown = materials[entry.material];
        return isRecord(candidate) && candidate.name === material;
    });
    assert.ok(isRecord(primitive) && isRecord(primitive.attributes), material);
    const accessorIndex = primitive.attributes.POSITION;
    assert.ok(typeof accessorIndex === 'number');
    const accessor: unknown = accessors[accessorIndex];
    assert.ok(isRecord(accessor) && typeof accessor.bufferView === 'number');
    assert.equal(accessor.componentType, 5126);
    assert.equal(accessor.type, 'VEC3');
    const view: unknown = bufferViews[accessor.bufferView];
    assert.ok(isRecord(view));
    const offset =
        (typeof view.byteOffset === 'number' ? view.byteOffset : 0) +
        (typeof accessor.byteOffset === 'number' ? accessor.byteOffset : 0);
    const stride = typeof view.byteStride === 'number' ? view.byteStride : 12;
    const count = typeof accessor.count === 'number' ? accessor.count : 0;

    return Array.from({ length: count }, (_, index) => {
        const at = offset + index * stride;
        return [
            binary.readFloatLE(at),
            binary.readFloatLE(at + 4),
            binary.readFloatLE(at + 8),
        ] as const;
    });
}

function boundsOf(points: readonly (readonly [number, number, number])[]) {
    return {
        maxX: Math.max(...points.map(([x]) => x)),
        maxY: Math.max(...points.map(([, y]) => y)),
        maxZ: Math.max(...points.map(([, , z]) => z)),
        minX: Math.min(...points.map(([x]) => x)),
        minZ: Math.min(...points.map(([, , z]) => z)),
    };
}

function rounded(bounds: RaisedBedSoilBounds) {
    return {
        maxX: Number(bounds.maxX.toFixed(4)),
        maxZ: Number(bounds.maxZ.toFixed(4)),
        minX: Number(bounds.minX.toFixed(4)),
        minZ: Number(bounds.minZ.toFixed(4)),
    };
}

/** One block of the raised bed, as `RaisedBed.tsx` draws its two ends. */
const raisedBedBlock = 'Raised Bed U';
const raisedBedModel = readModel('RaisedBed');
const blockSoilPoints = readNodePositions(
    raisedBedModel,
    raisedBedBlock,
    'Material.Dirt',
);
const blockSoil = boundsOf(blockSoilPoints);

const blockPlanks = readNodePositions(
    raisedBedModel,
    raisedBedBlock,
    'Material.Planks',
);
/**
 * The opening between the inner faces of one block's frame, measured on the
 * planks at the height of the mulch pieces, which are up to 0.06 tall; above
 * that the planks round over toward the bed. The block is closed at -x and
 * at both sides, and open at +x toward the other block. Each wall is
 * measured between the corner posts, which stand further in.
 */
const blockOpening = (() => {
    const betweenPosts = 0.33;
    const atMulch = blockPlanks.filter(
        ([, y]) => y > blockSoil.maxY + 0.001 && y <= blockSoil.maxY + 0.06,
    );

    return {
        maxX: blockSoil.maxX,
        maxZ: Math.min(
            ...atMulch
                .filter(([x, , z]) => z > 0 && x > -betweenPosts)
                .map(([, , z]) => z),
        ),
        minX: Math.max(
            ...atMulch
                .filter(([x, , z]) => x < 0 && Math.abs(z) < betweenPosts)
                .map(([x]) => x),
        ),
        minZ: Math.max(
            ...atMulch
                .filter(([x, , z]) => z < 0 && x > -betweenPosts)
                .map(([, , z]) => z),
        ),
    };
})();

/** Bounds of a block's rectangle as `RaisedBed.tsx` draws the block. */
function drawnBounds(
    bounds: RaisedBedSoilBounds,
    turns: number,
    origin: readonly [number, number, number] = [0, 0, 0],
) {
    return boundsOf(
        [
            [bounds.minX, bounds.minZ],
            [bounds.minX, bounds.maxZ],
            [bounds.maxX, bounds.minZ],
            [bounds.maxX, bounds.maxZ],
        ].map(([x = 0, z = 0]) => {
            const corner = new Vector3(x, 0, z).applyAxisAngle(
                new Vector3(0, 1, 0),
                (turns * Math.PI) / 2,
            );
            return [origin[0] + corner.x, 0, origin[2] + corner.z] as const;
        }),
    );
}

/** The bed's inner frame, from the planks of its blocks as they are drawn. */
function measuredFrame(
    segments: readonly {
        origin: readonly [number, number, number];
        rotationQuarterTurns: number;
    }[],
) {
    const openings = segments.map(({ origin, rotationQuarterTurns }) =>
        drawnBounds(blockOpening, rotationQuarterTurns, origin),
    );

    return {
        maxX: Math.max(...openings.map((opening) => opening.maxX)),
        maxZ: Math.max(...openings.map((opening) => opening.maxZ)),
        minX: Math.min(...openings.map((opening) => opening.minX)),
        minZ: Math.min(...openings.map((opening) => opening.minZ)),
    };
}

test('raised-bed soil bounds turn as the bed is drawn', () => {
    const bounds = { maxX: 0.5, maxZ: 0.39, minX: -0.39, minZ: -0.2 };
    for (const turns of [0, 1, 2, 3, 5, -1]) {
        assert.deepEqual(
            rounded(turnRaisedBedSoilBounds(bounds, turns)),
            rounded(drawnBounds(bounds, turns)),
            `${turns} turns`,
        );
    }
});

test('a bed lying along z keeps its soil between its end walls', () => {
    // Each block's soil is open toward the other block. Turned the wrong
    // way round, the soil of a bed along z came out 0.11 longer at each
    // end, as far as the outer face of the end walls.
    const alongZ = getRaisedBedSoilBounds(
        blockSoil,
        getRaisedBedFootprintSegments(0).map((segment) => ({
            origin: [segment.offset.x, 0, segment.offset.z] as const,
            rotationQuarterTurns: segment.shapeRotation,
        })),
    );
    const alongX = getRaisedBedSoilBounds(
        blockSoil,
        getRaisedBedFootprintSegments(1).map((segment) => ({
            origin: [segment.offset.x, 0, segment.offset.z] as const,
            rotationQuarterTurns: segment.shapeRotation,
        })),
    );

    assert.deepEqual(rounded(alongZ), {
        maxX: 0.39,
        maxZ: 1.34,
        minX: -0.39,
        minZ: -0.34,
    });
    assert.deepEqual(rounded(alongX), {
        maxX: 1.34,
        maxZ: 0.39,
        minX: -0.34,
        minZ: -0.39,
    });
});

test("the frame's inner faces stand the frame inset inside the soil's edge", () => {
    assert.deepEqual(rounded(blockSoil), {
        maxX: 0.5,
        maxZ: 0.39,
        minX: -0.39,
        minZ: -0.39,
    });
    assert.deepEqual(rounded(blockOpening), {
        maxX: 0.5,
        maxZ: Number((0.39 - raisedBedFrameInset).toFixed(4)),
        minX: Number((-0.39 + raisedBedFrameInset).toFixed(4)),
        minZ: Number((-0.39 + raisedBedFrameInset).toFixed(4)),
    });
    // The frame stands above the pieces, so a piece inside its faces is
    // inside the frame.
    assert.ok(
        Math.max(...blockPlanks.map(([, y]) => y)) > blockSoil.maxY + 0.06,
    );
});

async function loadMulchModel(name: MulchBlockName) {
    const gltf = await new GLTFLoader().parseAsync(
        Uint8Array.from(readModel(name)).buffer,
        '',
    );
    const [model] = gltf.scene.children;
    assert.ok(model instanceof Mesh, name);
    const geometry: unknown = model.geometry;
    assert.ok(isBufferGeometry(geometry), name);

    return geometry;
}

/**
 * World bounds of the pieces of a patch: every vertex above the flat bed,
 * placed as the instance places it. `undefined` when the patch has none.
 */
function getPieceBounds(
    geometry: BufferGeometry,
    { position, scale }: RaisedBedMulchPatchPlacement,
) {
    const local = geometry.getAttribute('position');
    const points: (readonly [number, number, number])[] = [];
    for (let index = 0; index < local.count; index += 1) {
        if (local.getY(index) > mulchPatchTopY + 0.0001) {
            points.push([
                position[0] + local.getX(index) * scale[0],
                local.getY(index),
                position[2] + local.getZ(index) * scale[2],
            ]);
        }
    }

    return points.length > 0 ? boundsOf(points) : undefined;
}

function assertInsideFrame(
    pieces: RaisedBedSoilBounds,
    frame: RaisedBedSoilBounds,
    message: string,
) {
    const tolerance = 1e-6;
    assert.ok(
        pieces.minX >= frame.minX - tolerance &&
            pieces.maxX <= frame.maxX + tolerance &&
            pieces.minZ >= frame.minZ - tolerance &&
            pieces.maxZ <= frame.maxZ + tolerance,
        `${message}: pieces ${JSON.stringify(rounded(pieces))} leave the frame ${JSON.stringify(rounded(frame))}`,
    );
}

test('mulch pieces in a raised bed stay inside its frame', async () => {
    const surfaceY = 0.25;
    for (const name of mulchBlockNames) {
        const model = await loadMulchModel(name);

        // Every way the bed can be turned. A bed along z has its fields laid
        // out 'horizontal', a bed along x 'vertical'.
        for (const bedRotation of [0, 1, 2, 3]) {
            const orientation =
                bedRotation % 2 === 1 ? 'vertical' : 'horizontal';
            const segments = getRaisedBedFootprintSegments(bedRotation).map(
                (segment) => ({
                    ...segment,
                    origin: [
                        3 + segment.offset.x,
                        1,
                        -2 + segment.offset.z,
                    ] as const,
                    rotationQuarterTurns: segment.shapeRotation,
                }),
            );
            // The frame as the planks stand, not as the placement code
            // takes it to be; the two have to agree.
            const frame = measuredFrame(segments);
            const where = `${name}, bed turned ${bedRotation}`;
            assert.deepEqual(
                rounded(
                    getRaisedBedInnerFrame(
                        getRaisedBedSoilBounds(blockSoil, segments),
                    ),
                ),
                rounded(frame),
                where,
            );

            // The whole bed, with its pieces turned every way.
            const wholeBed = getWholeBedMulchPatch(
                getRaisedBedSoilBounds(blockSoil, segments),
                surfaceY,
            );
            for (const pieceTurns of [0, 1, 2, 3]) {
                const geometry = createMulchBlockPatchGeometry({
                    blockName: name,
                    mask: fullMulchPatchConnectionMask,
                    model,
                    ...resolveRaisedBedMulchPieceOptions({
                        mask: fullMulchPatchConnectionMask,
                        scale: wholeBed.scale,
                    }),
                    pieceTurns,
                });
                const pieces = getPieceBounds(geometry, wholeBed);
                assert.ok(pieces, `${where}: whole bed has no pieces`);
                assertInsideFrame(pieces, frame, `${where}, whole bed`);
                // The pieces reach close to all four walls: the bed is
                // covered, not just its middle.
                assert.ok(
                    pieces.minX - frame.minX < 0.05 &&
                        frame.maxX - pieces.maxX < 0.05 &&
                        pieces.minZ - frame.minZ < 0.05 &&
                        frame.maxZ - pieces.maxZ < 0.05,
                    `${where}: whole bed is not covered up to its frame`,
                );
                geometry.dispose();
            }

            // Every field: alone, and with every other field mulched too.
            const fields = Array.from({ length: 18 }, (_, positionIndex) => {
                const segment = segments.find(
                    ({ blockOffset }) =>
                        positionIndex >= blockOffset &&
                        positionIndex < blockOffset + 9,
                );
                assert.ok(segment);

                return getFieldMulchPatch({
                    blockIndex: segment.blockIndex,
                    localPositionIndex: positionIndex - segment.blockOffset,
                    orientation,
                    origin: segment.origin,
                    y: surfaceY,
                });
            });
            const targets: MulchPatchTarget[] = fields.map((field) => ({
                position: field.position,
                size: [field.scale[0], field.scale[2]],
            }));
            for (const [positionIndex, field] of fields.entries()) {
                const target = targets[positionIndex];
                assert.ok(target);
                for (const mask of [
                    isolatedMulchPatchConnectionMask,
                    resolveMulchPatchConnectionMask(target, targets),
                ]) {
                    const options = resolveRaisedBedMulchPieceOptions({
                        mask,
                        scale: field.scale,
                    });
                    for (const pieceTurns of [0, 1, 2, 3]) {
                        const geometry = createMulchBlockPatchGeometry({
                            blockName: name,
                            mask,
                            model,
                            ...options,
                            pieceTurns,
                        });
                        const pieces = getPieceBounds(geometry, field);
                        assert.ok(
                            pieces,
                            `${where}: field ${positionIndex} has no pieces`,
                        );
                        assertInsideFrame(
                            pieces,
                            frame,
                            `${where}, field ${positionIndex}, mask ${mask}, pieces turned ${pieceTurns}`,
                        );
                        geometry.dispose();
                    }
                }
            }
        }
    }
});
