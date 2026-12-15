import { MathUtils } from 'three';

// A sleeping fox curls to one side, with its face on that side. It picks the
// side the garden camera looks from, so the sleeping face shows from every
// quarter turn of the camera, and turns over in its sleep when the camera
// moves to its other side.

/** How long the fox takes to turn over from one curl to the other. */
export const foxCurlTurnSeconds = 1.4;

// Dead ahead of the fox or dead behind it, both curls show the same amount
// of face. It keeps the side it has until the camera is clearly to one side.
const sideThreshold = Math.sin(MathUtils.degToRad(10));

/**
 * The side of the fox the garden camera looks from: 1 for its left, -1 for
 * its right and 0 when the camera is dead ahead of it or dead behind it.
 * `worldRotation` is the camera's quarter turns from game state, and `yaw`
 * the fox's world yaw.
 */
export function foxCurlSide(worldRotation: number, yaw: number) {
    // Same as `getWorldRotationAzimuth` in `GameCameraRig.tsx`.
    const azimuth = worldRotation * (Math.PI / 2) + Math.PI / 4 + Math.PI;
    const left = Math.sin(azimuth - yaw);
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
