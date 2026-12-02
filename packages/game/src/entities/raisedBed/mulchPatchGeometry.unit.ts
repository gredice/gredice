import assert from 'node:assert/strict';
import test from 'node:test';
import { BufferGeometry, Color, Float32BufferAttribute } from 'three';
import {
    createMulchPatchGeometry,
    fullMulchPatchConnectionMask,
    getMulchPatchConnectionMask,
    getMulchPatchConnectionsFromMask,
    getMulchPatchPieceTurns,
    getReducedMulchPieceSet,
    growMulchPiece,
    isolatedMulchPatchConnectionMask,
    layMulchPatchPieces,
    type MulchPiece,
    mulchPatchConnectionMasks,
    readMulchPieces,
    resolveMulchPatchConnectionMask,
    resolveMulchPieceDetail,
    turnMulchPatchConnectionMask,
} from './mulchPatchGeometry';
import {
    getReducedMulchPieceGrowth,
    selectReducedMulchPieces,
} from './reducedMulchPieceSelection';

const topY = 0.026;

function rounded(value: number) {
    return Number(value.toFixed(6));
}

function getBounds(geometry: BufferGeometry) {
    geometry.computeBoundingBox();
    const box = geometry.boundingBox;
    assert.ok(box);

    return {
        maxX: rounded(box.max.x),
        maxY: rounded(box.max.y),
        maxZ: rounded(box.max.z),
        minX: rounded(box.min.x),
        minY: rounded(box.min.y),
        minZ: rounded(box.min.z),
    };
}

function hasBottomEdgeAtX(geometry: BufferGeometry, x: number) {
    const position = geometry.getAttribute('position');

    for (let index = 0; index < position.count; index += 3) {
        const triangle = [index, index + 1, index + 2];

        for (const firstIndex of triangle) {
            for (const secondIndex of triangle) {
                if (firstIndex >= secondIndex) {
                    continue;
                }

                if (
                    rounded(position.getX(firstIndex)) === rounded(x) &&
                    rounded(position.getX(secondIndex)) === rounded(x) &&
                    rounded(position.getY(firstIndex)) === 0 &&
                    rounded(position.getY(secondIndex)) === 0
                ) {
                    return true;
                }
            }
        }
    }

    return false;
}

function hasBottomEdgeAtZ(geometry: BufferGeometry, z: number) {
    const position = geometry.getAttribute('position');

    for (let index = 0; index < position.count; index += 3) {
        const triangle = [index, index + 1, index + 2];

        for (const firstIndex of triangle) {
            for (const secondIndex of triangle) {
                if (firstIndex >= secondIndex) {
                    continue;
                }

                if (
                    rounded(position.getZ(firstIndex)) === rounded(z) &&
                    rounded(position.getZ(secondIndex)) === rounded(z) &&
                    rounded(position.getY(firstIndex)) === 0 &&
                    rounded(position.getY(secondIndex)) === 0
                ) {
                    return true;
                }
            }
        }
    }

    return false;
}

function hasTopPoint(geometry: BufferGeometry, x: number, z: number) {
    const position = geometry.getAttribute('position');

    for (let index = 0; index < position.count; index += 1) {
        if (
            rounded(position.getX(index)) === rounded(x) &&
            rounded(position.getY(index)) === topY &&
            rounded(position.getZ(index)) === rounded(z)
        ) {
            return true;
        }
    }

    return false;
}

function hasTopEdgeShadeAtX(
    geometry: BufferGeometry,
    x: number,
    edgeShade: number,
) {
    const position = geometry.getAttribute('position');
    const mulchEdge = geometry.getAttribute('mulchEdge');

    for (let index = 0; index < position.count; index += 3) {
        const triangle = [index, index + 1, index + 2];

        for (const firstIndex of triangle) {
            for (const secondIndex of triangle) {
                if (firstIndex >= secondIndex) {
                    continue;
                }

                if (
                    rounded(position.getX(firstIndex)) === rounded(x) &&
                    rounded(position.getX(secondIndex)) === rounded(x) &&
                    rounded(position.getY(firstIndex)) === topY &&
                    rounded(position.getY(secondIndex)) === topY &&
                    rounded(mulchEdge.getX(firstIndex)) === edgeShade &&
                    rounded(mulchEdge.getX(secondIndex)) === edgeShade
                ) {
                    return true;
                }
            }
        }
    }

    return false;
}

function getMulchEdgeRange(geometry: BufferGeometry) {
    const position = geometry.getAttribute('position');
    const mulchEdge = geometry.getAttribute('mulchEdge');
    assert.equal(mulchEdge.count, position.count);

    const values = Array.from({ length: mulchEdge.count }, (_, index) =>
        rounded(mulchEdge.getX(index)),
    );

    return {
        max: Math.max(...values),
        min: Math.min(...values),
    };
}

function getFirstVec4Attribute(geometry: BufferGeometry, name: string) {
    const attribute = geometry.getAttribute(name);
    assert.ok(attribute);

    return [
        rounded(attribute.getX(0)),
        rounded(attribute.getY(0)),
        rounded(attribute.getZ(0)),
        rounded(attribute.getW(0)),
    ];
}

function hasRoundedOuterCornerPoint(geometry: BufferGeometry) {
    const position = geometry.getAttribute('position');

    for (let index = 0; index < position.count; index += 1) {
        const x = rounded(position.getX(index));
        const y = rounded(position.getY(index));
        const z = rounded(position.getZ(index));

        if (y === topY && x > 0.32 && x < 0.38 && z > 0.32 && z < 0.38) {
            return true;
        }
    }

    return false;
}

function hasRoundedInnerCornerCutoutPoint(geometry: BufferGeometry) {
    const position = geometry.getAttribute('position');

    for (let index = 0; index < position.count; index += 1) {
        const x = rounded(position.getX(index));
        const y = rounded(position.getY(index));
        const z = rounded(position.getZ(index));

        if (y === topY && x > 0.4 && x < 0.44 && z < -0.41 && z > -0.45) {
            return true;
        }
    }

    return false;
}

test('mulch patch target resolver connects neighbors on the same height only', () => {
    const target = {
        position: [0, 1, 0],
        size: [1, 1],
    } satisfies {
        position: readonly [number, number, number];
        size: readonly [number, number];
    };
    const sameHeightNorth = {
        position: [1, 1, 0],
        size: [1, 1],
    } satisfies typeof target;
    const sameHeightEast = {
        position: [0, 1, -1],
        size: [1, 1],
    } satisfies typeof target;
    const differentHeightSouth = {
        position: [-1, 1.25, 0],
        size: [1, 1],
    } satisfies typeof target;
    const sameHeightNorthEast = {
        position: [1, 1, -1],
        size: [1, 1],
    } satisfies typeof target;

    assert.equal(
        resolveMulchPatchConnectionMask(target, [
            target,
            sameHeightNorth,
            sameHeightEast,
            differentHeightSouth,
            sameHeightNorthEast,
        ]),
        getMulchPatchConnectionMask({
            e: true,
            n: true,
            ne: true,
            s: false,
            w: false,
        }),
    );
});

test('isolated mulch patch keeps an inset rounded footprint', () => {
    const geometry = createMulchPatchGeometry({
        connections: getMulchPatchConnectionsFromMask(
            isolatedMulchPatchConnectionMask,
        ),
    });

    assert.deepEqual(getBounds(geometry), {
        maxX: 0.39,
        maxY: 0.026,
        maxZ: 0.39,
        minX: -0.39,
        minY: 0,
        minZ: -0.39,
    });
    assert.equal(hasRoundedOuterCornerPoint(geometry), true);
    assert.deepEqual(getMulchEdgeRange(geometry), { max: 1, min: 0 });

    geometry.dispose();
});

test('connected mulch patch reaches neighbor edges without internal walls', () => {
    const northConnected = createMulchPatchGeometry({
        connections: getMulchPatchConnectionsFromMask(
            getMulchPatchConnectionMask({
                e: false,
                n: true,
                s: false,
                w: false,
            }),
        ),
    });

    assert.deepEqual(getBounds(northConnected), {
        maxX: 0.5,
        maxY: 0.026,
        maxZ: 0.39,
        minX: -0.39,
        minY: 0,
        minZ: -0.39,
    });
    assert.equal(hasBottomEdgeAtX(northConnected, 0.5), false);
    assert.equal(hasTopEdgeShadeAtX(northConnected, 0.5, 0), true);

    northConnected.dispose();
});

test('diagonal holes round the inner corner between connected edges', () => {
    const geometry = createMulchPatchGeometry({
        connections: getMulchPatchConnectionsFromMask(
            getMulchPatchConnectionMask({
                e: true,
                n: true,
                s: false,
                w: false,
            }),
        ),
    });

    assert.deepEqual(getBounds(geometry), {
        maxX: 0.5,
        maxY: 0.026,
        maxZ: 0.39,
        minX: -0.39,
        minY: 0,
        minZ: -0.5,
    });
    assert.equal(hasTopPoint(geometry, 0.5, -0.5), false);
    assert.equal(hasRoundedInnerCornerCutoutPoint(geometry), true);
    assert.deepEqual(
        getFirstVec4Attribute(geometry, 'mulchInnerCorners'),
        [1, 0, 0, 0],
    );
    assert.equal(hasBottomEdgeAtX(geometry, 0.5), false);
    assert.equal(hasBottomEdgeAtZ(geometry, -0.5), false);

    geometry.dispose();
});

test('diagonal mulch keeps solid connected corners filled', () => {
    const geometry = createMulchPatchGeometry({
        connections: getMulchPatchConnectionsFromMask(
            getMulchPatchConnectionMask({
                e: true,
                n: true,
                ne: true,
                s: false,
                w: false,
            }),
        ),
    });

    assert.equal(hasTopPoint(geometry, 0.5, -0.5), true);
    assert.deepEqual(
        getFirstVec4Attribute(geometry, 'mulchInnerCorners'),
        [0, 0, 0, 0],
    );

    geometry.dispose();
});

test('fully connected mulch patch fills the tile without skirt walls', () => {
    const geometry = createMulchPatchGeometry({
        connections: getMulchPatchConnectionsFromMask(
            fullMulchPatchConnectionMask,
        ),
    });

    assert.deepEqual(getBounds(geometry), {
        maxX: 0.5,
        maxY: 0.026,
        maxZ: 0.5,
        minX: -0.5,
        minY: topY,
        minZ: -0.5,
    });

    geometry.dispose();
});

const bedColor = '#633a1b';
const pieceColor = [0.5, 0.25, 0.125];

/** A small three-sided piece around (x, z): two feet in the bed and a tip. */
function testPiece(x: number, z: number, half = 0.04): MulchPiece {
    return {
        colors: [...pieceColor, ...pieceColor, ...pieceColor],
        indices: [0, 1, 2],
        positions: [
            ...[x - half, 0.02, z - half],
            ...[x + half, 0.02, z - half],
            ...[x, 0.05, z + half],
        ],
    };
}

function createLayoutPatch(
    connections: Parameters<typeof getMulchPatchConnectionMask>[0],
    pieces: MulchPiece[],
    options: {
        overhang?: number;
        repeat?: [number, number];
        scale?: number;
        turns?: number;
        wallInset?: [number, number];
    } = {},
) {
    return createMulchPatchGeometry({
        connections: getMulchPatchConnectionsFromMask(
            getMulchPatchConnectionMask(connections),
        ),
        layout: { bedColor, pieces, ...options },
    });
}

/** Rounded x, y, z of every vertex above the bed: the piece tips. */
function getPieceTips(geometry: BufferGeometry) {
    const position = geometry.getAttribute('position');
    const tips: number[][] = [];
    for (let index = 0; index < position.count; index += 1) {
        if (position.getY(index) > topY + 0.001) {
            tips.push([
                rounded(position.getX(index)),
                rounded(position.getY(index)),
                rounded(position.getZ(index)),
            ]);
        }
    }

    return tips;
}

const open = { e: false, n: false, s: false, w: false };

test('a layout lays its pieces on the bed and colours both per vertex', () => {
    const flat = createMulchPatchGeometry({
        connections: getMulchPatchConnectionsFromMask(
            isolatedMulchPatchConnectionMask,
        ),
    });
    const geometry = createLayoutPatch(open, [testPiece(0, 0)]);
    const bedVertexCount = flat.getAttribute('position').count;
    const position = geometry.getAttribute('position');
    const color = geometry.getAttribute('color');
    const index = geometry.getIndex();

    assert.equal(flat.getAttribute('color'), undefined);
    assert.equal(flat.getIndex(), null);
    assert.ok(index);
    assert.equal(position.count, bedVertexCount + 3);
    assert.equal(index.count, bedVertexCount + 3);
    assert.equal(color.count, position.count);
    assert.deepEqual(getPieceTips(geometry), [[0, 0.05, 0.04]]);

    const bed = new Color(bedColor);
    assert.deepEqual(
        [color.getX(0), color.getY(0), color.getZ(0)].map(rounded),
        [bed.r, bed.g, bed.b].map(rounded),
    );
    assert.deepEqual(
        [
            color.getX(bedVertexCount),
            color.getY(bedVertexCount),
            color.getZ(bedVertexCount),
        ],
        pieceColor,
    );
    // The bed keeps its footprint and its edge shade; pieces take none.
    assert.deepEqual({ ...getBounds(geometry), maxY: topY }, getBounds(flat));
    for (const name of [
        'mulchEdge',
        'mulchExposedEdges',
        'mulchInnerCorners',
    ]) {
        assert.equal(geometry.getAttribute(name).getX(bedVertexCount), 0);
    }

    flat.dispose();
    geometry.dispose();
});

test('a piece past an open side is left out and kept beside a mulch neighbour', () => {
    const overhanging = testPiece(0.4, 0);
    const seam = testPiece(0.47, 0);

    // Up to 0.06 over the bed edge at 0.39 still lies on the bed.
    assert.equal(
        getPieceTips(createLayoutPatch(open, [overhanging])).length,
        1,
    );
    assert.equal(getPieceTips(createLayoutPatch(open, [seam])).length, 0);
    assert.equal(
        getPieceTips(createLayoutPatch({ ...open, n: true }, [seam])).length,
        1,
    );
    // A joined side lets a piece reach a little over the tile edge only.
    assert.equal(
        getPieceTips(
            createLayoutPatch({ ...open, n: true }, [testPiece(0.52, 0)]),
        ).length,
        0,
    );
});

test('a negative overhang keeps pieces on the bed of an open side', () => {
    // The bed of an open side ends at 0.39.
    const onBed = testPiece(0.34, 0, 0.03);
    const overEdge = testPiece(0.36, 0, 0.03);

    assert.equal(getPieceTips(createLayoutPatch(open, [overEdge])).length, 1);
    assert.equal(
        getPieceTips(createLayoutPatch(open, [overEdge], { overhang: -0.01 }))
            .length,
        0,
    );
    assert.equal(
        getPieceTips(createLayoutPatch(open, [onBed], { overhang: -0.01 }))
            .length,
        1,
    );
    // A joined side is not an open one: pieces still reach over it.
    assert.equal(
        getPieceTips(
            createLayoutPatch({ ...open, n: true }, [testPiece(0.47, 0)], {
                overhang: -0.01,
            }),
        ).length,
        1,
    );
});

test('a piece off a rounded corner or in an inner corner gap is left out', () => {
    const corner = testPiece(0.38, -0.38, 0.03);

    assert.equal(getPieceTips(createLayoutPatch(open, [corner])).length, 0);
    assert.equal(
        getPieceTips(createLayoutPatch(open, [testPiece(0.3, -0.3, 0.03)]))
            .length,
        1,
    );

    const gap = testPiece(0.46, -0.46, 0.02);
    const joined = { ...open, e: true, n: true };
    assert.equal(getPieceTips(createLayoutPatch(joined, [gap])).length, 0);
    assert.equal(
        getPieceTips(createLayoutPatch({ ...joined, ne: true }, [gap])).length,
        1,
    );
});

test('pieces turn, grow and repeat on a bed that stays as it is', () => {
    const piece = testPiece(0.2, 0);
    const joined = {
        e: true,
        n: true,
        ne: true,
        nw: true,
        s: true,
        se: true,
        sw: true,
        w: true,
    };

    // A quarter turn takes north (+x) to east (-z), as an instance turns.
    assert.deepEqual(
        getPieceTips(createLayoutPatch(open, [piece], { turns: 1 })),
        [[0.04, 0.05, -0.2]],
    );
    assert.deepEqual(
        getPieceTips(createLayoutPatch(open, [piece], { turns: 2 })),
        [[-0.2, 0.05, -0.04]],
    );
    // Larger pieces keep their height.
    assert.deepEqual(
        getPieceTips(createLayoutPatch(open, [piece], { scale: 1.5 })),
        [[0.3, 0.05, 0.06]],
    );
    assert.deepEqual(
        getBounds(createLayoutPatch(open, [piece], { scale: 1.5, turns: 1 })),
        { ...getBounds(createLayoutPatch(open, [])), maxY: 0.05 },
    );

    // Two copies along z, squeezed into the patch; the second is turned
    // twice more so the copies differ.
    assert.deepEqual(
        getPieceTips(createLayoutPatch(joined, [piece], { repeat: [1, 2] })),
        [
            [0.2, 0.05, -0.23],
            [-0.2, 0.05, 0.23],
        ],
    );
    // Between walls no piece reaches over the patch's own sides, and pieces
    // keep the walls' inset. The copies inside still reach over the seam
    // between them.
    const overWall = testPiece(0.5, 0, 0.02);
    const atWall = testPiece(0.47, 0, 0.02);
    assert.equal(getPieceTips(createLayoutPatch(joined, [overWall])).length, 1);
    assert.equal(
        getPieceTips(
            createLayoutPatch(joined, [overWall], { wallInset: [0, 0] }),
        ).length,
        0,
    );
    assert.equal(
        getPieceTips(createLayoutPatch(joined, [atWall], { wallInset: [0, 0] }))
            .length,
        1,
    );
    assert.equal(
        getPieceTips(
            createLayoutPatch(joined, [atWall], { wallInset: [0.02, 0] }),
        ).length,
        0,
    );
    assert.equal(
        getPieceTips(
            createLayoutPatch(joined, [testPiece(0, 0.5, 0.02)], {
                repeat: [1, 2],
                wallInset: [0, 0],
            }),
        ).length,
        2,
    );
    // The inset is in patch units: two copies along z each reach half as
    // far in the patch, so a copy keeps twice the inset in its own units.
    // The second copy is turned half round and brings this piece to the
    // far wall.
    const nearWall = testPiece(0, -0.45, 0.02);
    assert.equal(
        getPieceTips(
            createLayoutPatch(joined, [nearWall], {
                repeat: [1, 2],
                wallInset: [0, 0.01],
            }),
        ).length,
        2,
    );
    assert.equal(
        getPieceTips(
            createLayoutPatch(joined, [nearWall], {
                repeat: [1, 2],
                wallInset: [0, 0.02],
            }),
        ).length,
        0,
    );

    // A copy is open only where the whole patch is: both copies keep a
    // piece at the seam between them, which an open side leaves out.
    const seam = testPiece(0, 0.47);
    assert.equal(getPieceTips(createLayoutPatch(open, [seam])).length, 0);
    assert.equal(
        getPieceTips(createLayoutPatch(open, [seam], { repeat: [1, 2] }))
            .length,
        2,
    );
});

test('a turned connection mask draws the bed a turned patch needs', () => {
    for (const mask of mulchPatchConnectionMasks) {
        for (const turns of [1, 2, 3]) {
            const turned = createMulchPatchGeometry({
                connections: getMulchPatchConnectionsFromMask(mask),
            });
            turned.rotateY((turns * Math.PI) / 2);
            const expected = createMulchPatchGeometry({
                connections: getMulchPatchConnectionsFromMask(
                    turnMulchPatchConnectionMask(mask, turns),
                ),
            });

            assert.deepEqual(
                getBounds(turned),
                getBounds(expected),
                `mask ${mask} turned ${turns}`,
            );
            assert.equal(
                turnMulchPatchConnectionMask(
                    turnMulchPatchConnectionMask(mask, turns),
                    -turns,
                ),
                mask,
            );
            turned.dispose();
            expected.dispose();
        }
    }

    // North moves to east, and the corner between north and west to
    // north-east.
    assert.equal(
        turnMulchPatchConnectionMask(
            getMulchPatchConnectionMask({ ...open, n: true, nw: true }),
            1,
        ),
        getMulchPatchConnectionMask({ ...open, e: true, ne: true }),
    );
});

test('neighbouring tiles turn their pieces apart', () => {
    for (const [x, z] of [
        [0, 0],
        [3, -2],
        [-5, 7],
    ] as const) {
        for (const [nextX, nextZ] of [
            [x + 1, z],
            [x, z + 1],
        ] as const) {
            // Chips and coir step a quarter turn, straw half a turn.
            for (const name of ['MulchWood', 'MulchCoconut'] as const) {
                const step =
                    (getMulchPatchPieceTurns(name, nextX, nextZ) -
                        getMulchPatchPieceTurns(name, x, z) +
                        4) %
                    4;
                assert.ok(step === 1 || step === 3, `${name} ${x},${z}`);
            }
            assert.equal(
                (getMulchPatchPieceTurns('MulchHey', nextX, nextZ) -
                    getMulchPatchPieceTurns('MulchHey', x, z) +
                    4) %
                    4,
                2,
            );
        }
        // Straw: the tile across the corner matches, so the four tiles
        // around it bring four different corners of the layout.
        assert.equal(
            getMulchPatchPieceTurns('MulchHey', x + 1, z + 1),
            getMulchPatchPieceTurns('MulchHey', x, z),
        );
    }

    // Rotating the block turns its pieces once more.
    assert.equal(
        getMulchPatchPieceTurns('MulchWood', 2, 1, 1),
        (getMulchPatchPieceTurns('MulchWood', 2, 1) + 1) % 4,
    );
    assert.equal(getMulchPatchPieceTurns('MulchWood', 0.2, -0.3, -1), 3);
});

test('reads the pieces of a mulch model by their centre UV and skips its bed', () => {
    const model = new BufferGeometry();
    // Two triangles of one piece, one of another, and one of the bed. The
    // model is a third of a tile wide.
    model.setAttribute(
        'position',
        new Float32BufferAttribute(
            [
                ...[0, 0.02, 0, 0.1, 0.02, 0, 0, 0.05, 0.1, 0.1, 0.05, 0.1],
                ...[-0.1, 0.02, 0, -0.05, 0.02, 0, -0.1, 0.04, 0.05],
                ...[-0.16, 0, -0.16, 0.16, 0, -0.16, 0, 0.026, 0.16],
            ],
            3,
        ),
    );
    model.setAttribute(
        'uv',
        new Float32BufferAttribute(
            [
                ...[0.6, 0.6, 0.6, 0.6, 0.6, 0.6, 0.6, 0.6],
                ...[0.3, 0.5, 0.3, 0.5, 0.3, 0.5],
                ...[2, -1, 2, -1, 2, -1],
            ],
            2,
        ),
    );
    model.setAttribute(
        'color',
        new Float32BufferAttribute(
            Array.from({ length: 10 }, (_, vertex) => [
                vertex / 10,
                0.5,
                0.25,
            ]).flat(),
            3,
        ),
    );
    model.setIndex([0, 1, 2, 1, 3, 2, 4, 5, 6, 7, 8, 9]);

    const pieces = readMulchPieces(model);

    assert.equal(pieces.length, 2);
    assert.deepEqual(pieces[0]?.indices, [0, 1, 2, 1, 3, 2]);
    assert.deepEqual(
        pieces[0]?.positions.map(rounded),
        [0, 0.02, 0, 0.3, 0.02, 0, 0, 0.05, 0.3, 0.3, 0.05, 0.3],
    );
    assert.deepEqual(pieces[1]?.indices, [0, 1, 2]);
    assert.deepEqual(pieces[1]?.colors.map(rounded), [
        ...[0.4, 0.5, 0.25],
        ...[0.5, 0.5, 0.25],
        ...[0.6, 0.5, 0.25],
    ]);
    assert.equal(readMulchPieces(model), pieces);

    // A model with no piece data, such as the flat models before, has none.
    const plain = new BufferGeometry();
    plain.setAttribute('position', model.getAttribute('position'));
    plain.setIndex([0, 1, 2]);
    assert.deepEqual(readMulchPieces(plain), []);
});

test('the low tier and constrained devices draw the reduced mulch', () => {
    const detail = (
        tier: Parameters<typeof resolveMulchPieceDetail>[0]['tier'],
        groundDecorationDensity = 0.5,
    ) => resolveMulchPieceDetail({ groundDecorationDensity, tier });

    assert.equal(detail('low'), 'reduced');
    assert.equal(detail('auto-constrained'), 'reduced');
    assert.equal(detail('medium'), 'full');
    assert.equal(detail('high'), 'full');
    // A custom profile follows its ground decorations, which the low tier
    // turns off.
    assert.equal(detail('custom'), 'full');
    assert.equal(detail('custom', 0), 'reduced');
});

test('a tile in a bed draws one pick of the reduced mulch, any other tile the other', () => {
    assert.equal(getReducedMulchPieceSet(fullMulchPatchConnectionMask), 'bed');
    assert.equal(
        getReducedMulchPieceSet(isolatedMulchPatchConnectionMask),
        'edge',
    );
    // Joined on every side but one diagonal: an inner corner.
    assert.equal(
        getReducedMulchPieceSet(fullMulchPatchConnectionMask & ~16),
        'edge',
    );
});

test('the reduced mulch keeps a share of the triangles, spread over the bed', () => {
    // A 4 by 4 grid of straws, one triangle each.
    const straws = Array.from({ length: 16 }, (_, index) =>
        testPiece(
            -0.36 + (index % 4) * 0.24,
            -0.36 + Math.floor(index / 4) * 0.24,
        ),
    );
    const picks = selectReducedMulchPieces('MulchHey', straws);
    // The same every time.
    assert.deepEqual(selectReducedMulchPieces('MulchHey', straws), picks);

    for (const { grow, keep, pieceCount } of Object.values(picks)) {
        assert.equal(pieceCount, 16);
        // Straw keeps 55% of its triangles, in the model's order, and its
        // size.
        assert.equal(keep.length, 8);
        assert.deepEqual(
            keep,
            [...keep].sort((left, right) => left - right),
        );
        assert.deepEqual(grow, {});
        // Spread over the bed: each half of the columns and of the rows
        // keeps straws.
        for (const half of [
            (index: number) => index % 4 < 2,
            (index: number) => index < 8,
        ]) {
            assert.ok(keep.some(half));
            assert.ok(keep.some((index) => !half(index)));
        }
    }
});

test('the reduced mulch grows a piece only as far as every tile still draws it', () => {
    // A piece in the middle of the bed grows a quarter about its middle,
    // as high as before.
    const middle = testPiece(0.2, 0);
    assert.deepEqual(getReducedMulchPieceGrowth(middle, 1.25), {
        anchor: [0, 0],
        scale: 1.25,
    });
    assert.deepEqual(
        growMulchPiece(middle, 1.25).positions.filter(
            (_, offset) => offset % 3 === 1,
        ),
        middle.positions.filter((_, offset) => offset % 3 === 1),
    );

    // Grown about its middle, a piece by the rounded corner of a tile
    // alone would cross the corner, and one by an inner corner would reach
    // into its gap, and the tile would leave them out. Each grows from the
    // side that keeps it on the bed instead.
    const alone = getMulchPatchConnectionsFromMask(
        isolatedMulchPatchConnectionMask,
    );
    const innerCorner = getMulchPatchConnectionsFromMask(
        getMulchPatchConnectionMask({ e: true, n: true, s: false, w: false }),
    );
    for (const [piece, connections] of [
        [testPiece(0.365, 0.365), alone],
        [testPiece(0.47, -0.43, 0.02), innerCorner],
    ] as const) {
        const laid = (drawn: MulchPiece) =>
            layMulchPatchPieces({ connections, layout: { pieces: [drawn] } })
                .length;
        assert.equal(laid(piece), 1);
        assert.equal(laid(growMulchPiece(piece, 1.25)), 0);
        const { anchor, scale } = getReducedMulchPieceGrowth(piece, 1.25);
        assert.equal(scale, 1.25);
        assert.notDeepEqual(anchor, [0, 0]);
        assert.equal(laid(growMulchPiece(piece, scale, anchor)), 1);
    }

    // A seam piece grows inward, keeping the reach it has over the tile
    // edge.
    const seam = testPiece(0.5, 0, 0.03);
    const growth = getReducedMulchPieceGrowth(seam, 1.25);
    assert.deepEqual(growth, { anchor: [1, 0], scale: 1.25 });
    const reach = (piece: MulchPiece) =>
        rounded(
            Math.max(
                ...piece.positions.filter((_, offset) => offset % 3 === 0),
            ),
        );
    assert.equal(
        reach(growMulchPiece(seam, growth.scale, growth.anchor)),
        reach(seam),
    );
});

test('the reduced mulch grows no piece onto a tile that leaves it out', () => {
    // Just past the rounded corner of a tile alone, so the tile leaves it
    // out. Grown from its outer side, it would come back onto the tile.
    const pastCorner = testPiece(0.4, 0.3, 0.05);
    const alone = getMulchPatchConnectionsFromMask(
        isolatedMulchPatchConnectionMask,
    );
    const laid = (drawn: MulchPiece) =>
        layMulchPatchPieces({
            connections: alone,
            layout: { pieces: [drawn] },
        }).length;
    assert.equal(laid(pastCorner), 0);
    assert.equal(laid(growMulchPiece(pastCorner, 1.25, [1, 0])), 1);
    // Tiles joined on a side draw it.
    assert.equal(
        layMulchPatchPieces({
            connections: getMulchPatchConnectionsFromMask(
                fullMulchPatchConnectionMask,
            ),
            layout: { pieces: [pastCorner] },
        }).length,
        1,
    );

    const { anchor, scale } = getReducedMulchPieceGrowth(pastCorner, 1.25);
    for (let step = 100; step <= Math.round(scale * 100); step += 1) {
        assert.equal(
            laid(growMulchPiece(pastCorner, step / 100, anchor)),
            0,
            `at ${step / 100} from ${anchor.join()}`,
        );
    }
});

test('the reduced mulch keeps the pieces that lie under the others', () => {
    const cushion: MulchPiece = {
        colors: Array.from({ length: 7 }, () => pieceColor).flat(),
        indices: [0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5, 0, 5, 6, 0, 6, 1],
        positions: [
            ...[0, 0.034, 0],
            ...Array.from({ length: 6 }, (_, corner) => [
                Math.cos((corner * Math.PI) / 3) * 0.18,
                0.02,
                Math.sin((corner * Math.PI) / 3) * 0.16,
            ]).flat(),
        ],
    };
    const locks = Array.from({ length: 10 }, (_, index) =>
        testPiece(-0.3 + (index % 5) * 0.15, index < 5 ? -0.2 : 0.2),
    );

    const { bed, edge } = selectReducedMulchPieces('MulchCoconut', [
        cushion,
        ...locks,
    ]);
    // The cushion stays as it is, and the locks fill the rest of the share
    // of the 16 triangles each pick keeps: 66% of them in the bed pick,
    // room for four locks, and 73% in the edge pick, room for five.
    for (const [{ grow, keep }, lockCount] of [
        [bed, 4],
        [edge, 5],
    ] as const) {
        assert.equal(keep[0], 0);
        assert.equal(grow[0], undefined);
        assert.equal(keep.length, 1 + lockCount);
    }
});
