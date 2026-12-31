import type { NewYearShowState } from '../newYearShowStore';

type NewYearLook = NewYearShowState['look'];

/** Radians for each pixel of a drag. */
const dragRadiansPerPixel = 0.0045;
/** Radians for each press of an arrow key; the scene smooths the steps. */
const keyRadians = 0.14;

/**
 * How far the view turns down to the garden and up from where it faced on
 * arrival: 69 and 73 degrees, like the camera in `newYearShowCamera.ts`. The
 * value itself stops here, so a drag back answers at once.
 */
export const newYearLookPitchLimits = { min: -1.204, max: 1.274 };

function turn(look: NewYearLook, yaw: number, pitch: number) {
    look.yaw += yaw;
    look.pitch = Math.min(
        newYearLookPitchLimits.max,
        Math.max(newYearLookPitchLimits.min, look.pitch + pitch),
    );
}

/** The sky follows the finger, so a drag right turns the view left. */
export function dragNewYearLook(look: NewYearLook, x: number, y: number) {
    turn(look, x * dragRadiansPerPixel, y * dragRadiansPerPixel);
}

/** Turns towards the arrow. Returns whether the key was one. */
export function pressNewYearLookKey(look: NewYearLook, key: string) {
    switch (key) {
        case 'ArrowLeft':
            turn(look, keyRadians, 0);
            return true;
        case 'ArrowRight':
            turn(look, -keyRadians, 0);
            return true;
        case 'ArrowUp':
            turn(look, 0, keyRadians);
            return true;
        case 'ArrowDown':
            turn(look, 0, -keyRadians);
            return true;
        default:
            return false;
    }
}
