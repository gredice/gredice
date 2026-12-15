import { Group, MathUtils, type Mesh, Vector3 } from 'three';
import {
    idleBreathingAmplitudes,
    idleBreathingScale,
    idleBreathingWave,
} from '../scene/idleBreathing';
import type { Season } from '../scene/seasonState';
import { configureActorMeshShadows } from './animals/actorMeshShadows';
import {
    poseBirdAct,
    poseWalkerAct,
    type WinterJoints,
} from './winterActPoses';
import { easeFoxCurl, turnFoxCurl } from './winterFoxCurl';
import type { WinterAct } from './winterRoutine';
import { type StoatMotion, type StoatPawPose, stoatBound } from './winterWalk';
import {
    type WinterSpecies,
    winterAnimalGeometry,
    woodpeckerClimbingFootPitch,
} from './winterWildlife';

// At full dive the penguin trails its feet this far back along its body, so
// that its breast and not its toes rides on the ice. `slidePenguin` lifts it
// by the outline of the feet where this puts them.
export const penguinDiveFeetShift = 0.045;

export type WinterMotion = {
    moving?: boolean;
    appearance?: number;
    bound?: number;
    stride?: number;
    rest?: number;
    flight?: number;
    gaze?: number;
    climb?: boolean;
    dive?: number;
    // The side of the fox the camera looks from (`foxCurlSide`), and whether
    // the camera has just cut to another view (`isCameraCut`).
    curl?: number;
    cut?: boolean;
    stoat?: StoatMotion;
    /** What it does between two walks or flights. */
    act?: WinterAct;
    /** How far through a hop it is off the ground, 0 to 1. */
    air?: number;
    /** Nose down on a trail while it walks. */
    trail?: number;
    /** Opens one eye of a sleeping owl. */
    peek?: number;
};

function poseStoatPaw(
    leg: Mesh,
    paw: StoatPawPose,
    side: number,
    bodyY: number,
) {
    const { legLength, soleForward, soleHalfLength, rimHalfLength, rimHeight } =
        stoatBound;
    const sine = Math.sin(paw.yaw);
    const cosine = Math.cos(paw.yaw);
    const pitchSine = Math.sin(paw.pitch);
    const pitchCosine = Math.cos(paw.pitch);
    // The paw rolls over the ends of its flat sole, heel down as it lands and
    // toe down as it pushes off. The end it stands on stays on its print, so
    // the sole never tips into the ground.
    const rollForward =
        Math.sign(pitchSine) * soleHalfLength * (1 - pitchCosine);
    const tilt = Math.abs(pitchSine);
    const lift = Math.max(
        paw.lift,
        soleHalfLength * tilt,
        rimHalfLength * tilt - rimHeight * pitchCosine,
    );
    const soleZ =
        soleForward * pitchCosine - legLength * pitchSine - rollForward;
    leg.rotation.set(paw.pitch, paw.yaw, 0, 'YXZ');
    leg.position.set(
        paw.x + side * cosine - soleZ * sine,
        lift - bodyY + legLength * pitchCosine + soleForward * pitchSine,
        paw.z - side * sine - soleZ * cosine,
    );
}

// Clone the transform hierarchy only. All material and vertex data stay shared
// except the stoat's warm coat. Rest transforms are in joint-local space.
export function createWinterRig(
    source: Group,
    species: WinterSpecies,
    season: Season,
    visitor = false,
) {
    const scene = source.clone(true);
    const parts = new Map<string, Mesh>();
    // Moving actors stay out of the event-refreshed directional shadow map,
    // which would keep their shadow at the pose it last drew. The grounding
    // shadow follows them instead, as it does for the other animals.
    const { primaryCasterCount } = configureActorMeshShadows(scene, (node) => {
        node.receiveShadow = true;
        const raycast = node.raycast;
        node.raycast = (raycaster, intersections) => {
            if (visitor) return;
            // Three raycasts into invisible groups. Keep hidden cooldown
            // poses, zero-size arrivals and closed-eye glints out of picking.
            for (let object = node.parent; object; object = object.parent)
                if (!object.visible || object.scale.x <= 0) return;
            if (node.visible) raycast.call(node, raycaster, intersections);
        };
        const part = node.name.slice(species.length + 1);
        parts.set(part, node);
        if (!part.startsWith('Eye') && !part.startsWith('Glint')) {
            node.geometry = winterAnimalGeometry(
                node.geometry,
                species,
                season,
            );
        }
    });
    function joint(name: string) {
        const node = parts.get(name);
        if (!node) throw new Error(`Missing ${species}_${name} joint`);
        return node;
    }
    const body = joint('Body'),
        head = joint('Head'),
        eyeL = joint('EyeL'),
        eyeR = joint('EyeR');
    // Keep the posed joints on the body carrier. Stretch just the shell, so
    // toes stay on a perch and the eyes and glints keep their authored shape.
    const bodyJoint = new Group();
    body.parent?.add(bodyJoint);
    bodyJoint.add(body);
    for (const child of [...body.children]) bodyJoint.add(child);
    if (!body.geometry.boundingBox) body.geometry.computeBoundingBox();
    const breathPivot =
        body.geometry.boundingBox?.getCenter(new Vector3()) ?? new Vector3();
    // Each glint is a child of its eye, so it closes with it; a closed eye
    // shows no glint.
    const glintL = parts.get('GlintL'),
        glintR = parts.get('GlintR');
    const left = joint('LegFL'),
        right = joint('LegFR');
    const backL = parts.get('LegBL'),
        backR = parts.get('LegBR');
    const wingL = parts.get('WingL'),
        wingR = parts.get('WingR');
    const earL = parts.get('EarL'),
        earR = parts.get('EarR');
    const tail = parts.get('Tail');
    // The fox's white brush tip bends at the colour seam.
    const tailTip = parts.get('TailTip');
    // The side the sleeping fox curls to (1 its left, -1 its right), how far
    // it has turned over to it, and when it last moved.
    const foxCurl = { side: 1, turned: 1, time: 0 };
    const rest = [...parts.values()].map((node) => ({
        node,
        position: node.position.clone(),
    }));
    function shut(eye: Mesh, glint: Mesh | undefined, amount: number) {
        eye.scale.y = 1 - 0.94 * MathUtils.clamp(amount, 0, 1);
        if (glint) glint.visible = amount < 0.5;
    }
    let closed = 0;
    /** Shuts both eyes by this share, unless something holds them shut more. */
    function close(amount: number) {
        closed = Math.max(closed, amount);
        shut(eyeL, glintL, closed);
        shut(eyeR, glintR, closed);
    }
    const joints: WinterJoints = {
        body: bodyJoint,
        shell: body,
        head,
        legs: { left, right, backL, backR },
        wings: wingL && wingR && { left: wingL, right: wingR },
        ears: earL && earR && { left: earL, right: earR },
        tail,
        close,
    };
    function reset() {
        bodyJoint.position.set(0, 0, 0);
        bodyJoint.rotation.set(0, 0, 0);
        closed = 0;
        if (glintL && glintR) glintL.visible = glintR.visible = true;
        for (const { node, position } of rest) {
            node.rotation.set(0, 0, 0);
            node.scale.setScalar(1);
            node.position.copy(position);
        }
    }
    function pose(
        t: number,
        {
            moving,
            bound = 0,
            stride = 0,
            rest = 0,
            flight = 0,
            gaze,
            dive = 0,
            climb = false,
            curl: curlSide,
            cut = false,
            stoat: stoatMotion,
            act,
            air = 0,
            trail = 0,
            peek = 0,
        }: WinterMotion,
        breathSeed = 0,
    ) {
        reset();
        if (!moving && flight === 0 && dive === 0) {
            const breath = idleBreathingScale(
                idleBreathingAmplitudes.animal,
                idleBreathingWave(t, breathSeed),
            );
            body.scale.set(breath.side, breath.up, breath.side);
            body.position.x += (1 - breath.side) * breathPivot.x;
            body.position.y += (1 - breath.up) * breathPivot.y;
            body.position.z += (1 - breath.side) * breathPivot.z;
        }
        const fox = species === 'WinterFox';
        const owl = species === 'WinterOwl';
        const deer = species === 'WinterRoeDeer';
        const stoat = species === 'WinterStoat';
        const sleep = fox ? rest : 0;
        const blink = Math.max(
            0,
            1 - Math.abs((t % (owl ? 3.3 : 4.7)) - 2.4) / 0.115,
        );
        close(Math.max(sleep, blink));
        const swing = moving ? Math.sin(stride) : 0;
        const sniff = Math.sin(3 * t) * 0.043;
        head.rotation.x = sniff;
        head.rotation.y = (moving ? 0.035 : 0.19) * Math.sin(1.7 * t);
        if (stoat && backL && backR && earL && earR) {
            const twitch = 0.25 * Math.max(0, Math.sin(t * 2.7)) ** 12;
            earL.rotation.z = twitch;
            earR.rotation.z = -0.1 * Math.sin(t * 2);
            if (stoatMotion) {
                const { bodyLift, front, hind } = stoatMotion;
                bodyJoint.position.y = bodyLift;
                poseStoatPaw(left, front, left.position.x, bodyLift);
                poseStoatPaw(right, front, right.position.x, bodyLift);
                poseStoatPaw(backL, hind, backL.position.x, bodyLift);
                poseStoatPaw(backR, hind, backR.position.x, bodyLift);
                head.rotation.x += 0.05 + 0.06 * swing;
                if (tail) {
                    tail.rotation.x = 0.12 * swing;
                    tail.rotation.y = 0.045 * Math.sin(stride / 2);
                }
            } else {
                // Slide the chest toward cover and settle without moving the soles.
                bodyJoint.position.y = -0.024 * rest;
                bodyJoint.position.z = 0.03 * rest;
                for (const leg of [left, right, backL, backR]) {
                    leg.position.y -= bodyJoint.position.y;
                    leg.position.z -= bodyJoint.position.z;
                }
                head.rotation.x += -0.11 + 0.26 * rest;
                head.position.y += 0.007 - 0.016 * rest;
                if (tail) {
                    tail.rotation.x = 0.18 * rest;
                    tail.rotation.y = 0.11 * Math.sin(t * 2.2) + 0.42 * rest;
                }
            }
            if (act) poseWalkerAct(joints, species, act, air);
            return;
        }
        if (backL && backR && earL && earR) {
            const reach = deer || species === 'WinterReindeer' ? 0.36 : 0.52;
            const walk = reach * swing * (1 - bound);
            left.rotation.x = walk - 0.8 * bound + 1.1 * sleep;
            right.rotation.x = -walk - 0.8 * bound + 1.1 * sleep;
            backL.rotation.x = -walk + 0.78 * bound - 1.08 * sleep;
            backR.rotation.x = walk + 0.78 * bound - 1.08 * sleep;
            // A swinging leg shortens vertically. Lower the hips with the
            // planted diagonal pair and tuck the feet before settling. A
            // wide foot's edge dips as it swings: the reindeer's broad
            // hooves leave little to lower.
            const strideDrop = species === 'WinterReindeer' ? 0.005 : 0.012;
            bodyJoint.position.y -= strideDrop * swing ** 2 * (1 - bound);
            bodyJoint.position.y -= 0.061 * sleep ** 2;
            const lift = moving ? 0.04 * Math.cos(stride) : 0;
            left.position.y += Math.max(0, lift);
            backR.position.y += Math.max(0, lift);
            right.position.y += Math.max(0, -lift);
            backL.position.y += Math.max(0, -lift);
            const twitch = 0.25 * Math.max(0, Math.sin(t * 2.7)) ** 12;
            const alert = deer ? 0.49 * rest : -0.08 * sleep;
            earL.rotation.z = alert + twitch;
            earR.rotation.z = -alert - 0.1 * Math.sin(t * 2);
            if (tail) tail.rotation.y = 0.11 * Math.sin(t * (moving ? 6 : 2.2));
            if (fox && tail) {
                // Fold the paws and lay the brush low along the flank, its
                // white tip bent in under the chin. The head turns back to
                // it and tips the face up, cheek on the brush: the mask then
                // shows from that whole side of the fox, and the brush stays
                // below it. The fox curls to the side the camera looks from,
                // and a camera cut finds it there already. When the camera
                // sweeps to its other side it turns over in its sleep: it
                // lifts its head and swings it across while the brush sweeps
                // over its back, then settles again.
                if (curlSide) foxCurl.side = curlSide;
                foxCurl.turned = turnFoxCurl(
                    foxCurl.turned,
                    foxCurl.side,
                    cut ? 0 : sleep,
                    t - foxCurl.time,
                );
                foxCurl.time = t;
                const side = easeFoxCurl(foxCurl.turned);
                const settled = side * side;
                head.position.x += 0.01 * sleep * side;
                head.position.y -= 0.135 * sleep * (0.35 + 0.65 * settled);
                head.position.z -= 0.02 * sleep;
                head.rotation.set(
                    -0.8 * sleep * settled + sniff,
                    1.45 * sleep * side + head.rotation.y * (1 - sleep),
                    0.4 * sleep * side,
                    'YXZ',
                );
                // The brush sweeps to the fox's left at rest, so its right
                // curl is not the left one with the signs turned. These are
                // the angles that lay it in the mirror image of the left
                // curl; between the two the brush rises over the back.
                const right = (1 - side) / 2;
                tail.rotation.set(
                    MathUtils.lerp(0, -0.65, right) * sleep,
                    MathUtils.lerp(-0.84, 0.725, right) * sleep +
                        tail.rotation.y * (1 - sleep),
                    MathUtils.lerp(-0.68, 2.8, right) * sleep,
                    'YXZ',
                );
                tailTip?.rotation.set(
                    MathUtils.lerp(0, 0.66, right) * sleep,
                    MathUtils.lerp(-0.72, -0.15, right) * sleep,
                    MathUtils.lerp(0, 0.17, right) * sleep,
                    'YXZ',
                );
            } else if (deer) {
                head.rotation.x -= 0.19 * rest;
            } else {
                head.rotation.x += rest * (0.62 + 0.09 * Math.sin(t * 6));
                head.rotation.y *= 1 - rest;
            }
            if (trail > 0) {
                head.rotation.x += 0.56 * trail;
                head.rotation.y = 0.26 * trail * Math.sin(t * 5);
            }
            if (
                act &&
                (species === 'WinterFox' ||
                    species === 'WinterRoeDeer' ||
                    species === 'WinterReindeer')
            )
                poseWalkerAct(joints, species, act, air);
        }
        if (wingL && wingR) {
            const flutter = owl
                ? 1.32 + 0.18 * Math.sin(t * 6)
                : 1.18 + 0.64 * Math.sin(t * 18);
            wingL.rotation.z = flight * flutter + 0.12 * Math.abs(sniff);
            wingR.rotation.z = -wingL.rotation.z;
            left.rotation.x = right.rotation.x = flight * 0.91;
            if (owl) {
                head.rotation.y =
                    MathUtils.clamp(
                        gaze ?? 0.83 * Math.sin(t * 1.35),
                        -1.36,
                        1.36,
                    ) *
                    (1 - flight);
            } else if (species === 'WinterWoodpecker') {
                if (climb) {
                    const tap = act ? 1 : t % 2.6;
                    const hit =
                        tap < 0.92 ? Math.sin((tap * Math.PI) / 0.305) ** 6 : 0;
                    head.rotation.x = -0.42 + 0.53 * hit;
                    head.rotation.y = 0;
                    head.position.z -= 0.04 * (1 - hit);
                    left.rotation.x = right.rotation.x =
                        woodpeckerClimbingFootPitch;
                    if (tail) tail.rotation.x = -1.12;
                }
            } else if (species === 'WinterPenguin') {
                wingL.rotation.z = 0.28 + 0.78 * dive + 0.16 * Math.sin(4 * t);
                wingR.rotation.z = -wingL.rotation.z;
                if (moving) {
                    // The foot on the side it sways up from leaves the ground.
                    const step = Math.sin(stride || t * 10);
                    left.position.y += Math.max(0, step) * 0.038 * (1 - dive);
                    right.position.y += Math.max(0, -step) * 0.038 * (1 - dive);
                }
                // Diving, it lifts its head to look along the ice, not into it.
                head.rotation.x = -0.9 * dive;
                head.rotation.y *= 1 - dive;
                left.position.z -= penguinDiveFeetShift * dive;
                right.position.z -= penguinDiveFeetShift * dive;
            } else {
                head.rotation.z = 0.21 * Math.sin(t * 4.5) * (1 - flight);
                if (tail) tail.rotation.x = 0.17 * Math.sin(t * 5);
            }
            if (act) poseBirdAct(joints, act);
            // A sleeping owl keeps one eye on whoever comes by.
            if (peek > 0) shut(eyeL, glintL, closed * (1 - peek));
        }
    }
    return {
        scene,
        primaryCasterCount,
        pose,
        reset,
    };
}
