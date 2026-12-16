import {
    BufferGeometry,
    Color,
    type ColorRepresentation,
    Float32BufferAttribute,
    ShapeUtils,
    Vector2,
} from 'three';
import type { GameQualityProfile } from '../../scene/gameQuality';
import { reducedMulchPieceTable } from './reducedMulchPieceTable';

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

// Only the fine mulch under the loose chips draws this far. Keep the
// layout's original extent so the outer pieces spill onto the ground.
const looseMulchHalfSize = 0.255;

function getMulchPatchPerimeter(
    connections: MulchPatchConnections,
    loose = false,
) {
    const isolatedHalfSize = loose
        ? looseMulchHalfSize
        : isolatedMulchPatchHalfSize;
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
    // Where an L meets a gap, the arc must end exactly where the exposed
    // side of the adjoining patch ends, even after a quarter turn.
    const innerCornerRadius = connectedHalfSize - isolatedHalfSize;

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

    // Split only exposed spans. Their ends still meet the next tile at
    // the same height and inset, whichever way its layout is turned.
    function addSide(end: MulchPatchPoint, joined: boolean) {
        const start = perimeter.at(-1);
        if (loose && !joined && start) {
            const dx = end.x - start.x;
            const dz = end.z - start.z;
            const length = Math.hypot(dx, dz);
            const steps = length > 0.5 ? 7 : 4;
            const phase = start.x * 11 + start.z * 5;
            for (let i = 1; i < steps; i++) {
                const drift = 0.038 * Math.sin(2.5 * i + phase);
                addPoint({
                    x: start.x + (dx * i) / steps + (dz / length) * drift,
                    z: start.z + (dz * i) / steps - (dx / length) * drift,
                });
            }
        }
        addPoint(end);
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
        const segmentCount = loose && radius === outerCornerRadius ? 2 : 5;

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
    addSide({ x: maxX - northEastCorner.radius, z: minZ }, connections.e);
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
    addSide({ x: maxX, z: maxZ - northWestCorner.radius }, connections.n);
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
    addSide({ x: minX + southWestCorner.radius, z: maxZ }, connections.w);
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
    addSide({ x: minX, z: minZ + southEastCorner.radius }, connections.s);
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
 * One of the low tier's picks of a mulch model's pieces (#5926): the place
 * of each kept piece in `readMulchPieces`, in the model's order, and how
 * each piece that grows does (`growMulchPiece`): how many times as large
 * across, and where from along x and z. `selectReducedMulchPieces` makes
 * the picks, and `reducedMulchPieceTable` holds both of each model's
 * (`ReducedMulchPieceSet`).
 */
export type ReducedMulchPieces = {
    grow: Readonly<
        Partial<
            Record<
                number,
                readonly [scale: number, anchorX: number, anchorZ: number]
            >
        >
    >;
    keep: readonly number[];
    /** Pieces in the model the pick was made for. */
    pieceCount: number;
};

/**
 * The piece drawn `scale` times as large across and as high as before,
 * grown away from `anchor`: a point of its footprint, from -1 at its low
 * side to 1 at its high side along x and z, so `[0, 0]` grows it about its
 * middle and `[1, 0]` keeps its high-x side where it was.
 */
export function growMulchPiece(
    piece: MulchPiece,
    scale: number,
    [anchorX, anchorZ]: readonly [number, number] = [0, 0],
): MulchPiece {
    if (scale === 1) {
        return piece;
    }

    const xs = piece.positions.filter((_, offset) => offset % 3 === 0);
    const zs = piece.positions.filter((_, offset) => offset % 3 === 2);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minZ = Math.min(...zs);
    const maxZ = Math.max(...zs);
    const fromX = (minX + maxX) / 2 + ((maxX - minX) / 2) * anchorX;
    const fromZ = (minZ + maxZ) / 2 + ((maxZ - minZ) / 2) * anchorZ;

    return {
        ...piece,
        positions: piece.positions.map((value, offset) => {
            const axis = offset % 3;
            if (axis === 1) {
                return value;
            }

            const from = axis === 0 ? fromX : fromZ;
            return from + (value - from) * scale;
        }),
    };
}

/**
 * Which of the low tier's two picks of a mulch a patch draws. A tile joined
 * on every side, and a whole raised bed, draw the `bed` pick, made to cover
 * the middle of a bed evenly; any other tile draws the `edge` pick, made to
 * keep its ragged edge and to cover a tile alone. One pick cannot do both:
 * a bed's middle and an edge need their pieces in different places.
 */
export type ReducedMulchPieceSet = 'bed' | 'edge';

export function getReducedMulchPieceSet(mask: number): ReducedMulchPieceSet {
    return mask === fullMulchPatchConnectionMask ? 'bed' : 'edge';
}

const reducedMulchPiecesByModel = new WeakMap<
    BufferGeometry,
    Partial<Record<ReducedMulchPieceSet, MulchPiece[]>>
>();

/**
 * The low tier's pieces of a mulch model for a patch with `mask`, as
 * `reducedMulchPieceTable` picks them, read once per model and pick. A
 * model the table was not made for draws every piece; a unit test keeps
 * the table up to date with the models.
 */
export function readReducedMulchPieces(
    blockName: MulchBlockName,
    model: BufferGeometry,
    mask: number,
): MulchPiece[] {
    const set = getReducedMulchPieceSet(mask);
    let cached = reducedMulchPiecesByModel.get(model);
    if (!cached) {
        cached = {};
        reducedMulchPiecesByModel.set(model, cached);
    }
    const read = cached[set];
    if (read) {
        return read;
    }

    const pieces = readMulchPieces(model);
    const pick: ReducedMulchPieces = reducedMulchPieceTable[blockName][set];
    const { grow, keep, pieceCount } = pick;
    const reduced =
        pieces.length === pieceCount
            ? keep.flatMap((index) => {
                  const piece = pieces[index];
                  const [scale = 1, anchorX = 0, anchorZ = 0] =
                      grow[index] ?? [];
                  return piece
                      ? [growMulchPiece(piece, scale, [anchorX, anchorZ])]
                      : [];
              })
            : pieces;
    cached[set] = reduced;
    return reduced;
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
    /** Taper the layer underneath the outer pieces down into the soil. */
    looseEdges?: boolean;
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

/** A piece of a layout where a patch draws it. */
export type LaidMulchPiece = {
    /** The piece's place in the layout's `pieces`. */
    index: number;
    /** x, y, z per vertex, in patch units. */
    positions: number[];
};

/**
 * The pieces a patch with these connections draws, and where: each copy of
 * the layout, turned, keeps the pieces that fit on its part of the bed. A
 * piece left out of one copy may still lie on another.
 */
export function layMulchPatchPieces({
    connections,
    layout,
    outerCornerRadius = getMulchPatchPerimeter(connections).outerCornerRadius,
}: {
    connections: MulchPatchConnections;
    layout: Omit<MulchPatchPieceLayout, 'bedColor'>;
    /** The bed's rounded corners, when the caller has its perimeter. */
    outerCornerRadius?: number;
}) {
    const laid: LaidMulchPiece[] = [];
    const pieceScale = layout.scale ?? 1;
    const [repeatX, repeatZ] = layout.repeat ?? [1, 1];
    const overhang = layout.overhang ?? mulchPieceOpenOverhang * pieceScale;
    const open = isolatedMulchPatchHalfSize + overhang;
    const seam = connectedMulchPatchHalfSize + mulchPieceSeamReach * pieceScale;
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

            for (const [index, piece] of layout.pieces.entries()) {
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

                const positions: number[] = [];
                for (let offset = 0; offset < placed.length; offset += 3) {
                    positions.push(
                        ((placed[offset] ?? 0) + copyX - (repeatX - 1) / 2) /
                            repeatX,
                        placed[offset + 1] ?? 0,
                        ((placed[offset + 2] ?? 0) +
                            copyZ -
                            (repeatZ - 1) / 2) /
                            repeatZ,
                    );
                }
                laid.push({ index, positions });
            }
        }
    }

    return laid;
}

export function createMulchPatchGeometry({
    connections,
    layout,
}: {
    connections: MulchPatchConnections;
    /** Without a layout the patch is the plain bed, with no colour of its own. */
    layout?: MulchPatchPieceLayout;
}) {
    const loose = layout?.looseEdges === true;
    const topY = mulchPatchTopY;
    const bottomY = 0;
    const positions: number[] = [];
    const edgeShades: number[] = [];
    const boundsAttributes: number[] = [];
    const exposedEdgeAttributes: number[] = [];
    const innerCornerAttributes: number[] = [];
    const { bounds, outerCornerRadius, perimeter } = getMulchPatchPerimeter(
        connections,
        loose,
    );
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

    // The lip banks down to the soil. Its ends stay on the seam at ±0.5.
    function foot(point: MulchPatchPoint) {
        if (!loose) return point;
        const flare = (v: number) =>
            v * (1 + 0.78 * (connectedMulchPatchHalfSize - Math.abs(v)));
        return { x: flare(point.x), z: flare(point.z) };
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
            const nextFoot = foot(next);
            addTriangle(current, topY, 1, next, topY, 1, nextFoot, bottomY, 1);
            addTriangle(
                current,
                topY,
                1,
                nextFoot,
                bottomY,
                1,
                foot(current),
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

        for (const laid of layMulchPatchPieces({
            connections,
            layout,
            outerCornerRadius,
        })) {
            const piece = layout.pieces[laid.index];
            if (!piece) {
                continue;
            }

            const firstVertex = positions.length / 3;

            for (let vertex = 0; vertex < laid.positions.length; vertex += 3) {
                const x = laid.positions[vertex] ?? 0;
                const y = laid.positions[vertex + 1] ?? 0;
                const z = laid.positions[vertex + 2] ?? 0;
                // Settle the feet into the soil first. Stalks and the
                // crowns of chips slope less, keeping their thickness.
                const reach = Math.max(
                    connections.n ? 0 : x,
                    connections.s ? 0 : -x,
                    connections.w ? 0 : z,
                    connections.e ? 0 : -z,
                );
                const fall = loose
                    ? Math.min(
                          1,
                          Math.max(0, (reach - looseMulchHalfSize) / 0.11),
                      )
                    : 0;
                const drop = y < topY ? y : 0.012;
                positions.push(x, y - drop * fall, z);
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
            looseEdges: !pieceWallInset,
            overhang: pieceOverhang,
            pieces:
                detail === 'reduced'
                    ? readReducedMulchPieces(blockName, model, mask)
                    : readMulchPieces(model),
            repeat: pieceRepeat,
            scale: pieceScale,
            turns: pieceTurns,
            wallInset: pieceWallInset,
        },
    });
}
