/**
 * Where the number plate of a raised bed hangs: the grey plate with the
 * bed's physical id, as on the real beds at the farm.
 *
 * Garden uses the wall facing the lower right of the screen. Farm layouts
 * use the short end facing the camera, on either side of the screen.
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
export type RaisedBedNumberPlatePlacement = 'lower-right' | 'short-end';

export type RaisedBedNumberPlateTransform = {
    position: [number, number, number];
    rotationY: number;
};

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
 * Each bed has two segments facing opposite ways. Relative to the camera,
 * the closed end at turn 0 faces lower right and turn 3 faces lower left.
 * Only one of the two ends faces the camera, even after a quarter turn.
 */
export function resolveRaisedBedNumberPlateFace(
    shapeRotation: number,
    worldRotation: number,
    placement: RaisedBedNumberPlatePlacement = 'lower-right',
): RaisedBedNumberPlateFace | null {
    const turn =
        (normalizeQuarterTurns(shapeRotation) -
            normalizeQuarterTurns(worldRotation) +
            4) %
        4;
    if (turn === 0) return 'end';
    if (placement === 'short-end') return turn === 3 ? 'end' : null;
    // At turn 1 the long wall ends at the lower-right corner post.
    return turn === 1 ? 'side' : null;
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
