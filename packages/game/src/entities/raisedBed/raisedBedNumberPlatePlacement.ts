/**
 * Where the number plate of a raised bed hangs: the grey plate with the
 * bed's physical id, as on the real beds at the farm.
 *
 * The plate sits in the upper right corner of the wall that faces the lower
 * right of the screen. On a bed that runs away from the camera that is its
 * short end, on a bed turned a quarter it is the long side. The plate moves
 * with the camera's quarter turns, so the number is readable from every view.
 *
 * Measures are in units of one bed segment (`build_raised_bed` in
 * `assets/scripts/generate-party-core.py`), whose local origin is one unit
 * above its floor: closed end toward -x, side walls toward +z and -z, open
 * toward +x where the next segment joins.
 */

/** Outer face of the planks, from the segment centre. */
const plankFace = 0.48;
/** Inner edge of a corner post, from the segment centre. */
const postInnerEdge = 0.32;
/** Floor of the segment, below its local origin. */
const segmentFloor = -1;
/** Gap between the plate and the corner post beside it. */
const postGap = 0.02;

export const raisedBedNumberPlateHeight = 0.24;
/** Total depth of the plate; the part behind `plankFace` is sunk in the wall. */
export const raisedBedNumberPlateDepth = 0.04;
/** How far the plate stands proud of the planks. */
const plateProud = 0.03;
/** Bottom of the plate above the floor: a strip of wood shows below it and above it, under the wall top (0.3). */
const plateBottom = 0.035;

/** Plate width for a label of one or two, three, and four or more characters. */
const plateWidths = [0.38, 0.38, 0.5, 0.58] as const;

export type RaisedBedNumberPlateFace = 'end' | 'side';

export type RaisedBedNumberPlateTransform = {
    position: [number, number, number];
    rotationY: number;
};

const quarterTurnCos = [1, 0, -1, 0] as const;
const quarterTurnSin = [0, 1, 0, -1] as const;

/**
 * World direction of the wall that faces the lower right of the screen, by
 * camera quarter turn (`worldRotation` in the game state). The camera of
 * quarter turn 0 stands toward -x and -z of the garden.
 */
const frontWallDirections = [
    { x: -1, z: 0 },
    { x: 0, z: 1 },
    { x: 1, z: 0 },
    { x: 0, z: -1 },
] as const;

function normalizeQuarterTurns(quarterTurns: number) {
    const rounded = Number.isFinite(quarterTurns)
        ? Math.round(quarterTurns)
        : 0;
    return ((rounded % 4) + 4) % 4;
}

/** The trimmed label a plate shows, or null when the bed has no physical id. */
export function resolveRaisedBedNumberPlateLabel(
    physicalId: string | null | undefined,
) {
    const label = physicalId?.trim();
    return label ? label : null;
}

export function getRaisedBedNumberPlateWidth(label: string) {
    const index = Math.min(label.length, plateWidths.length) - 1;
    return plateWidths[Math.max(index, 0)] ?? plateWidths[0];
}

/**
 * The wall of a bed segment that carries the plate, or null when the plate
 * hangs on the bed's other segment. `shapeRotation` is the segment's quarter
 * turn (`getRaisedBedFootprintSegments`). For each camera quarter turn
 * exactly one of a bed's two segments carries it: on its short end, or on
 * the half of a long side that ends at that side's right-hand post.
 */
export function resolveRaisedBedNumberPlateFace(
    shapeRotation: number,
    worldRotation: number,
): RaisedBedNumberPlateFace | null {
    const front = frontWallDirections[normalizeQuarterTurns(worldRotation)];
    if (!front) return null;

    const turn = normalizeQuarterTurns(shapeRotation);
    const cos = quarterTurnCos[turn] ?? 1;
    const sin = quarterTurnSin[turn] ?? 0;
    // The segment's closed end looks along its local -x.
    if (-cos === front.x && sin === front.z) return 'end';
    // Seen from outside, the right-hand end of the local -z wall is the
    // segment's own corner post; the +z wall ends at the other segment's.
    if (-sin === front.x && -cos === front.z) return 'side';
    return null;
}

/** Centre and turn of the plate in the space of the segment that carries it. */
export function getRaisedBedNumberPlateTransform(
    face: RaisedBedNumberPlateFace,
    width: number,
): RaisedBedNumberPlateTransform {
    const outward = plankFace + plateProud - raisedBedNumberPlateDepth / 2;
    const along = postInnerEdge - postGap - width / 2;
    const y = segmentFloor + plateBottom + raisedBedNumberPlateHeight / 2;

    if (face === 'end') {
        return { position: [-outward, y, along], rotationY: -Math.PI / 2 };
    }

    return { position: [-along, y, -outward], rotationY: Math.PI };
}
