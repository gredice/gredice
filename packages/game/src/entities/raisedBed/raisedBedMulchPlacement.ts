import type { RaisedBedOrientation } from '../../utils/raisedBedOrientation';
import { getRaisedBedFieldSurfacePosition } from './raisedBedSoilWetPatches';

/** A rectangle on the ground: the soil of a raised bed, or its inner frame. */
export type RaisedBedSoilBounds = {
    maxX: number;
    maxZ: number;
    minX: number;
    minZ: number;
};

/** One block of a raised bed: where it stands and how its shape is turned. */
export type RaisedBedSoilSegment = {
    origin: readonly [number, number, number];
    rotationQuarterTurns: number;
};

export type RaisedBedMulchPatchPlacement = {
    position: [number, number, number];
    scale: [number, number, number];
};

/**
 * The inner faces of a raised bed's frame stand this far inside the edge of
 * the soil mesh they hold: 0.38 from the block's middle against the soil's
 * 0.39 on the `Raised Bed U` model. A unit test measures it. The flat mulch
 * bed covers the soil; the pieces on it stay inside the frame.
 */
export const raisedBedFrameInset = 0.01;

/**
 * Soil bounds of one block, turned as the block's shape is turned: quarter
 * turns about the vertical axis, each taking +x to -z. This has to match
 * the `rotation={[0, turns * Math.PI / 2, 0]}` the bed is drawn with: a
 * block's soil is open toward the other block of the bed, so turning its
 * bounds the other way moves the open end to the outside and the whole-bed
 * patch through the end walls.
 */
export function turnRaisedBedSoilBounds(
    bounds: RaisedBedSoilBounds,
    quarterTurns: number,
): RaisedBedSoilBounds {
    let turned = bounds;
    for (
        let turn = ((Math.round(quarterTurns) % 4) + 4) % 4;
        turn > 0;
        turn -= 1
    ) {
        // (x, z) moves to (z, -x).
        turned = {
            maxX: turned.maxZ,
            maxZ: -turned.minX,
            minX: turned.minZ,
            minZ: -turned.maxX,
        };
    }

    return turned;
}

/** The soil of a whole bed: every block's soil, turned and put in place. */
export function getRaisedBedSoilBounds(
    blockSoil: RaisedBedSoilBounds,
    segments: readonly RaisedBedSoilSegment[],
): RaisedBedSoilBounds {
    const placed = segments.map(({ origin, rotationQuarterTurns }) => {
        const turned = turnRaisedBedSoilBounds(blockSoil, rotationQuarterTurns);

        return {
            maxX: turned.maxX + origin[0],
            maxZ: turned.maxZ + origin[2],
            minX: turned.minX + origin[0],
            minZ: turned.minZ + origin[2],
        };
    });

    return {
        maxX: Math.max(...placed.map((bounds) => bounds.maxX)),
        maxZ: Math.max(...placed.map((bounds) => bounds.maxZ)),
        minX: Math.min(...placed.map((bounds) => bounds.minX)),
        minZ: Math.min(...placed.map((bounds) => bounds.minZ)),
    };
}

/** The opening between the inner faces of the frame around a bed's soil. */
export function getRaisedBedInnerFrame(
    soil: RaisedBedSoilBounds,
): RaisedBedSoilBounds {
    return {
        maxX: soil.maxX - raisedBedFrameInset,
        maxZ: soil.maxZ - raisedBedFrameInset,
        minX: soil.minX + raisedBedFrameInset,
        minZ: soil.minZ + raisedBedFrameInset,
    };
}

/** A mulch patch that covers the soil of a whole bed. */
export function getWholeBedMulchPatch(
    soil: RaisedBedSoilBounds,
    y: number,
): RaisedBedMulchPatchPlacement {
    return {
        position: [(soil.minX + soil.maxX) / 2, y, (soil.minZ + soil.maxZ) / 2],
        scale: [soil.maxX - soil.minX, 1, soil.maxZ - soil.minZ],
    };
}

/** A mulch patch that covers one field of a bed. */
export function getFieldMulchPatch({
    blockIndex,
    localPositionIndex,
    orientation,
    origin,
    y,
}: {
    blockIndex: number;
    localPositionIndex: number;
    orientation: RaisedBedOrientation;
    origin: readonly [number, number, number];
    y: number;
}): RaisedBedMulchPatchPlacement {
    const [x, , z] = getRaisedBedFieldSurfacePosition({
        blockIndex,
        orientation,
        positionIndex: localPositionIndex,
        y,
    });

    return {
        position: [origin[0] + x, y, origin[2] + z],
        scale: orientation === 'vertical' ? [0.285, 1, 0.27] : [0.27, 1, 0.285],
    };
}
