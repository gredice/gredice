import { resolveGroundMulchPatch } from './groundMulchBatches';
import {
    fullMulchPatchConnectionMask,
    getMulchPatchConnectionsFromMask,
    getMulchPatchPieceTurns,
    getReducedMulchPieceSet,
    growMulchPiece,
    layMulchPatchPieces,
    type MulchBlockName,
    type MulchPatchConnections,
    type MulchPatchPieceLayout,
    type MulchPiece,
    mulchPatchConnectionMasks,
    mulchPatchTopY,
    type ReducedMulchPieceSet,
    type ReducedMulchPieces,
    resolveMulchPatchConnectionMask,
} from './mulchPatchGeometry';
import { resolveRaisedBedMulchPieceOptions } from './raisedBedMulchRenderGroups';

/*
 * The low quality tier's mulch (#5926): which pieces of each mulch model it
 * keeps, and how it grows them. The game does not run this:
 * `reducedMulchPieceTable` holds the picks for each model,
 * `scripts/generate-reduced-mulch-pieces.ts` writes it, and a unit test
 * checks that it matches what this picks for the models.
 */

/**
 * How the low tier thins each mulch. Each pick (`ReducedMulchPieceSet`)
 * keeps pieces worth its `share` of the model's triangles, and draws each
 * up to `scale` times as large across, so fewer pieces still cover the bed.
 * Straw keeps its size: a thicker straw reads as a chip of potato. Pieces
 * lower than `underlayTop` lie under the others, as the soft cushions of
 * coir lie under the locks: they are always kept, as they are, and do not
 * count as cover.
 *
 * Wood keeps 14 of its 24 chips in a bed's middle and 16 elsewhere. With
 * 12, parts of a bed's middle keep only about 68% of their cover. The edge
 * pick must keep the ragged edge, the seams between the tiles at a bed's
 * edge and the corners where four of them meet: with 67%, also 16 chips,
 * the ring round an edge tile's middle and a side of a tile alone fall to
 * about 67% and 68%. Coconut's edge pick keeps 73% for the same reason:
 * with 72%, a side of a tile alone keeps 69%, and with 68%, the ragged
 * edge and an edge tile's middle about 77%. Its bed pick keeps 66%: its
 * lock by a tile's rounded corner grows only an eighth, as it must not
 * reach past where medium and high draw it, and with 65%, a ring of a
 * bed's middle keeps 79% of its cover.
 */
export const reducedMulchPieceRules = {
    MulchCoconut: {
        scale: 1.25,
        share: { bed: 0.66, edge: 0.73 },
        underlayTop: 0.04,
    },
    MulchHey: {
        scale: 1,
        share: { bed: 0.55, edge: 0.55 },
        underlayTop: undefined,
    },
    MulchWood: {
        scale: 1.25,
        share: { bed: 0.6, edge: 0.7 },
        underlayTop: undefined,
    },
} satisfies Record<
    MulchBlockName,
    {
        scale: number;
        share: Record<ReducedMulchPieceSet, number>;
        underlayTop: number | undefined;
    }
>;

/**
 * The whole-bed patch of a raised bed, along x and along z, as
 * `getWholeBedMulchPatch` sizes it. A unit test checks these against it.
 */
export const wholeRaisedBedMulchScales = [
    [1.68, 1, 0.78],
    [0.78, 1, 1.68],
] satisfies [number, number, number][];

/** Raster cells along a tile, each about 0.03 of a tile across. */
const coverRasterSize = 32;

/**
 * How far from its middle each ring of a tile in a bed's middle reaches;
 * the last ring reaches out to the tile's edge.
 */
const bedCoverRings = [0.1, 0.2, 0.3, 0.4];

/** How far into a tile, from an open side, its ragged edge is measured. */
const openEdgeDepth = 0.25;

/**
 * The first ring of a tile at a bed's edge that is measured toward each of
 * its joined sides and its corners apart.
 */
const edgeSeamRing = 3;

/** How far from a tile's middle, along both x and z, its corners start. */
const tileCornerReach = 0.3;

/**
 * How far from a corner where four tiles meet the band round it reaches,
 * along x or z: from where the corner's own zone stops, at
 * `tileCornerReach` from the tile's middle, out to here.
 */
const meetingBandReach = 0.35;

/**
 * A tile's sides as its pieces lie, before its turns: n is toward +x, s
 * toward -x, e toward -z and w toward +z, as `MulchPatchConnections` has
 * them.
 */
const layoutSides = [
    ['n', 1, 0],
    ['s', -1, 0],
    ['e', 0, -1],
    ['w', 0, 1],
] as const;

type LayoutSide = (typeof layoutSides)[number][0];

/** How far from its middle a tile alone counts as its middle. */
const aloneMiddleReach = 0.2;

/** How far into a raised bed, from its frame, the strip along it reaches. */
const raisedBedFrameStrip = 0.12;

type GroundTile = readonly [x: number, z: number];

function rectangle(x: number, z: number, width: number, depth: number) {
    return Array.from(
        { length: width * depth },
        (_, index): GroundTile => [
            x + (index % width),
            z + Math.floor(index / width),
        ],
    );
}

/**
 * Ground mulch as players lay it, each shape apart from the others: a large
 * bed, whose middle four by four tiles have every neighbour joined on every
 * side, a bed of three by three, whose middle tile is joined all round,
 * beds of two by two, a tile alone, a row and a strip two tiles wide each
 * way, an L and a ring, whose tiles have inner corners. Neighbouring tiles
 * turn their pieces, so the small beds lie where they start on a different
 * turn.
 */
const sampleGroundShapes: GroundTile[][] = [
    rectangle(0, 0, 8, 8),
    rectangle(0, 10, 3, 3),
    rectangle(5, 10, 2, 2),
    rectangle(12, 12, 2, 2),
    rectangle(16, 10, 2, 2),
    rectangle(21, 12, 2, 2),
    rectangle(10, 0, 1, 1),
    rectangle(10, 3, 4, 1),
    rectangle(16, 0, 1, 4),
    rectangle(14, 6, 6, 2),
    rectangle(22, 5, 2, 6),
    [...rectangle(10, 6, 3, 1), ...rectangle(10, 7, 1, 2)],
    rectangle(19, 0, 3, 3).filter(([x, z]) => x !== 20 || z !== 1),
];

/**
 * A patch as the game builds it, set into the sample garden. Its kind says
 * where its cover is measured: on the tiles in a bed's middle, whose
 * neighbours draw the same pick, on the other tiles of a bed, which only
 * lie beside them, at a bed's edge, on a tile alone and on a raised bed.
 */
type SamplePatch = {
    /** The sides, as its pieces lie, where a tile drawing the bed pick joins. */
    besideBed: readonly LayoutSide[];
    /** The patch's connections as its pieces lie, before its turns. */
    connections: MulchPatchConnections;
    kind: 'alone' | 'bed' | 'bed middle' | 'edge' | `raised bed ${number}`;
    layout: Omit<MulchPatchPieceLayout, 'bedColor' | 'pieces'>;
    /** Whether neighbouring tiles of this mulch turn by quarter turns. */
    quarterTurns: boolean;
    /** The pick the patch draws (`getReducedMulchPieceSet`). */
    set: ReducedMulchPieceSet;
    /** Quarter turns of the patch, as its instance turns it. */
    turns: number;
    /** Where the patch's middle lies, and its size, in tiles. */
    x: number;
    z: number;
    width: number;
    depth: number;
};

function getRaisedBedLayout(scale: [number, number, number]) {
    const { pieceRepeat, pieceScale, pieceTurns, pieceWallInset } =
        resolveRaisedBedMulchPieceOptions({
            mask: fullMulchPatchConnectionMask,
            scale,
        });

    return {
        repeat: pieceRepeat,
        scale: pieceScale,
        turns: pieceTurns,
        wallInset: pieceWallInset,
    } satisfies SamplePatch['layout'];
}

function getSamplePatches(blockName: MulchBlockName) {
    const patches: SamplePatch[] = [];
    const quarterTurns = getMulchPatchPieceTurns(blockName, 1, 0) % 2 === 1;
    for (const tiles of sampleGroundShapes) {
        const targets = tiles.map(([x, z]) => ({
            position: [x, 0, z] as const,
            size: [1, 1] as const,
        }));
        const masks = new Map(
            targets.map((target) => [
                target.position.join(),
                resolveMulchPatchConnectionMask(target, targets),
            ]),
        );
        const isJoinedAllRound = (x: number, z: number) =>
            masks.get([x, 0, z].join()) === fullMulchPatchConnectionMask;
        for (const target of targets) {
            const [x, , z] = target.position;
            const worldMask = masks.get(target.position.join()) ?? 0;
            const { mask, turns } = resolveGroundMulchPatch(
                blockName,
                x,
                z,
                0,
                worldMask,
            );
            const inMiddle = [-1, 0, 1].every((stepX) =>
                [-1, 0, 1].every((stepZ) =>
                    isJoinedAllRound(x + stepX, z + stepZ),
                ),
            );
            const besideBed = layoutSides.flatMap(([side, stepX, stepZ]) => {
                let worldX: number = stepX;
                let worldZ: number = stepZ;
                for (let turn = 0; turn < turns; turn += 1) {
                    [worldX, worldZ] = [worldZ, -worldX];
                }
                return isJoinedAllRound(x + worldX, z + worldZ) ? [side] : [];
            });
            patches.push({
                besideBed,
                connections: getMulchPatchConnectionsFromMask(mask),
                depth: 1,
                kind:
                    tiles.length === 1
                        ? 'alone'
                        : inMiddle
                          ? 'bed middle'
                          : worldMask === fullMulchPatchConnectionMask
                            ? 'bed'
                            : 'edge',
                layout: {},
                quarterTurns,
                set: getReducedMulchPieceSet(mask),
                turns,
                width: 1,
                x,
                z,
            });
        }
    }
    for (const [index, scale] of wholeRaisedBedMulchScales.entries()) {
        const [width, , depth] = scale;
        patches.push({
            besideBed: [],
            connections: getMulchPatchConnectionsFromMask(
                fullMulchPatchConnectionMask,
            ),
            depth,
            kind: `raised bed ${index}`,
            layout: getRaisedBedLayout(scale),
            quarterTurns,
            set: getReducedMulchPieceSet(fullMulchPatchConnectionMask),
            turns: 0,
            width,
            x: 25 + index * 3,
            z: 1,
        });
    }

    return patches;
}

/**
 * The part of a tile in a bed's middle a point lies in, away from its
 * corners (`getCoverZoneName` measures those). Neighbouring tiles turn
 * their pieces, so what repeats on every tile of a bed is what the layout
 * shows in the same place under each of those turns: a ring around the
 * tile's middle, and in the outer rings, the parts toward the tile's sides
 * and toward its corners. Chips and coir turn by quarter turns, so all four
 * sides count as one part; straw turns by half turns, so only opposite
 * sides do.
 */
function getBedCoverPart(x: number, z: number, quarterTurns: boolean) {
    const ring = getCoverRing(Math.max(Math.abs(x), Math.abs(z)));
    if (ring === 0) {
        return 'ring 0';
    }
    const turn = quarterTurns ? Math.PI / 2 : Math.PI;
    const angle = (Math.atan2(z, x) + 2 * Math.PI) % turn;
    const eighth = Math.round(angle / (Math.PI / 4)) % (quarterTurns ? 2 : 4);
    const parts = ['side', 'corner', 'other side', 'other corner'];

    return `ring ${ring} toward ${parts[eighth]}`;
}

/**
 * The zone of the sample garden a point of a patch counts in, at `x`, `z`
 * from the patch's middle, or none. Each zone holds what must not go bare
 * on its own, measured over every patch of its kind:
 * - in a bed's middle, each corner of the layout, where four tiles meet,
 *   and the band round it out to `meetingBandReach`, each corner apart;
 *   elsewhere, the parts of a tile that repeat on every tile
 *   (`getBedCoverPart`), out to where it meets its neighbours, whose
 *   pieces reach over. Of the four tiles round a corner, three show the
 *   same corner of their layout there and the fourth the opposite one, so
 *   one corner of the layout left bare leaves every corner of a bed on
 *   that turn bare, in diagonal lanes; pooled with the other corners, it
 *   would not show;
 * - on a raised bed, the strip along each side of its frame, and the rest;
 * - on a tile at a bed's edge, the ragged edge along each open side of the
 *   layout and the inner corners; the band round each corner of the
 *   layout where four tiles meet, as in a bed's middle; rings from the
 *   middle out; and in the outer rings, each joined side and each corner
 *   of the layout on its own. Corners and their bands count by how many
 *   tiles across them draw the bed pick, and sides by what lies across
 *   them (a tile drawing either pick) and how many sides beside them are
 *   open. Edge tiles side by side meet there, so a bare strip would frame
 *   each tile of a narrow bed or a bed's border, and a bare corner would
 *   leave a bare spot in the middle of a bed of two by two;
 * - on a tile alone, its middle and each side of the layout.
 */
function getCoverZoneName(patch: SamplePatch, x: number, z: number) {
    if (patch.kind === 'bed') {
        return undefined;
    }
    if (patch.kind.startsWith('raised bed')) {
        const sides = [
            ['+x', patch.width / 2 - x],
            ['-x', patch.width / 2 + x],
            ['+z', patch.depth / 2 - z],
            ['-z', patch.depth / 2 + z],
        ] as const;
        const [side, fromFrame] = sides.reduce((nearest, next) =>
            next[1] < nearest[1] ? next : nearest,
        );
        return fromFrame < raisedBedFrameStrip
            ? `${patch.kind}: frame ${side}`
            : `${patch.kind}: middle`;
    }

    // The point where the patch's pieces put it, before the patch is turned.
    let layoutX = x;
    let layoutZ = z;
    for (let turn = 0; turn < patch.turns; turn += 1) {
        [layoutX, layoutZ] = [-layoutZ, layoutX];
    }
    // The corner of the layout nearest the point, and how far the point
    // lies from it along x or z, whichever is further.
    const sideX: 'n' | 's' = layoutX > 0 ? 'n' : 's';
    const sideZ: 'e' | 'w' = layoutZ > 0 ? 'w' : 'e';
    const corner = `${sideX}${sideZ}` as const;
    const fromCorner = 0.5 - Math.min(Math.abs(layoutX), Math.abs(layoutZ));
    const roundCorner =
        fromCorner >= 0.5 - tileCornerReach && fromCorner < meetingBandReach;
    if (patch.kind === 'bed middle') {
        if (fromCorner < meetingBandReach) {
            return `bed middle: ${roundCorner ? 'round corner' : 'corner'} ${corner}`;
        }
        return `bed middle: ${getBedCoverPart(x, z, patch.quarterTurns)}`;
    }
    const fromMiddle = Math.max(Math.abs(layoutX), Math.abs(layoutZ));
    const sides = [
        ['n', patch.connections.n, 0.5 - layoutX],
        ['s', patch.connections.s, 0.5 + layoutX],
        ['e', patch.connections.e, 0.5 + layoutZ],
        ['w', patch.connections.w, 0.5 - layoutZ],
    ] as const;
    if (patch.kind === 'alone') {
        if (fromMiddle < aloneMiddleReach) {
            return 'alone: middle';
        }
        const [side] = sides.reduce((nearest, next) =>
            next[2] < nearest[2] ? next : nearest,
        );
        return `alone: side ${side}`;
    }

    const open = sides.filter(([, joined]) => !joined);
    if (open.length > 0) {
        const [side, , fromSide] = open.reduce((nearest, next) =>
            next[2] < nearest[2] ? next : nearest,
        );
        if (fromSide < openEdgeDepth) {
            return `edge: ragged ${side}`;
        }
    }
    const { e, n, ne, nw, s, se, sw, w } = patch.connections;
    const innerCorners = [
        [n && e && !ne, 0.5, -0.5],
        [n && w && !nw, 0.5, 0.5],
        [s && e && !se, -0.5, -0.5],
        [s && w && !sw, -0.5, 0.5],
    ] as const;
    if (
        innerCorners.some(
            ([inner, cornerX, cornerZ]) =>
                inner &&
                Math.hypot(layoutX - cornerX, layoutZ - cornerZ) <
                    openEdgeDepth,
        )
    ) {
        return 'edge: inner corner';
    }

    const bedAcross = [sideX, sideZ].filter((other) =>
        patch.besideBed.includes(other),
    ).length;
    if (
        roundCorner &&
        patch.connections[sideX] &&
        patch.connections[sideZ] &&
        patch.connections[corner]
    ) {
        return `edge: round corner ${corner}, ${bedAcross} bed across`;
    }
    const ring = getCoverRing(fromMiddle);
    if (ring < edgeSeamRing) {
        return `edge: ring ${ring}`;
    }
    if (Math.min(Math.abs(layoutX), Math.abs(layoutZ)) >= tileCornerReach) {
        return `edge: corner ${corner}, ${bedAcross} bed across`;
    }
    if (ring < bedCoverRings.length) {
        return `edge: ring ${ring} toward ${Math.abs(layoutX) > Math.abs(layoutZ) ? sideX : sideZ}`;
    }

    // Toward a joined side, out to the seam: open sides are ragged above.
    // What lies across the seam, and how many of the sides beside it are
    // open, set how the pieces of both tiles meet there.
    const side = Math.abs(layoutX) > Math.abs(layoutZ) ? sideX : sideZ;
    const across = patch.besideBed.includes(side) ? 'bed' : 'edge';
    const besideOpen = (
        side === 'n' || side === 's'
            ? (['e', 'w'] as const)
            : (['n', 's'] as const)
    ).filter((other) => !patch.connections[other]).length;

    return `edge: ring ${ring} toward ${side}, ${across} across, ${besideOpen} open beside`;
}

/** The ring of a tile a point lies in, from its middle out to its edge. */
function getCoverRing(fromMiddle: number) {
    const ring = bedCoverRings.findIndex((reach) => fromMiddle < reach);
    return ring < 0 ? bedCoverRings.length : ring;
}

/**
 * The sample garden's raster: x and z in tiles from its corner. Each cell
 * whose middle lies on a patch counts in that patch's zone, if it has one.
 */
function getCoverRaster(patches: readonly SamplePatch[]) {
    let minX = 0;
    let maxX = 0;
    let minZ = 0;
    let maxZ = 0;
    for (const { depth, width, x, z } of patches) {
        minX = Math.min(minX, x - width / 2);
        maxX = Math.max(maxX, x + width / 2);
        minZ = Math.min(minZ, z - depth / 2);
        maxZ = Math.max(maxZ, z + depth / 2);
    }
    const margin = 1;
    const originX = minX - margin;
    const originZ = minZ - margin;
    const columns = Math.ceil((maxX - originX + margin) * coverRasterSize);
    const rows = Math.ceil((maxZ - originZ + margin) * coverRasterSize);

    const zoneByCell = new Int32Array(columns * rows).fill(-1);
    const zoneIds = new Map<string, number>();
    for (const patch of patches) {
        const fromColumn = Math.ceil(
            (patch.x - patch.width / 2 - originX) * coverRasterSize - 0.5,
        );
        const toColumn = Math.floor(
            (patch.x + patch.width / 2 - originX) * coverRasterSize - 0.5,
        );
        const fromRow = Math.ceil(
            (patch.z - patch.depth / 2 - originZ) * coverRasterSize - 0.5,
        );
        const toRow = Math.floor(
            (patch.z + patch.depth / 2 - originZ) * coverRasterSize - 0.5,
        );
        for (let column = fromColumn; column <= toColumn; column += 1) {
            const x = (column + 0.5) / coverRasterSize + originX - patch.x;
            for (let row = fromRow; row <= toRow; row += 1) {
                const z = (row + 0.5) / coverRasterSize + originZ - patch.z;
                const name = getCoverZoneName(patch, x, z);
                if (name === undefined) {
                    continue;
                }
                let zone = zoneIds.get(name);
                if (zone === undefined) {
                    zone = zoneIds.size;
                    zoneIds.set(name, zone);
                }
                zoneByCell[row * columns + column] = zone;
            }
        }
    }

    return {
        columns,
        originX,
        originZ,
        rows,
        zoneByCell,
        zoneNames: [...zoneIds.keys()],
    };
}

type CoverRaster = ReturnType<typeof getCoverRaster>;

/**
 * Adds to `cells` every raster cell where a piece shows, seen from above,
 * where a patch lays it: where it lies over the bed's top. A piece starts
 * in the bed, so its foot hides in it.
 */
function rasterizeLaidPiece(
    raster: CoverRaster,
    patch: SamplePatch,
    piece: MulchPiece,
    positions: readonly number[],
    cells: Set<number>,
) {
    const world: number[] = [];
    for (let offset = 0; offset < positions.length; offset += 3) {
        let x = (positions[offset] ?? 0) * patch.width;
        let z = (positions[offset + 2] ?? 0) * patch.depth;
        for (let turn = 0; turn < patch.turns; turn += 1) {
            [x, z] = [z, -x];
        }
        world.push(
            (x + patch.x - raster.originX) * coverRasterSize,
            positions[offset + 1] ?? 0,
            (z + patch.z - raster.originZ) * coverRasterSize,
        );
    }

    for (let offset = 0; offset + 2 < piece.indices.length; offset += 3) {
        const [a = 0, b = 0, c = 0] = [0, 1, 2].map(
            (corner) => (piece.indices[offset + corner] ?? 0) * 3,
        );
        const ax = world[a] ?? 0;
        const ay = world[a + 1] ?? 0;
        const az = world[a + 2] ?? 0;
        const bx = world[b] ?? 0;
        const by = world[b + 1] ?? 0;
        const bz = world[b + 2] ?? 0;
        const cx = world[c] ?? 0;
        const cy = world[c + 1] ?? 0;
        const cz = world[c + 2] ?? 0;
        const area = (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
        if (Math.abs(area) < 1e-9) {
            continue;
        }

        /** Twice the area of a corner's opposite triangle, signed. */
        const weight = (
            x: number,
            z: number,
            x0: number,
            z0: number,
            x1: number,
            z1: number,
        ) => (x1 - x0) * (z - z0) - (z1 - z0) * (x - x0);
        const fromColumn = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5));
        const toColumn = Math.min(
            raster.columns - 1,
            Math.floor(Math.max(ax, bx, cx) - 0.5),
        );
        const fromRow = Math.max(0, Math.ceil(Math.min(az, bz, cz) - 0.5));
        const toRow = Math.min(
            raster.rows - 1,
            Math.floor(Math.max(az, bz, cz) - 0.5),
        );
        for (let column = fromColumn; column <= toColumn; column += 1) {
            const x = column + 0.5;
            for (let row = fromRow; row <= toRow; row += 1) {
                const z = row + 0.5;
                const toC = weight(x, z, ax, az, bx, bz) / area;
                const toA = weight(x, z, bx, bz, cx, cz) / area;
                const toB = weight(x, z, cx, cz, ax, az) / area;
                if (
                    toA >= 0 &&
                    toB >= 0 &&
                    toC >= 0 &&
                    toA * ay + toB * by + toC * cy > mulchPatchTopY
                ) {
                    cells.add(row * raster.columns + column);
                }
            }
        }
    }
}

/** The raster cells with a zone where `patches` draw `pieces`. */
function getCoverCells(
    raster: CoverRaster,
    patches: readonly SamplePatch[],
    pieces: readonly MulchPiece[],
) {
    const cells = new Set<number>();
    for (const patch of patches) {
        for (const laid of layMulchPatchPieces({
            connections: patch.connections,
            layout: { ...patch.layout, pieces },
        })) {
            const piece = pieces[laid.index];
            if (piece) {
                rasterizeLaidPiece(raster, patch, piece, laid.positions, cells);
            }
        }
    }

    return [...cells].filter((cell) => (raster.zoneByCell[cell] ?? -1) >= 0);
}

/**
 * Every patch a ground tile or a whole raised bed can be: each connection
 * mask, as the game builds a ground tile with its pieces unturned, and the
 * whole bed both ways.
 */
const fitPatches = [
    ...mulchPatchConnectionMasks.map((mask) => ({
        connections: getMulchPatchConnectionsFromMask(mask),
        layout: {},
    })),
    ...wholeRaisedBedMulchScales.map((scale) => ({
        connections: getMulchPatchConnectionsFromMask(
            fullMulchPatchConnectionMask,
        ),
        layout: getRaisedBedLayout(scale),
    })),
];

function countLaidPieces(piece: MulchPiece, patch: (typeof fitPatches)[0]) {
    return layMulchPatchPieces({
        connections: patch.connections,
        layout: { ...patch.layout, pieces: [piece] },
    }).length;
}

/**
 * Where a piece may grow from: its middle, a side or a corner of its
 * footprint. A piece at a tile's edge grows from its outer side, inward.
 */
const growthAnchors = [
    [0, 0],
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
] satisfies [number, number][];

/**
 * How a piece grows on the low tier, up to `scale` times as large across:
 * from the anchor (`growthAnchors`) that lets it grow the most while every
 * patch draws it exactly as often as it draws the piece at its own size, at
 * every size up to that one. The full fit test of `layMulchPatchPieces`
 * decides, so a larger piece keeps to its tile's edges, rounded and inner
 * corners and a raised bed's frame, and is drawn on no patch that leaves it
 * out on medium and high: the ragged edge works as on the other tiers.
 * Sizes go in hundredths; the first anchor wins a tie.
 */
export function getReducedMulchPieceGrowth(piece: MulchPiece, scale: number) {
    const drawn = fitPatches.map((patch) => countLaidPieces(piece, patch));
    const fits = (hundredths: number, anchor: [number, number]) => {
        const grown = growMulchPiece(piece, hundredths / 100, anchor);
        return fitPatches.every(
            (patch, index) => countLaidPieces(grown, patch) === drawn[index],
        );
    };

    const largest = Math.floor(scale * 100 + 0.000_001);
    let best: { anchor: [number, number]; scale: number } = {
        anchor: [0, 0],
        scale: 1,
    };
    for (const anchor of growthAnchors) {
        let hundredths = 100;
        while (hundredths < largest && fits(hundredths + 1, anchor)) {
            hundredths += 1;
        }
        if (hundredths / 100 > best.scale) {
            best = { anchor, scale: hundredths / 100 };
        }
        if (hundredths === largest) {
            break;
        }
    }

    return best;
}

/** Whether a piece's footprint covers the middle of its tile. */
function liesOverTileMiddle(piece: MulchPiece) {
    const xs = piece.positions.filter((_, offset) => offset % 3 === 0);
    const zs = piece.positions.filter((_, offset) => offset % 3 === 2);
    return (
        Math.min(...xs) < 0 &&
        Math.max(...xs) > 0 &&
        Math.min(...zs) < 0 &&
        Math.max(...zs) > 0
    );
}

function getMulchPieceTriangleCount(piece: MulchPiece) {
    return piece.indices.length / 3;
}

function isMulchPieceUnderlay(blockName: MulchBlockName, piece: MulchPiece) {
    const { underlayTop } = reducedMulchPieceRules[blockName];
    if (underlayTop === undefined) {
        return false;
    }

    let top = 0;
    for (let offset = 1; offset < piece.positions.length; offset += 3) {
        top = Math.max(top, piece.positions[offset] ?? 0);
    }
    return top < underlayTop;
}

/** The kept pieces of a pick, grown as it grows them. */
function getPickedMulchPieces(
    pieces: readonly MulchPiece[],
    pick: ReducedMulchPieces,
) {
    return pick.keep.flatMap((index) => {
        const piece = pieces[index];
        const [scale = 1, anchorX = 0, anchorZ = 0] = pick.grow[index] ?? [];
        return piece ? [growMulchPiece(piece, scale, [anchorX, anchorZ])] : [];
    });
}

/**
 * How steeply a zone's cover loses worth in the edge pick
 * (`getCoverWorth`): a zone costs e times as much for every thirtieth of
 * its cover it loses.
 */
const edgeCoverWorthSteepness = 30;

/**
 * What a zone's cover is worth, from the share it keeps of its cover on
 * medium and high: steeply less as that share falls, so the pick spends on
 * the barest zone first and no zone goes bare to cover another better.
 *
 * The edge pick measures each side and corner of a tile apart, by what
 * lies across and beside it, so it weighs about twice as many zones as the
 * bed pick. Its worth falls faster, so the many zones that keep most of
 * their cover cannot outweigh one going bare: a zone at 70% weighs as much
 * as twenty at 80%.
 */
function getCoverWorth(kept: number, full: number, set: ReducedMulchPieceSet) {
    const share = Math.min(1, kept / full);
    if (set === 'edge') {
        return -Math.exp(edgeCoverWorthSteepness * (1 - share));
    }
    const padded = 0.05 + share;
    return -1 / (padded * padded * padded * padded);
}

/** Models with no more candidates than this also try trading two for two. */
const pairSwapCandidateLimit = 40;

/**
 * One pick of a mulch's pieces (`selectReducedMulchPieces`), for the
 * patches that draw `set`. Patches that draw the other pick lie beside
 * them, drawing `beside`, so the pieces they reach over with count.
 */
function selectReducedMulchPieceSet({
    beside,
    blockName,
    candidates: allCandidates,
    patches,
    pieces,
    raster,
    set,
}: {
    beside: readonly MulchPiece[];
    blockName: MulchBlockName;
    candidates: readonly {
        anchor: readonly [number, number];
        grown: MulchPiece;
        index: number;
        scale: number;
    }[];
    patches: readonly SamplePatch[];
    pieces: readonly MulchPiece[];
    raster: CoverRaster;
    set: ReducedMulchPieceSet;
}): ReducedMulchPieces {
    const share = reducedMulchPieceRules[blockName].share[set];
    const zoneCount = raster.zoneNames.length;
    const ownPatches = patches.filter((patch) => patch.set === set);
    // Only the zones of the patches that draw this pick count.
    const ownKinds = new Set<string>(ownPatches.map(({ kind }) => kind));
    const ownZones = raster.zoneNames.map((name) =>
        ownKinds.has(name.slice(0, name.indexOf(':'))),
    );

    // The cover of each zone on medium and high, from every piece but the
    // underlay.
    const full = new Float64Array(zoneCount);
    for (const cell of getCoverCells(
        raster,
        patches,
        pieces.filter((piece) => !isMulchPieceUnderlay(blockName, piece)),
    )) {
        const zone = raster.zoneByCell[cell] ?? -1;
        full[zone] = (full[zone] ?? 0) + 1;
    }

    // A zone no piece covers on medium and high, such as a corner the
    // pieces leave out, has nothing to keep.
    const counts = ownZones.map((own, zone) => own && (full[zone] ?? 0) > 0);

    const kept = new Set<number>();
    let budget =
        share *
        pieces.reduce(
            (total, piece) => total + getMulchPieceTriangleCount(piece),
            0,
        );
    for (const [index, piece] of pieces.entries()) {
        if (isMulchPieceUnderlay(blockName, piece)) {
            kept.add(index);
            budget -= getMulchPieceTriangleCount(piece);
        }
    }
    const candidates = allCandidates.map((candidate) => {
        const piece = pieces[candidate.index];
        return {
            ...candidate,
            cells: getCoverCells(raster, ownPatches, [candidate.grown]),
            // Each piece of a mulch model has a single colour.
            tone: piece?.colors.slice(0, 3).join() ?? '',
            triangles: piece ? getMulchPieceTriangleCount(piece) : 0,
        };
    });

    // Each tone may spend its share of the budget, give or take half of its
    // largest piece.
    const candidateTriangles = candidates.reduce(
        (total, { triangles }) => total + triangles,
        0,
    );
    const toneLimits = new Map<string, number>();
    for (const { tone } of candidates) {
        const group = candidates.filter((other) => other.tone === tone);
        toneLimits.set(
            tone,
            (budget *
                group.reduce((total, { triangles }) => total + triangles, 0)) /
                candidateTriangles +
                Math.max(...group.map(({ triangles }) => triangles)) / 2,
        );
    }

    // How many kept pieces cover each cell, and how many cells each zone
    // keeps covered, starting from the pieces the other patches reach over
    // with.
    const coverCount = new Uint16Array(raster.columns * raster.rows);
    const keptByZone = new Float64Array(zoneCount);
    for (const cell of getCoverCells(
        raster,
        patches.filter((patch) => patch.set !== set),
        beside,
    )) {
        coverCount[cell] = 1;
        const zone = raster.zoneByCell[cell] ?? -1;
        keptByZone[zone] = (keptByZone[zone] ?? 0) + 1;
    }
    const zoneBefore = new Map<number, number>();
    const change = (slot: number, step: 1 | -1) => {
        for (const cell of candidates[slot]?.cells ?? []) {
            const count = coverCount[cell] ?? 0;
            coverCount[cell] = count + step;
            if (step > 0 ? count === 0 : count === 1) {
                const zone = raster.zoneByCell[cell] ?? -1;
                if (!zoneBefore.has(zone)) {
                    zoneBefore.set(zone, keptByZone[zone] ?? 0);
                }
                keptByZone[zone] = (keptByZone[zone] ?? 0) + step;
            }
        }
    };
    /** What a trade of kept pieces is worth, and undoes it. */
    const tryTrade = (out: readonly number[], into: readonly number[]) => {
        for (const slot of out) change(slot, -1);
        for (const slot of into) change(slot, 1);
        let worth = 0;
        for (const [zone, before] of zoneBefore) {
            if (counts[zone]) {
                const target = full[zone] ?? 0;
                worth +=
                    getCoverWorth(keptByZone[zone] ?? 0, target, set) -
                    getCoverWorth(before, target, set);
            }
        }
        for (const slot of into) change(slot, -1);
        for (const slot of out) change(slot, 1);
        zoneBefore.clear();
        return worth;
    };

    const taken = candidates.map(() => false);
    const fits = (out: readonly number[], into: readonly number[]) => {
        let total = 0;
        const tones = new Map<string, number>();
        for (const [slot, candidate] of candidates.entries()) {
            if (!into.includes(slot) && (!taken[slot] || out.includes(slot))) {
                continue;
            }
            total += candidate.triangles;
            tones.set(
                candidate.tone,
                (tones.get(candidate.tone) ?? 0) + candidate.triangles,
            );
        }
        return (
            total <= budget &&
            [...tones].every(
                ([tone, triangles]) => triangles <= (toneLimits.get(tone) ?? 0),
            )
        );
    };
    const commit = (out: readonly number[], into: readonly number[]) => {
        for (const slot of out) {
            change(slot, -1);
            taken[slot] = false;
        }
        for (const slot of into) {
            change(slot, 1);
            taken[slot] = true;
        }
        zoneBefore.clear();
    };

    // Starting from none, keep the piece that adds the most for its
    // triangles. A piece adds less as others are kept, so its last measured
    // gain bounds its next, and only the best piece needs measuring again.
    const bounds = candidates.map((_, slot) => tryTrade([], [slot]));
    for (;;) {
        let best = -1;
        let bestScore = 0;
        let runnerUpScore = Number.NEGATIVE_INFINITY;
        for (const [slot, candidate] of candidates.entries()) {
            if (taken[slot] || !fits([], [slot])) {
                continue;
            }
            const score = (bounds[slot] ?? 0) / candidate.triangles;
            if (best < 0 || score > bestScore) {
                runnerUpScore = best < 0 ? runnerUpScore : bestScore;
                best = slot;
                bestScore = score;
            } else if (score > runnerUpScore) {
                runnerUpScore = score;
            }
        }
        const chosen = candidates[best];
        if (!chosen) {
            break;
        }

        const gain = tryTrade([], [best]);
        if (gain !== bounds[best]) {
            bounds[best] = gain;
            if (gain / chosen.triangles < runnerUpScore) {
                continue;
            }
        }
        commit([], [best]);
    }

    // Then trade a kept piece for a left-out one, or two for two on a model
    // of few pieces, while the best trade helps.
    for (;;) {
        const keptSlots = candidates.flatMap((_, slot) =>
            taken[slot] ? [slot] : [],
        );
        const leftSlots = candidates.flatMap((_, slot) =>
            taken[slot] ? [] : [slot],
        );
        let best: [number[], number[]] | undefined;
        let bestWorth = 1e-9;
        const consider = (out: number[], into: number[]) => {
            if (!fits(out, into)) {
                return;
            }
            const worth = tryTrade(out, into);
            if (worth > bestWorth) {
                best = [out, into];
                bestWorth = worth;
            }
        };
        for (const out of keptSlots) {
            for (const into of leftSlots) {
                consider([out], [into]);
            }
        }
        if (!best && candidates.length <= pairSwapCandidateLimit) {
            for (const [first, out] of keptSlots.entries()) {
                for (const otherOut of keptSlots.slice(first + 1)) {
                    for (const [second, into] of leftSlots.entries()) {
                        for (const otherInto of leftSlots.slice(second + 1)) {
                            consider([out, otherOut], [into, otherInto]);
                        }
                    }
                }
            }
        }
        if (!best) {
            break;
        }
        commit(...best);
    }

    const grow: Partial<Record<number, [number, number, number]>> = {};
    for (const [slot, candidate] of candidates.entries()) {
        if (taken[slot]) {
            kept.add(candidate.index);
            if (candidate.scale !== 1) {
                grow[candidate.index] = [candidate.scale, ...candidate.anchor];
            }
        }
    }

    return {
        grow,
        keep: [...kept].sort((left, right) => left - right),
        pieceCount: pieces.length,
    };
}

/**
 * The low tier's pieces of a mulch (`reducedMulchPieceRules`): one pick for
 * the middle of a bed and a whole raised bed, and one for tiles with an
 * open side or an inner corner (`getReducedMulchPieceSet`).
 *
 * Each pick is measured on a sample garden that lays the pieces as the game
 * does (`sampleGroundShapes` and both whole raised beds), by the cover that
 * shows above the bed. Each zone of the garden (`getCoverZoneName`) should
 * keep as much as it can of its cover on medium and high, and the barest
 * zone counts the most, so no part of a tile goes bare on every tile of a
 * bed, no edge loses its ragged pieces and no raised bed pulls back from
 * its frame. Starting from none, a pick keeps the piece that adds the most
 * for its triangles; then it trades kept pieces for left-out ones while
 * that helps. Each tone spends about its share of the triangles, so the
 * mulch keeps its colour.
 *
 * The bed's pick comes first: the edge tiles of a bed lie beside tiles
 * that draw it. The two picks share most pieces, but not all, so a tile's
 * pieces change when it becomes joined on every side.
 */
export function selectReducedMulchPieces(
    blockName: MulchBlockName,
    pieces: readonly MulchPiece[],
): Record<ReducedMulchPieceSet, ReducedMulchPieces> {
    const { scale } = reducedMulchPieceRules[blockName];
    const patches = getSamplePatches(blockName);
    const raster = getCoverRaster(patches);
    const candidates = pieces.flatMap((piece, index) => {
        if (isMulchPieceUnderlay(blockName, piece)) {
            return [];
        }
        const growth =
            scale === 1 || liesOverTileMiddle(piece)
                ? { anchor: [0, 0] as const, scale: 1 }
                : getReducedMulchPieceGrowth(piece, scale);
        return [
            {
                anchor: growth.anchor,
                grown: growMulchPiece(piece, growth.scale, growth.anchor),
                index,
                scale: growth.scale,
            },
        ];
    });
    const select = (set: ReducedMulchPieceSet, beside: MulchPiece[]) =>
        selectReducedMulchPieceSet({
            beside,
            blockName,
            candidates,
            patches,
            pieces,
            raster,
            set,
        });

    const bed = select('bed', []);
    // The tiles beside that draw the bed pick reach over with its pieces,
    // but not with its underlay, which is not cover.
    const bedCover = getPickedMulchPieces(pieces, bed).filter(
        (piece) => !isMulchPieceUnderlay(blockName, piece),
    );
    return { bed, edge: select('edge', bedCover) };
}

/**
 * The share of its cover on medium and high that each zone of the sample
 * garden keeps with `picks`, by zone name: what the picks are measured by.
 */
export function measureReducedMulchCover(
    blockName: MulchBlockName,
    pieces: readonly MulchPiece[],
    picks: Record<ReducedMulchPieceSet, ReducedMulchPieces>,
) {
    const patches = getSamplePatches(blockName);
    const raster = getCoverRaster(patches);
    const cover = (
        drawn: (patch: SamplePatch) => readonly MulchPiece[],
    ): Float64Array => {
        const byZone = new Float64Array(raster.zoneNames.length);
        const cells = new Set<number>();
        for (const patch of patches) {
            for (const cell of getCoverCells(raster, [patch], drawn(patch))) {
                cells.add(cell);
            }
        }
        for (const cell of cells) {
            const zone = raster.zoneByCell[cell] ?? -1;
            byZone[zone] = (byZone[zone] ?? 0) + 1;
        }
        return byZone;
    };
    const isCover = (piece: MulchPiece) =>
        !isMulchPieceUnderlay(blockName, piece);
    const fullPieces = pieces.filter(isCover);
    const reducedPieces = {
        bed: getPickedMulchPieces(pieces, picks.bed).filter(isCover),
        edge: getPickedMulchPieces(pieces, picks.edge).filter(isCover),
    };
    const full = cover(() => fullPieces);
    const reduced = cover((patch) => reducedPieces[patch.set]);

    return new Map(
        raster.zoneNames.map((name, zone) => [
            name,
            (reduced[zone] ?? 0) / (full[zone] ?? 1),
        ]),
    );
}
