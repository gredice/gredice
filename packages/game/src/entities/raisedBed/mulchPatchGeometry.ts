import {
    BufferGeometry,
    Color,
    type ColorRepresentation,
    Float32BufferAttribute,
    ShapeUtils,
    Vector2,
} from 'three';
import type { GameQualityProfile } from '../../scene/gameQuality';

export type MulchBlockName = 'MulchCoconut' | 'MulchHey' | 'MulchWood';

export const mulchBlockNames: MulchBlockName[] = [
    'MulchHey',
    'MulchCoconut',
    'MulchWood',
];

/**
 * The bed under the mulch pieces, as albedo: the `bed` tone of each mulch
 * role in `assets/scripts/mulch_layouts.py`. Under the fine straw the bed
 * shows only as depth between the stalks. The pieces carry their own
 * colours in the models; a unit test checks these against the bed each
 * model was built with.
 */
export const mulchBedColors = {
    MulchCoconut: '#592c17',
    MulchHey: '#73511e',
    MulchWood: '#633a1b',
} satisfies Record<MulchBlockName, string>;

const mulchBlockNameLookup: Record<MulchBlockName, true> = {
    MulchCoconut: true,
    MulchHey: true,
    MulchWood: true,
};

export type MulchPatchConnections = {
    e: boolean;
    n: boolean;
    ne: boolean;
    nw: boolean;
    s: boolean;
    se: boolean;
    sw: boolean;
    w: boolean;
};

export type MulchPatchTarget = {
    position: readonly [number, number, number];
    size: readonly [number, number];
};

type MulchPatchPoint = {
    x: number;
    z: number;
};

type MulchPatchBounds = {
    maxX: number;
    maxZ: number;
    minX: number;
    minZ: number;
};

type MulchPatchCorner = {
    kind: 'inner' | 'none' | 'outer';
    radius: number;
};

/**
 * One piece lying on a mulch bed: a bark chip, a lock of coir or a stalk
 * of straw. A straw tile carries 180 stalks. Pieces come from the mulch
 * models, laid out in `assets/scripts/mulch_layouts.py`.
 */
export type MulchPiece = {
    /** Linear r, g, b per vertex. */
    colors: number[];
    indices: number[];
    /**
     * x, y, z per vertex. x and z are in tile units around the tile centre;
     * y is a world height above the ground.
     */
    positions: number[];
};

/** The bed's top above the ground. Pieces start just under it. */
export const mulchPatchTopY = 0.026;
/** Half-size of the bed on a side with no mulch neighbour, and with one. */
const isolatedMulchPatchHalfSize = 0.39;
const connectedMulchPatchHalfSize = 0.5;
/** Radius of the bed's inner corner, where two joined sides meet a gap. */
const mulchPatchInnerCornerRadius =
    connectedMulchPatchHalfSize - isolatedMulchPatchHalfSize;
/** The mulch models are a third of a tile wide, with world heights. */
const mulchModelTileScale = 3;
/** Bed vertices of a mulch model carry a UV beyond this; pieces stay under. */
const mulchModelBedUv = 1.5;
/**
 * How far a piece may reach past the bed, as `CORE_LIMIT` and `SEAM_LIMIT`
 * in `mulch_layouts.py`: over the edge of an open side, and over the tile
 * edge onto a mulch neighbour. A piece that reaches further is left out.
 */
const mulchPieceOpenOverhang = 0.06;
const mulchPieceSeamReach = 0.035;

export const mulchPatchConnectionMasks = Array.from(
    { length: 256 },
    (_, mask) => mask,
);

export const isolatedMulchPatchConnectionMask = 0;
export const fullMulchPatchConnectionMask = getMulchPatchConnectionMask({
    e: true,
    n: true,
    ne: true,
    nw: true,
    s: true,
    se: true,
    sw: true,
    w: true,
});

function nearlyEqual(left: number, right: number, tolerance = 0.0001) {
    return Math.abs(left - right) <= tolerance;
}

function getMulchPatchTargetDistance(leftSize: number, rightSize: number) {
    return (leftSize + rightSize) / 2;
}

export function isMulchBlockName(name: string): name is MulchBlockName {
    return name in mulchBlockNameLookup;
}

export function getMulchPatchConnectionMask(
    connections: Pick<MulchPatchConnections, 'e' | 'n' | 's' | 'w'> &
        Partial<Pick<MulchPatchConnections, 'ne' | 'nw' | 'se' | 'sw'>>,
) {
    return (
        (connections.n ? 1 : 0) |
        (connections.e ? 2 : 0) |
        (connections.s ? 4 : 0) |
        (connections.w ? 8 : 0) |
        (connections.ne ? 16 : 0) |
        (connections.nw ? 32 : 0) |
        (connections.se ? 64 : 0) |
        (connections.sw ? 128 : 0)
    );
}

export function getMulchPatchConnectionsFromMask(
    mask: number,
): MulchPatchConnections {
    return {
        e: (mask & 2) !== 0,
        n: (mask & 1) !== 0,
        ne: (mask & 16) !== 0,
        nw: (mask & 32) !== 0,
        s: (mask & 4) !== 0,
        se: (mask & 64) !== 0,
        sw: (mask & 128) !== 0,
        w: (mask & 8) !== 0,
    };
}

/**
 * The connections a patch has after it is turned by quarter turns about the
 * vertical axis, as an instance or a group rotation turns it: north (+x)
 * moves to east (-z), east to south, south to west and west to north.
 */
export function turnMulchPatchConnections(
    connections: MulchPatchConnections,
    quarterTurns: number,
): MulchPatchConnections {
    let turned = connections;
    for (let turn = positiveQuarterTurns(quarterTurns); turn > 0; turn -= 1) {
        turned = {
            e: turned.n,
            n: turned.w,
            ne: turned.nw,
            nw: turned.sw,
            s: turned.e,
            se: turned.ne,
            sw: turned.se,
            w: turned.s,
        };
    }

    return turned;
}

export function turnMulchPatchConnectionMask(
    mask: number,
    quarterTurns: number,
) {
    return getMulchPatchConnectionMask(
        turnMulchPatchConnections(
            getMulchPatchConnectionsFromMask(mask),
            quarterTurns,
        ),
    );
}

function positiveQuarterTurns(quarterTurns: number) {
    return ((Math.round(quarterTurns) % 4) + 4) % 4;
}

/**
 * Quarter turns for the pieces of the mulch tile at a grid position, so
 * neighbouring tiles do not repeat. Rotating the block turns its pieces a
 * quarter turn more.
 *
 * - Chips and coir locks are compact, so their tiles step a quarter turn
 *   between neighbours and show all four turns.
 * - Straw lies combed one way. A half turn keeps that direction, so straw
 *   tiles turn half round like a chessboard and a bed stays combed from
 *   end to end; quarter turns would weave it into a check of squares.
 */
export function getMulchPatchPieceTurns(
    blockName: MulchBlockName,
    x: number,
    z: number,
    rotation = 0,
) {
    const column = Math.round(x);
    const row = Math.round(z);

    return positiveQuarterTurns(
        (blockName === 'MulchHey' ? 2 * (column + row) : column + 3 * row) +
            rotation,
    );
}

export function resolveMulchPatchConnectionMask(
    target: MulchPatchTarget,
    targets: readonly MulchPatchTarget[],
) {
    const [x, y, z] = target.position;
    const [width, depth] = target.size;
    const connections: MulchPatchConnections = {
        e: false,
        n: false,
        ne: false,
        nw: false,
        s: false,
        se: false,
        sw: false,
        w: false,
    };

    for (const candidate of targets) {
        if (candidate === target) {
            continue;
        }

        const [candidateX, candidateY, candidateZ] = candidate.position;
        if (!nearlyEqual(candidateY, y)) {
            continue;
        }

        const xDistance = getMulchPatchTargetDistance(width, candidate.size[0]);
        const zDistance = getMulchPatchTargetDistance(depth, candidate.size[1]);

        if (nearlyEqual(candidateZ, z)) {
            if (nearlyEqual(candidateX - x, xDistance)) {
                connections.n = true;
            } else if (nearlyEqual(x - candidateX, xDistance)) {
                connections.s = true;
            }
        }

        if (nearlyEqual(candidateX, x)) {
            if (nearlyEqual(z - candidateZ, zDistance)) {
                connections.e = true;
            } else if (nearlyEqual(candidateZ - z, zDistance)) {
                connections.w = true;
            }
        }

        if (nearlyEqual(candidateX - x, xDistance)) {
            if (nearlyEqual(z - candidateZ, zDistance)) {
                connections.ne = true;
            } else if (nearlyEqual(candidateZ - z, zDistance)) {
                connections.nw = true;
            }
        } else if (nearlyEqual(x - candidateX, xDistance)) {
            if (nearlyEqual(z - candidateZ, zDistance)) {
                connections.se = true;
            } else if (nearlyEqual(candidateZ - z, zDistance)) {
                connections.sw = true;
            }
        }
    }

    return getMulchPatchConnectionMask(connections);
}

function getMulchPatchPerimeter(connections: MulchPatchConnections) {
    const isolatedHalfSize = isolatedMulchPatchHalfSize;
    const connectedHalfSize = connectedMulchPatchHalfSize;
    const minX = connections.s ? -connectedHalfSize : -isolatedHalfSize;
    const maxX = connections.n ? connectedHalfSize : isolatedHalfSize;
    const minZ = connections.e ? -connectedHalfSize : -isolatedHalfSize;
    const maxZ = connections.w ? connectedHalfSize : isolatedHalfSize;
    const outerCornerRadius = Math.min(
        0.15,
        (maxX - minX) / 3,
        (maxZ - minZ) / 3,
    );
    const innerCornerRadius = mulchPatchInnerCornerRadius;

    function getCorner({
        diagonal,
        xConnection,
        zConnection,
    }: {
        diagonal: boolean;
        xConnection: boolean;
        zConnection: boolean;
    }): MulchPatchCorner {
        if (!xConnection && !zConnection) {
            return {
                kind: 'outer',
                radius: outerCornerRadius,
            };
        }

        if (xConnection && zConnection && !diagonal) {
            return {
                kind: 'inner',
                radius: innerCornerRadius,
            };
        }

        return {
            kind: 'none',
            radius: 0,
        };
    }

    const southEastCorner = getCorner({
        diagonal: connections.se,
        xConnection: connections.s,
        zConnection: connections.e,
    });
    const northEastCorner = getCorner({
        diagonal: connections.ne,
        xConnection: connections.n,
        zConnection: connections.e,
    });
    const northWestCorner = getCorner({
        diagonal: connections.nw,
        xConnection: connections.n,
        zConnection: connections.w,
    });
    const southWestCorner = getCorner({
        diagonal: connections.sw,
        xConnection: connections.s,
        zConnection: connections.w,
    });
    const perimeter: MulchPatchPoint[] = [];

    function addPoint(point: MulchPatchPoint) {
        const previous = perimeter[perimeter.length - 1];
        if (
            previous &&
            nearlyEqual(point.x, previous.x) &&
            nearlyEqual(point.z, previous.z)
        ) {
            return;
        }

        perimeter.push(point);
    }

    function addCornerArc({
        center,
        endAngle,
        radius,
        startAngle,
    }: {
        center: MulchPatchPoint;
        endAngle: number;
        radius: number;
        startAngle: number;
    }) {
        const segmentCount = 5;

        if (radius <= 0) {
            return;
        }

        for (let index = 1; index <= segmentCount; index += 1) {
            const progress = index / segmentCount;
            const angle = startAngle + (endAngle - startAngle) * progress;
            addPoint({
                x: center.x + Math.cos(angle) * radius,
                z: center.z + Math.sin(angle) * radius,
            });
        }
    }

    addPoint({ x: minX + southEastCorner.radius, z: minZ });
    addPoint({ x: maxX - northEastCorner.radius, z: minZ });
    addCornerArc({
        center:
            northEastCorner.kind === 'inner'
                ? { x: maxX, z: minZ }
                : {
                      x: maxX - northEastCorner.radius,
                      z: minZ + northEastCorner.radius,
                  },
        endAngle: northEastCorner.kind === 'inner' ? Math.PI / 2 : 0,
        radius: northEastCorner.radius,
        startAngle: northEastCorner.kind === 'inner' ? Math.PI : -Math.PI / 2,
    });
    addPoint({ x: maxX, z: maxZ - northWestCorner.radius });
    addCornerArc({
        center:
            northWestCorner.kind === 'inner'
                ? { x: maxX, z: maxZ }
                : {
                      x: maxX - northWestCorner.radius,
                      z: maxZ - northWestCorner.radius,
                  },
        endAngle: northWestCorner.kind === 'inner' ? -Math.PI : Math.PI / 2,
        radius: northWestCorner.radius,
        startAngle: northWestCorner.kind === 'inner' ? -Math.PI / 2 : 0,
    });
    addPoint({ x: minX + southWestCorner.radius, z: maxZ });
    addCornerArc({
        center:
            southWestCorner.kind === 'inner'
                ? { x: minX, z: maxZ }
                : {
                      x: minX + southWestCorner.radius,
                      z: maxZ - southWestCorner.radius,
                  },
        endAngle: southWestCorner.kind === 'inner' ? -Math.PI / 2 : Math.PI,
        radius: southWestCorner.radius,
        startAngle: southWestCorner.kind === 'inner' ? 0 : Math.PI / 2,
    });
    addPoint({ x: minX, z: minZ + southEastCorner.radius });
    addCornerArc({
        center:
            southEastCorner.kind === 'inner'
                ? { x: minX, z: minZ }
                : {
                      x: minX + southEastCorner.radius,
                      z: minZ + southEastCorner.radius,
                  },
        endAngle: southEastCorner.kind === 'inner' ? 0 : (Math.PI * 3) / 2,
        radius: southEastCorner.radius,
        startAngle: southEastCorner.kind === 'inner' ? Math.PI / 2 : Math.PI,
    });

    const last = perimeter[perimeter.length - 1];
    const first = perimeter[0];
    if (
        first &&
        last &&
        nearlyEqual(first.x, last.x) &&
        nearlyEqual(first.z, last.z)
    ) {
        perimeter.pop();
    }

    return {
        bounds: {
            maxX,
            maxZ,
            minX,
            minZ,
        },
        outerCornerRadius,
        perimeter,
    };
}

function shouldRenderMulchPatchSide(input: {
    bounds: MulchPatchBounds;
    connections: MulchPatchConnections;
    current: MulchPatchPoint;
    next: MulchPatchPoint;
}) {
    const { bounds, connections, current, next } = input;
    const onNorth =
        nearlyEqual(current.x, bounds.maxX) && nearlyEqual(next.x, bounds.maxX);
    const onSouth =
        nearlyEqual(current.x, bounds.minX) && nearlyEqual(next.x, bounds.minX);
    const onEast =
        nearlyEqual(current.z, bounds.minZ) && nearlyEqual(next.z, bounds.minZ);
    const onWest =
        nearlyEqual(current.z, bounds.maxZ) && nearlyEqual(next.z, bounds.maxZ);

    if (onNorth && connections.n) {
        return false;
    }
    if (onSouth && connections.s) {
        return false;
    }
    if (onEast && connections.e) {
        return false;
    }
    if (onWest && connections.w) {
        return false;
    }

    return true;
}

const mulchPiecesByModel = new WeakMap<BufferGeometry, MulchPiece[]>();

/**
 * Reads the pieces of a mulch model. Every piece vertex carries its piece's
 * centre as UV, which keeps the pieces apart; the model's own bed, marked by
 * a UV outside the tile, is skipped because the game draws the bed itself.
 * A model without that data, such as the flat mulch models before
 * 2026-11-30, has no pieces.
 */
export function readMulchPieces(model: BufferGeometry): MulchPiece[] {
    const cached = mulchPiecesByModel.get(model);
    if (cached) {
        return cached;
    }

    const pieces: MulchPiece[] = [];
    const index = model.getIndex();
    const position = model.getAttribute('position');
    const uv = model.getAttribute('uv');
    const color = model.getAttribute('color');
    if (index && position && uv && color) {
        const pieceByKey = new Map<
            string,
            { piece: MulchPiece; vertices: Map<number, number> }
        >();
        for (let offset = 0; offset + 2 < index.count; offset += 3) {
            const first = index.getX(offset);
            if (uv.getX(first) > mulchModelBedUv) {
                continue;
            }

            const key = `${uv.getX(first).toFixed(4)}:${uv.getY(first).toFixed(4)}`;
            let entry = pieceByKey.get(key);
            if (!entry) {
                entry = {
                    piece: { colors: [], indices: [], positions: [] },
                    vertices: new Map(),
                };
                pieceByKey.set(key, entry);
                pieces.push(entry.piece);
            }

            const { piece, vertices } = entry;
            for (let corner = 0; corner < 3; corner += 1) {
                const source = index.getX(offset + corner);
                let vertex = vertices.get(source);
                if (vertex === undefined) {
                    vertex = piece.positions.length / 3;
                    vertices.set(source, vertex);
                    piece.positions.push(
                        position.getX(source) * mulchModelTileScale,
                        position.getY(source),
                        position.getZ(source) * mulchModelTileScale,
                    );
                    piece.colors.push(
                        color.getX(source),
                        color.getY(source),
                        color.getZ(source),
                    );
                }
                piece.indices.push(vertex);
            }
        }
    }

    mulchPiecesByModel.set(model, pieces);
    return pieces;
}

/**
 * The pieces a mulch patch draws: every piece of its model, or the lighter
 * set of the low quality tier (`readReducedMulchPieces`).
 */
export type MulchPieceDetail = 'full' | 'reduced';

/**
 * The piece detail of a quality profile. The low tier and constrained
 * devices on auto draw the reduced set, as they draw compact plant leaves.
 * A custom profile has no tier of its own, so it follows its ground
 * decorations: with them off, as on the low tier, it draws the reduced set.
 * Medium and high draw every piece.
 */
export function resolveMulchPieceDetail(
    profile: Pick<GameQualityProfile, 'groundDecorationDensity' | 'tier'>,
): MulchPieceDetail {
    switch (profile.tier) {
        case 'low':
        case 'auto-constrained':
            return 'reduced';
        case 'custom':
            return profile.groundDecorationDensity > 0 ? 'full' : 'reduced';
        case 'medium':
        case 'high':
            return 'full';
    }
}

/**
 * How the low tier thins each mulch. It keeps pieces worth `share` of the
 * model's triangles and draws each `scale` times as large, about its own
 * centre, so fewer pieces still cover the bed. Straw keeps its size: a
 * thicker straw reads as a chip of potato. Pieces lower than `underlayTop`
 * lie under the others, as the soft cushions of coir lie under the locks:
 * they are always kept, as they are, and do not count as cover.
 */
const reducedMulchPieceRules = {
    MulchCoconut: { scale: 1.25, share: 0.6, underlayTop: 0.04 },
    MulchHey: { scale: 1, share: 0.5, underlayTop: undefined },
    MulchWood: { scale: 1.25, share: 0.5, underlayTop: undefined },
} satisfies Record<
    MulchBlockName,
    { scale: number; share: number; underlayTop: number | undefined }
>;

/**
 * Cells along one side of a tile in the cover raster: about 1.5 pixels at
 * the default zoom.
 */
const mulchCoverRasterSize = 64;
/**
 * Cells along one side of a patch of the raster, a quarter of a tile. Cover
 * counts by the square root of the cells covered in each patch, so a piece
 * on bare bed counts for more than one on bed that is already covered, and
 * the kept pieces spread evenly instead of leaving a hole in the same place
 * on every tile.
 */
const mulchCoverPatchSize = 16;
/**
 * Cells of the strip along each tile edge, about 0.05 wide, that make
 * patches of their own, each a quarter of the edge long. Neighbouring tiles
 * meet there, and a bare strip would frame every tile of a bed.
 */
const mulchCoverSeamSize = 3;
/**
 * A mulch bed shows each of these tiles in the middle of a 3 by 3 bed, as
 * the game turns them (`getMulchPatchPieceTurns`): together they meet every
 * way a tile's neighbours are turned against it.
 */
const mulchCoverRasterColumns = [0, 1, 2, 3];

function getMulchPieceTriangleCount(piece: MulchPiece) {
    return piece.indices.length / 3;
}

function getMulchPieceTop(piece: MulchPiece) {
    let top = 0;
    for (let offset = 1; offset < piece.positions.length; offset += 3) {
        top = Math.max(top, piece.positions[offset] ?? 0);
    }

    return top;
}

/** How far a piece reaches from the tile's middle along x or z. */
function getMulchPieceReach(positions: readonly number[]) {
    let reach = 0;
    for (let offset = 0; offset < positions.length; offset += 3) {
        reach = Math.max(
            reach,
            Math.abs(positions[offset] ?? 0),
            Math.abs(positions[offset + 2] ?? 0),
        );
    }

    return reach;
}

/**
 * The piece drawn `scale` times as large across, about the middle of its
 * footprint, and as high as before. It grows only as far as its kind may
 * reach: a piece of the core stays inside `CORE_LIMIT` of
 * `mulch_layouts.py` and a seam piece inside `SEAM_LIMIT`, so a tile alone
 * and a tile in a bed leave out the same pieces as before.
 */
function enlargeMulchPiece(piece: MulchPiece, scale: number): MulchPiece {
    if (scale === 1) {
        return piece;
    }

    const xs = piece.positions.filter((_, offset) => offset % 3 === 0);
    const zs = piece.positions.filter((_, offset) => offset % 3 === 2);
    const centreX = (Math.min(...xs) + Math.max(...xs)) / 2;
    const centreZ = (Math.min(...zs) + Math.max(...zs)) / 2;
    const coreLimit = isolatedMulchPatchHalfSize + mulchPieceOpenOverhang;
    const limit =
        getMulchPieceReach(piece.positions) <= coreLimit + 0.0001
            ? coreLimit
            : connectedMulchPatchHalfSize + mulchPieceSeamReach;
    let factor = scale;
    for (let offset = 0; offset < piece.positions.length; offset += 1) {
        const axis = offset % 3;
        if (axis === 1) {
            continue;
        }

        const centre = axis === 0 ? centreX : centreZ;
        const away = (piece.positions[offset] ?? 0) - centre;
        if (away !== 0) {
            factor = Math.min(
                factor,
                (limit - Math.sign(away) * centre) / Math.abs(away),
            );
        }
    }
    factor = Math.max(1, factor);

    return {
        ...piece,
        positions: piece.positions.map((value, offset) => {
            const axis = offset % 3;
            if (axis === 1) {
                return value;
            }

            const centre = axis === 0 ? centreX : centreZ;
            return centre + (value - centre) * factor;
        }),
    };
}

/**
 * The raster cells a piece covers, seen from above, in the middle tile of
 * each bed in `mulchCoverRasterColumns`. Every tile of the bed lays the
 * piece, turned as the game turns that tile, so the cells include the bits
 * of the neighbours' pieces that reach over the tile's edges.
 */
function getMulchPieceCoverCells(blockName: MulchBlockName, piece: MulchPiece) {
    const size = mulchCoverRasterSize;
    const cells = new Set<number>();
    const corners = [0, 0, 0, 0, 0, 0];
    // Only a piece that reaches over its tile's edge lies on a neighbour.
    const neighbours = getMulchPieceReach(piece.positions) > 0.5 ? 1 : 0;

    for (const [window, column] of mulchCoverRasterColumns.entries()) {
        for (let tileX = -neighbours; tileX <= neighbours; tileX += 1) {
            for (let tileZ = -neighbours; tileZ <= neighbours; tileZ += 1) {
                const turns = getMulchPatchPieceTurns(
                    blockName,
                    column + tileX,
                    tileZ,
                );
                for (
                    let offset = 0;
                    offset + 2 < piece.indices.length;
                    offset += 3
                ) {
                    for (let corner = 0; corner < 3; corner += 1) {
                        const vertex =
                            (piece.indices[offset + corner] ?? 0) * 3;
                        let x = piece.positions[vertex] ?? 0;
                        let z = piece.positions[vertex + 2] ?? 0;
                        for (let turn = 0; turn < turns; turn += 1) {
                            [x, z] = [z, -x];
                        }
                        corners[corner * 2] = x + tileX;
                        corners[corner * 2 + 1] = z + tileZ;
                    }
                    const [ax = 0, az = 0, bx = 0, bz = 0, cx = 0, cz = 0] =
                        corners;
                    const area = (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
                    if (Math.abs(area) < 1e-9) {
                        continue;
                    }

                    const toCell = (value: number) => (value + 0.5) * size;
                    const fromX = Math.max(
                        0,
                        Math.ceil(toCell(Math.min(ax, bx, cx)) - 0.5),
                    );
                    const toX = Math.min(
                        size - 1,
                        Math.floor(toCell(Math.max(ax, bx, cx)) - 0.5),
                    );
                    const fromZ = Math.max(
                        0,
                        Math.ceil(toCell(Math.min(az, bz, cz)) - 0.5),
                    );
                    const toZ = Math.min(
                        size - 1,
                        Math.floor(toCell(Math.max(az, bz, cz)) - 0.5),
                    );
                    const sign = Math.sign(area);
                    // Whether (x, z) lies on the inner side of the edge
                    // from (x0, z0) to (x1, z1).
                    const within = (
                        x: number,
                        z: number,
                        x0: number,
                        z0: number,
                        x1: number,
                        z1: number,
                    ) =>
                        ((x1 - x0) * (z - z0) - (z1 - z0) * (x - x0)) * sign >=
                        0;
                    for (let cellX = fromX; cellX <= toX; cellX += 1) {
                        const x = (cellX + 0.5) / size - 0.5;
                        for (let cellZ = fromZ; cellZ <= toZ; cellZ += 1) {
                            const z = (cellZ + 0.5) / size - 0.5;
                            if (
                                within(x, z, ax, az, bx, bz) &&
                                within(x, z, bx, bz, cx, cz) &&
                                within(x, z, cx, cz, ax, az)
                            ) {
                                cells.add(
                                    (window * size + cellX) * size + cellZ,
                                );
                            }
                        }
                    }
                }
            }
        }
    }

    return [...cells];
}

/**
 * The raster patch a cell of `getMulchPieceCoverCells` lies in: a quarter
 * of a tile square, or a quarter of the strip along one of its edges.
 */
function getMulchCoverPatch(cell: number) {
    const size = mulchCoverRasterSize;
    const blocks = size / mulchCoverPatchSize;
    const window = Math.floor(cell / (size * size));
    const cellX = Math.floor(cell / size) % size;
    const cellZ = cell % size;
    const first = window * blocks * blocks * 2;
    const seam = mulchCoverSeamSize;
    const segment = (along: number) => Math.floor(along / mulchCoverPatchSize);
    if (cellX < seam || cellX >= size - seam) {
        return (
            first +
            blocks * blocks +
            (cellX < seam ? 0 : 1) * blocks +
            segment(cellZ)
        );
    }
    if (cellZ < seam || cellZ >= size - seam) {
        return (
            first +
            blocks * blocks +
            (cellZ < seam ? 2 : 3) * blocks +
            segment(cellX)
        );
    }

    return first + segment(cellX) * blocks + segment(cellZ);
}

let mulchCoverPatchWeights: Float64Array | undefined;

/**
 * How much the cover of each raster patch counts: the fourth root of its
 * cells. A thin strip along a tile edge counts nearly as much as a wide
 * patch of the middle, so the seams between tiles stay covered, but not so
 * much that the middle and a tile alone, which shows no seam pieces, go
 * bare.
 */
function getMulchCoverPatchWeights() {
    if (!mulchCoverPatchWeights) {
        const size = mulchCoverRasterSize;
        const blocks = size / mulchCoverPatchSize;
        const cells = new Float64Array(
            mulchCoverRasterColumns.length * blocks * blocks * 2,
        );
        for (
            let cell = 0;
            cell < mulchCoverRasterColumns.length * size * size;
            cell += 1
        ) {
            const patch = getMulchCoverPatch(cell);
            cells[patch] = (cells[patch] ?? 0) + 1;
        }
        mulchCoverPatchWeights = cells.map((count) =>
            Math.sqrt(Math.sqrt(count)),
        );
    }

    return mulchCoverPatchWeights;
}

/**
 * The low tier's pieces of a mulch (`reducedMulchPieceRules`), picked so
 * the bed stays evenly covered. Starting from none, it keeps the piece that
 * adds the most cover for its triangles, until the share is spent. Cover is
 * measured over a bed, with the pieces of the neighbouring tiles that reach
 * over the edges, so the seams between tiles stay covered as well as the
 * middle; it counts more on the barest parts of the bed. Kept pieces keep
 * their shape and colours and the model's order.
 */
export function selectReducedMulchPieces(
    blockName: MulchBlockName,
    pieces: readonly MulchPiece[],
) {
    const { scale, share, underlayTop } = reducedMulchPieceRules[blockName];
    let budget =
        share *
        pieces.reduce(
            (total, piece) => total + getMulchPieceTriangleCount(piece),
            0,
        );
    const kept = new Map<MulchPiece, MulchPiece>();
    const candidates: { piece: MulchPiece; source: MulchPiece }[] = [];
    for (const piece of pieces) {
        if (
            underlayTop !== undefined &&
            getMulchPieceTop(piece) < underlayTop
        ) {
            kept.set(piece, piece);
            budget -= getMulchPieceTriangleCount(piece);
        } else {
            candidates.push({
                piece: enlargeMulchPiece(piece, scale),
                source: piece,
            });
        }
    }

    // Each candidate's cells, grouped by the raster patch they lie in, with
    // a count of the ones still bare; and for each cell, the candidates
    // and patch slots that cover it.
    const patchesByCandidate: number[][] = [];
    const bareByCandidate: number[][] = [];
    const cellsByCandidate: number[][] = [];
    const rasterCells =
        mulchCoverRasterColumns.length * mulchCoverRasterSize ** 2;
    const slotsByCell: [number, number][][] = Array.from(
        { length: rasterCells },
        () => [],
    );
    for (const [candidate, { piece }] of candidates.entries()) {
        const cells = getMulchPieceCoverCells(blockName, piece);
        const patches: number[] = [];
        const bare: number[] = [];
        for (const cell of cells) {
            const patch = getMulchCoverPatch(cell);
            let slot = patches.indexOf(patch);
            if (slot < 0) {
                slot = patches.length;
                patches.push(patch);
                bare.push(0);
            }
            bare[slot] = (bare[slot] ?? 0) + 1;
            slotsByCell[cell]?.push([candidate, slot]);
        }
        patchesByCandidate.push(patches);
        bareByCandidate.push(bare);
        cellsByCandidate.push(cells);
    }
    const covered = new Uint8Array(rasterCells);
    const patchWeights = getMulchCoverPatchWeights();
    const coveredByPatch = new Float64Array(patchWeights.length);
    const taken = candidates.map(() => false);

    for (;;) {
        let best = -1;
        let bestScore = 0;
        for (const [candidate, { piece }] of candidates.entries()) {
            const triangles = getMulchPieceTriangleCount(piece);
            if (taken[candidate] || triangles > budget) {
                continue;
            }

            const patches = patchesByCandidate[candidate] ?? [];
            const bare = bareByCandidate[candidate] ?? [];
            let gain = 0;
            for (const [slot, patch] of patches.entries()) {
                const before = coveredByPatch[patch] ?? 0;
                gain +=
                    (patchWeights[patch] ?? 1) *
                    (Math.sqrt(before + (bare[slot] ?? 0)) - Math.sqrt(before));
            }
            const score = gain / triangles;
            if (best < 0 || score > bestScore) {
                best = candidate;
                bestScore = score;
            }
        }
        const chosen = candidates[best];
        if (!chosen) {
            break;
        }

        taken[best] = true;
        kept.set(chosen.source, chosen.piece);
        budget -= getMulchPieceTriangleCount(chosen.piece);
        for (const cell of cellsByCandidate[best] ?? []) {
            if (covered[cell]) {
                continue;
            }

            covered[cell] = 1;
            const patch = getMulchCoverPatch(cell);
            coveredByPatch[patch] = (coveredByPatch[patch] ?? 0) + 1;
            for (const [candidate, slot] of slotsByCell[cell] ?? []) {
                const bare = bareByCandidate[candidate];
                if (bare) {
                    bare[slot] = (bare[slot] ?? 0) - 1;
                }
            }
        }
    }

    return pieces.flatMap((piece) => {
        const keptPiece = kept.get(piece);
        return keptPiece ? [keptPiece] : [];
    });
}

const reducedMulchPiecesByModel = new WeakMap<BufferGeometry, MulchPiece[]>();

/** The low tier's pieces of a mulch model, read once per model. */
export function readReducedMulchPieces(
    blockName: MulchBlockName,
    model: BufferGeometry,
): MulchPiece[] {
    const cached = reducedMulchPiecesByModel.get(model);
    if (cached) {
        return cached;
    }

    const pieces = selectReducedMulchPieces(blockName, readMulchPieces(model));
    reducedMulchPiecesByModel.set(model, pieces);
    return pieces;
}

type MulchPieceLimits = {
    maxX: number;
    maxZ: number;
    minX: number;
    minZ: number;
    /** How far a piece may hang over an open side or a rounded corner. */
    overhang: number;
};

/**
 * Whether a piece, given as its x, y, z positions, lies on the bed: inside
 * the limit of each side, on the rounded corners of the open sides with
 * the overhang, and off the gap an inner corner leaves.
 */
function mulchPieceFitsPatch(
    positions: readonly number[],
    connections: MulchPatchConnections,
    outerCornerRadius: number,
    { maxX, maxZ, minX, minZ, overhang }: MulchPieceLimits,
) {
    const corners = [
        [1, -1, connections.n, connections.e, connections.ne],
        [1, 1, connections.n, connections.w, connections.nw],
        [-1, -1, connections.s, connections.e, connections.se],
        [-1, 1, connections.s, connections.w, connections.sw],
    ] as const;
    const roundedFrom = isolatedMulchPatchHalfSize - outerCornerRadius;

    for (let offset = 0; offset < positions.length; offset += 3) {
        const x = positions[offset] ?? 0;
        const z = positions[offset + 2] ?? 0;
        if (x > maxX || x < minX || z > maxZ || z < minZ) {
            return false;
        }

        for (const [
            signX,
            signZ,
            xConnection,
            zConnection,
            diagonal,
        ] of corners) {
            if (!xConnection && !zConnection) {
                const cornerX = x * signX - roundedFrom;
                const cornerZ = z * signZ - roundedFrom;
                if (
                    cornerX > 0 &&
                    cornerZ > 0 &&
                    Math.hypot(cornerX, cornerZ) > outerCornerRadius + overhang
                ) {
                    return false;
                }
            } else if (
                xConnection &&
                zConnection &&
                !diagonal &&
                Math.hypot(
                    x - signX * connectedMulchPatchHalfSize,
                    z - signZ * connectedMulchPatchHalfSize,
                ) <
                    mulchPatchInnerCornerRadius - overhang
            ) {
                return false;
            }
        }
    }

    return true;
}

export type MulchPatchPieceLayout = {
    /** The colour of the bed under the pieces, as albedo. */
    bedColor: ColorRepresentation;
    /**
     * How far a piece may hang over an open side, in patch units. A ground
     * tile lets its pieces hang over the bed edge, which is the default. A
     * negative value keeps them on the bed, that far inside its edge.
     */
    overhang?: number;
    pieces: readonly MulchPiece[];
    /**
     * Copies of the layout along x and z, squeezed into the patch. A patch
     * stretched over a long raised bed repeats the layout instead of
     * stretching its pieces.
     */
    repeat?: readonly [number, number];
    /**
     * Size of the pieces against the patch. A small patch, such as one field
     * of a raised bed, shows fewer, larger pieces from the layout's middle.
     */
    scale?: number;
    /** Quarter turns of the pieces on the bed, which stays as it is. */
    turns?: number;
    /**
     * The patch lies between walls, such as the frame of a raised bed. No
     * piece may reach over its joined sides, where there is no mulch
     * neighbour to lie on, only the wall, and pieces keep this far inside
     * them along x and z, in patch units.
     */
    wallInset?: readonly [number, number];
};

export function createMulchPatchGeometry({
    connections,
    layout,
}: {
    connections: MulchPatchConnections;
    /** Without a layout the patch is the plain bed, with no colour of its own. */
    layout?: MulchPatchPieceLayout;
}) {
    const topY = mulchPatchTopY;
    const bottomY = 0;
    const positions: number[] = [];
    const edgeShades: number[] = [];
    const boundsAttributes: number[] = [];
    const exposedEdgeAttributes: number[] = [];
    const innerCornerAttributes: number[] = [];
    const { bounds, outerCornerRadius, perimeter } =
        getMulchPatchPerimeter(connections);
    const exposedEdges = [
        connections.n ? 0 : 1,
        connections.e ? 0 : 1,
        connections.s ? 0 : 1,
        connections.w ? 0 : 1,
    ];
    const innerCorners = [
        connections.n && connections.e && !connections.ne ? 1 : 0,
        connections.n && connections.w && !connections.nw ? 1 : 0,
        connections.s && connections.e && !connections.se ? 1 : 0,
        connections.s && connections.w && !connections.sw ? 1 : 0,
    ];

    function addVertex(point: MulchPatchPoint, y: number, edgeShade: number) {
        positions.push(point.x, y, point.z);
        edgeShades.push(edgeShade);
        boundsAttributes.push(
            bounds.minX,
            bounds.maxX,
            bounds.minZ,
            bounds.maxZ,
        );
        exposedEdgeAttributes.push(...exposedEdges);
        innerCornerAttributes.push(...innerCorners);
    }

    function addTriangle(
        first: MulchPatchPoint,
        firstY: number,
        firstEdgeShade: number,
        second: MulchPatchPoint,
        secondY: number,
        secondEdgeShade: number,
        third: MulchPatchPoint,
        thirdY: number,
        thirdEdgeShade: number,
    ) {
        addVertex(first, firstY, firstEdgeShade);
        addVertex(second, secondY, secondEdgeShade);
        addVertex(third, thirdY, thirdEdgeShade);
    }

    function getTopNormalY(
        first: MulchPatchPoint,
        second: MulchPatchPoint,
        third: MulchPatchPoint,
    ) {
        const abX = second.x - first.x;
        const abZ = second.z - first.z;
        const acX = third.x - first.x;
        const acZ = third.z - first.z;

        return abZ * acX - abX * acZ;
    }

    for (const triangle of ShapeUtils.triangulateShape(
        perimeter.map((point) => new Vector2(point.x, point.z)),
        [],
    )) {
        const firstIndex = triangle[0];
        const secondIndex = triangle[1];
        const thirdIndex = triangle[2];
        const first = firstIndex == null ? undefined : perimeter[firstIndex];
        const second = secondIndex == null ? undefined : perimeter[secondIndex];
        const third = thirdIndex == null ? undefined : perimeter[thirdIndex];

        if (!first || !second || !third) {
            continue;
        }

        if (getTopNormalY(first, second, third) >= 0) {
            addTriangle(first, topY, 0, second, topY, 0, third, topY, 0);
        } else {
            addTriangle(first, topY, 0, third, topY, 0, second, topY, 0);
        }
    }

    for (const [index, current] of perimeter.entries()) {
        const next = perimeter[(index + 1) % perimeter.length];
        if (!next) {
            continue;
        }

        if (
            shouldRenderMulchPatchSide({
                bounds,
                connections,
                current,
                next,
            })
        ) {
            addTriangle(current, topY, 1, next, topY, 1, next, bottomY, 1);
            addTriangle(
                current,
                topY,
                1,
                next,
                bottomY,
                1,
                current,
                bottomY,
                1,
            );
        }
    }

    const geometry = new BufferGeometry();
    if (layout) {
        const bedVertexCount = positions.length / 3;
        const bedColor = new Color(layout.bedColor);
        const colors: number[] = [];
        const indices: number[] = [];
        for (let vertex = 0; vertex < bedVertexCount; vertex += 1) {
            colors.push(bedColor.r, bedColor.g, bedColor.b);
            indices.push(vertex);
        }

        const pieceScale = layout.scale ?? 1;
        const [repeatX, repeatZ] = layout.repeat ?? [1, 1];
        const overhang = layout.overhang ?? mulchPieceOpenOverhang * pieceScale;
        const open = isolatedMulchPatchHalfSize + overhang;
        const seam =
            connectedMulchPatchHalfSize + mulchPieceSeamReach * pieceScale;
        // A copy is `repeat` times as wide in its own units as in the
        // patch's, and so is the wall's inset.
        const wallX = layout.wallInset
            ? connectedMulchPatchHalfSize - layout.wallInset[0] * repeatX
            : seam;
        const wallZ = layout.wallInset
            ? connectedMulchPatchHalfSize - layout.wallInset[1] * repeatZ
            : seam;
        /** The limit of one side of a copy: `inner` joins the next copy. */
        const sideLimit = (inner: boolean, joined: boolean, wall: number) =>
            inner ? seam : joined ? wall : open;
        for (let copyX = 0; copyX < repeatX; copyX += 1) {
            for (let copyZ = 0; copyZ < repeatZ; copyZ += 1) {
                // A copy joins the copies beside it, and is open only where
                // the whole patch is.
                const lastX = copyX === repeatX - 1;
                const lastZ = copyZ === repeatZ - 1;
                const copyConnections = {
                    e: copyZ > 0 || connections.e,
                    n: !lastX || connections.n,
                    ne: !lastX || copyZ > 0 || connections.ne,
                    nw: !lastX || !lastZ || connections.nw,
                    s: copyX > 0 || connections.s,
                    se: copyX > 0 || copyZ > 0 || connections.se,
                    sw: copyX > 0 || !lastZ || connections.sw,
                    w: !lastZ || connections.w,
                };
                const limits = {
                    maxX: sideLimit(!lastX, connections.n, wallX),
                    maxZ: sideLimit(!lastZ, connections.w, wallZ),
                    minX: -sideLimit(copyX > 0, connections.s, wallX),
                    minZ: -sideLimit(copyZ > 0, connections.e, wallZ),
                    overhang,
                };
                // Each copy is turned once more, so no two repeat alike.
                const turns = positiveQuarterTurns(
                    (layout.turns ?? 0) + copyX + copyZ * 2,
                );

                for (const piece of layout.pieces) {
                    const placed: number[] = [];
                    for (
                        let offset = 0;
                        offset < piece.positions.length;
                        offset += 3
                    ) {
                        let x = (piece.positions[offset] ?? 0) * pieceScale;
                        let z = (piece.positions[offset + 2] ?? 0) * pieceScale;
                        for (let turn = 0; turn < turns; turn += 1) {
                            [x, z] = [z, -x];
                        }
                        placed.push(x, piece.positions[offset + 1] ?? 0, z);
                    }
                    if (
                        !mulchPieceFitsPatch(
                            placed,
                            copyConnections,
                            outerCornerRadius,
                            limits,
                        )
                    ) {
                        continue;
                    }

                    const firstVertex = positions.length / 3;
                    for (let offset = 0; offset < placed.length; offset += 3) {
                        positions.push(
                            ((placed[offset] ?? 0) +
                                copyX -
                                (repeatX - 1) / 2) /
                                repeatX,
                            placed[offset + 1] ?? 0,
                            ((placed[offset + 2] ?? 0) +
                                copyZ -
                                (repeatZ - 1) / 2) /
                                repeatZ,
                        );
                        // Pieces take no edge shade from the bed's shader.
                        edgeShades.push(0);
                        boundsAttributes.push(0, 0, 0, 0);
                        exposedEdgeAttributes.push(0, 0, 0, 0);
                        innerCornerAttributes.push(0, 0, 0, 0);
                    }
                    colors.push(...piece.colors);
                    for (const index of piece.indices) {
                        indices.push(firstVertex + index);
                    }
                }
            }
        }

        // Bed vertices stay unshared, so the bed keeps its flat faces while
        // the shared vertices of each piece shade it smooth.
        geometry.setIndex(indices);
        geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
    }
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    geometry.setAttribute(
        'mulchEdge',
        new Float32BufferAttribute(edgeShades, 1),
    );
    geometry.setAttribute(
        'mulchBounds',
        new Float32BufferAttribute(boundsAttributes, 4),
    );
    geometry.setAttribute(
        'mulchExposedEdges',
        new Float32BufferAttribute(exposedEdgeAttributes, 4),
    );
    geometry.setAttribute(
        'mulchInnerCorners',
        new Float32BufferAttribute(innerCornerAttributes, 4),
    );
    geometry.computeVertexNormals();
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();

    return geometry;
}

/** How the pieces lie on a patch; each maps to `MulchPatchPieceLayout`. */
export type MulchPatchPieceOptions = {
    /** How far a piece may hang over an open side. */
    pieceOverhang?: number;
    /** Copies of the piece layout along x and z. */
    pieceRepeat?: readonly [number, number];
    /** Size of the pieces against the patch. */
    pieceScale?: number;
    /** Quarter turns of the pieces on the bed. */
    pieceTurns?: number;
    /** The patch lies between walls, with this inset along x and z. */
    pieceWallInset?: readonly [number, number];
};

/**
 * One mulch patch of a block: the bed for `mask` in the block's bed colour,
 * with the pieces of its model lying on it.
 */
export function createMulchBlockPatchGeometry({
    blockName,
    detail = 'full',
    mask,
    model,
    pieceOverhang,
    pieceRepeat,
    pieceScale,
    pieceTurns,
    pieceWallInset,
}: {
    blockName: MulchBlockName;
    /** Every piece of the model, or the low tier's lighter set. */
    detail?: MulchPieceDetail;
    mask: number;
    model: BufferGeometry;
} & MulchPatchPieceOptions) {
    return createMulchPatchGeometry({
        connections: getMulchPatchConnectionsFromMask(mask),
        layout: {
            bedColor: mulchBedColors[blockName],
            overhang: pieceOverhang,
            pieces:
                detail === 'reduced'
                    ? readReducedMulchPieces(blockName, model)
                    : readMulchPieces(model),
            repeat: pieceRepeat,
            scale: pieceScale,
            turns: pieceTurns,
            wallInset: pieceWallInset,
        },
    });
}
