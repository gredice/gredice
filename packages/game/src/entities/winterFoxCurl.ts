import { type Camera, MathUtils, Vector3 } from 'three';

// A sleeping fox curls to one side, with its face on that side. It picks the
// side the garden camera looks from, so the sleeping face shows from every
// quarter turn of the camera. The camera cuts between quarter turns, and the
// fox takes its new side with the cut. When the camera sweeps to its other
// side instead, as into a close-up, it turns over in its sleep.

/** How long the fox takes to turn over from one curl to the other. */
export const foxCurlTurnSeconds = 1.4;

// Dead ahead of the fox or dead behind it, both curls show the same amount
// of face. It keeps the side it has until the camera is clearly to one side.
const sideThreshold = Math.sin(MathUtils.degToRad(10));
const cutThreshold = Math.PI / 4;
const viewDirection = new Vector3();

/**
 * The compass bearing the camera looks from, in the same terms as an actor's
 * yaw, or undefined when it looks straight down.
 */
export function cameraBearing(camera: Camera) {
    const { x, z } = camera.getWorldDirection(viewDirection);
    if (Math.hypot(x, z) < 1e-3) return undefined;
    return Math.atan2(-x, -z);
}

/** True when the camera jumped from `previous` to `next` within one frame. */
export function isCameraCut(
    previous: number | undefined,
    next: number | undefined,
) {
    return (
        previous !== undefined &&
        next !== undefined &&
        Math.cos(next - previous) < Math.cos(cutThreshold)
    );
}

/**
 * The side of the fox the camera looks from: 1 for its left, -1 for its
 * right and 0 when the camera is dead ahead of it, dead behind it or
 * straight above. `bearing` is from `cameraBearing` and `yaw` is the fox's
 * world yaw.
 */
export function foxCurlSide(bearing: number | undefined, yaw: number) {
    if (bearing === undefined) return 0;
    const left = Math.sin(bearing - yaw);
    return Math.abs(left) < sideThreshold ? 0 : Math.sign(left);
}

/**
 * Moves the curl, from -1 (curled right) to 1 (curled left), toward `side`
 * over `delta` seconds. An awake fox shows no curl and takes the side at
 * once, so it falls asleep already facing the camera. A sleeping fox turns
 * over at a steady pace and never jumps.
 */
export function turnFoxCurl(
    curl: number,
    side: number,
    sleep: number,
    delta: number,
) {
    if (sleep <= 0) return side;
    const step = (2 * MathUtils.clamp(delta, 0, 0.1)) / foxCurlTurnSeconds;
    return curl + MathUtils.clamp(side - curl, -step, step);
}

/**
 * The eased curl that poses the fox: it starts and ends a turn gently.
 * Halfway through a turn it is 0, where the fox has lifted its head.
 */
export function easeFoxCurl(curl: number) {
    return curl * (1.5 - 0.5 * curl * curl);
}
