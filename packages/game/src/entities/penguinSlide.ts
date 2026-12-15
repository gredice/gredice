import { type Group, MathUtils, type Vector3 } from 'three';
import { penguinDiveFeetShift } from './winterRig';

const divePitch = 1.22;

/**
 * How far to lift a penguin that tips forward about its feet, by the share
 * of the full dive. It rotates about the body centre, lifting just enough for
 * the front of the webbed feet (two points of their outline, which the rig
 * trails back as it dives) and the breast to clear the surface; the rig lifts
 * the head clear of it. The points are (forward, height) on the model:
 * assets/scripts/party_animals/winterpenguin.py.
 */
function penguinBellyY(dive: number) {
    const pitch = dive * divePitch;
    const feet = penguinDiveFeetShift * dive;
    return Math.max(
        (0.124 - feet) * Math.sin(pitch),
        (0.139 - feet) * Math.sin(pitch) - 0.015 * Math.cos(pitch),
        0.143 * Math.sin(pitch) - 0.151 * Math.cos(pitch),
        0,
    );
}

/**
 * Slides the penguin from one end of a clear stretch of ice to the other.
 * It stands upright at both. From a snow `bank` it walks onto the ice first.
 */
export function slidePenguin(
    actor: Group,
    from: Vector3,
    to: Vector3,
    share: number,
    bank = false,
) {
    const length = from.distanceTo(to);
    const distance = length * MathUtils.smoothstep(share, 0, 1);
    const dive = MathUtils.smoothstep(
        Math.min(distance - (bank ? 0.5 : 0), length - distance),
        0,
        0.41,
    );
    const pitch = dive * divePitch;
    actor.position.lerpVectors(
        from,
        to,
        (distance - 0.31 * Math.sin(pitch)) / length,
    );
    actor.position.y = from.y + penguinBellyY(dive);
    actor.rotation.x = pitch;
    return { dive };
}

/**
 * Tips the penguin onto its belly over its own tile: its feet slip out
 * behind it.
 */
export function flopPenguin(actor: Group, dive: number) {
    const pitch = divePitch * dive;
    const slip = 0.31 * Math.sin(pitch);
    actor.rotation.x = pitch;
    actor.position.x -= slip * Math.sin(actor.rotation.y);
    actor.position.z -= slip * Math.cos(actor.rotation.y);
    actor.position.y += penguinBellyY(dive);
}
