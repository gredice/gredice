import type { BlockData } from '@gredice/client';
import { type Group, MathUtils, type Vector3 } from 'three';
import { visualDayNightTimes } from '../scene/visualDayNight';
import type { Stack } from '../types/Stack';
import {
    readWinterGround,
    type WinterStep,
    winterReach,
    winterRoute,
    winterTargetBeside,
} from './winterGround';
import type { WinterSpecies } from './winterWildlife';

export function isWinterDawn(time: number) {
    return (
        time >= visualDayNightTimes.dawnLightStart &&
        time < visualDayNightTimes.dawnLightEnd
    );
}

export type WinterWalk = {
    species: WinterSpecies;
    points: Vector3[];
    heading: number;
    look: number;
    pause: number;
    duration: number;
    returnDuration: number;
    /** The roe deer bounds away on this one instead of walking. */
    leap?: boolean;
};

/** Seconds an animal spends turning before it sets off and once it arrives. */
export const winterTurn = { before: 0.55, after: 0.5 };
/** `walkWinterAnimal` starts the walk this long into its cycle. */
const winterLead = 0.85;
// The GLB has 0.083-unit legs with a 0.032 × 0.041 contact patch on each
// sole. A third of a 0.25-unit bound sweeps a leg from about +30° to -30°.
export const stoatBound = {
    stride: 0.25,
    stance: 0.33,
    speed: 1.5,
    lead: 0.65,
    pause: 2.2,
    pawSpacing: 0.066,
    soleForward: 0.012,
    soleHalfLength: 0.0204,
    // The rounded rim above the flat sole reaches further out.
    rimHalfLength: 0.031,
    rimHeight: 0.0058,
    // The stub legs cannot fold. Swung higher, their tops show through the
    // back.
    swingLift: 0.018,
    legLength: 0.083,
    front: 0.045,
    hind: -0.132,
    frontContactOffset: -0.014,
};

const stoatRamp = stoatBound.stride / stoatBound.speed;

/** The animals that get about on foot. */
export type WinterWalker = Exclude<
    WinterSpecies,
    'WinterRobin' | 'WinterOwl' | 'WinterWoodpecker'
>;
const walkSpeeds = {
    WinterFox: 0.93,
    WinterPenguin: 0.46,
    WinterReindeer: 0.8,
    WinterRoeDeer: 0.78,
    WinterStoat: stoatBound.speed,
} satisfies Record<WinterWalker, number>;
const deerBoundSpeed = 2.45;

export function stoatStanceCenter(index: number, front: boolean) {
    return (index + (front ? 0.25 : 0.75)) * stoatBound.stride;
}

// Fade into and out of the run during the half-flight before and after the
// first and last contacts. A planted pair always has full stance strength.
const stoatRunBlend =
    stoatStanceCenter(0, true) - (stoatBound.stance * stoatBound.stride) / 2;

/** One way along a route, to walk with `walkWinterAnimal` from `winterLegStart`. */
export function planWinterLeg(
    species: WinterWalker,
    points: Vector3[],
    heading: number,
    look?: number,
    leap = false,
): WinterWalk {
    const distance = points.length - 1;
    const end = points[distance];
    const before = points[distance - 1];
    const speed = leap ? deerBoundSpeed : walkSpeeds[species];
    const duration =
        distance / speed + (species === 'WinterStoat' ? stoatRamp : 0);
    return {
        species,
        points,
        heading,
        look: look ?? Math.atan2(end.x - before.x, end.z - before.z),
        pause: 1e6,
        duration,
        returnDuration: duration,
        leap,
    };
}

/** The age at which `walkWinterAnimal` begins to turn into the walk. */
export function winterLegStart(species: WinterWalker) {
    return (
        (species === 'WinterStoat' ? stoatBound.lead : winterLead) -
        winterTurn.before
    );
}

const visitorRange = 3;

/**
 * The route of a roe deer that comes out from under the pines at dawn: from a
 * level cell beside one to the farthest clear cell within a few steps.
 */
export function planWinterVisit(
    stacks: Stack[],
    data: BlockData[],
    lifted?: string,
): WinterWalk | undefined {
    const ground = readWinterGround(stacks, data, lifted);
    const byPine = (point: Vector3) =>
        winterTargetBeside(ground, point, 'pine') !== undefined;
    let best: WinterStep | undefined;
    for (const start of ground.cells.values()) {
        if (!byPine(start)) continue;
        for (const step of winterReach(
            ground,
            start,
            visitorRange,
            // Leave the ice to the penguins.
            (key) => !ground.ice.has(key),
        )) {
            if (step.distance < 2 || byPine(step.point)) continue;
            if (step.distance > (best?.distance ?? 0)) best = step;
        }
    }
    if (!best) return;
    const points = winterRoute(best);
    const leg = planWinterLeg('WinterRoeDeer', points, 0);
    return {
        ...leg,
        pause: 3.4,
        returnDuration: best.distance / deerBoundSpeed,
    };
}

export function blendYaw(from: number, to: number, amount: number) {
    return from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * amount;
}

function sampleStoatRoute(
    walk: WinterWalk,
    returning: boolean,
    distance: number,
) {
    const count = walk.points.length - 1;
    const point = (index: number) =>
        walk.points[returning ? count - index : index];
    if (count === 0) {
        const { x, y, z } = point(0);
        return { x, y, z, yaw: walk.look };
    }
    const progress = MathUtils.clamp(distance, 0, count);
    const index = Math.min(count - 1, Math.floor(progress));
    const offset = progress - index;
    const start = point(index);
    const end = point(index + 1);
    // Both the actor and its paw anchors follow the same rounded corner.
    // At a sharp corner the hips can pull sideways from their planted soles.
    const turnDistance = 0.4;
    const cornerIndex = offset < 0.5 ? index : index + 1;
    const cornerOffset = progress - cornerIndex;
    if (
        cornerIndex > 0 &&
        cornerIndex < count &&
        Math.abs(cornerOffset) < turnDistance
    ) {
        const previous = point(cornerIndex - 1);
        const corner = point(cornerIndex);
        const next = point(cornerIndex + 1);
        const t = (cornerOffset + turnDistance) / (2 * turnDistance);
        const before = (1 - t) ** 2 * turnDistance;
        const after = t ** 2 * turnDistance;
        const incomingX = corner.x - previous.x;
        const incomingZ = corner.z - previous.z;
        const outgoingX = next.x - corner.x;
        const outgoingZ = next.z - corner.z;
        return {
            x: corner.x - before * incomingX + after * outgoingX,
            y: corner.y,
            z: corner.z - before * incomingZ + after * outgoingZ,
            yaw: Math.atan2(
                MathUtils.lerp(incomingX, outgoingX, t),
                MathUtils.lerp(incomingZ, outgoingZ, t),
            ),
        };
    }
    return {
        x: MathUtils.lerp(start.x, end.x, offset),
        y: start.y,
        z: MathUtils.lerp(start.z, end.z, offset),
        yaw: Math.atan2(end.x - start.x, end.z - start.z),
    };
}

export function stoatPawPair(
    walk: WinterWalk,
    returning: boolean,
    center: number,
    front: boolean,
) {
    const route = sampleStoatRoute(walk, returning, center);
    const forward =
        (front
            ? stoatBound.front + stoatBound.frontContactOffset
            : stoatBound.hind) + stoatBound.soleForward;
    route.x += forward * Math.sin(route.yaw);
    route.z += forward * Math.cos(route.yaw);
    return route;
}

function stoatPairPose(
    walk: WinterWalk,
    returning: boolean,
    distance: number,
    route: ReturnType<typeof sampleStoatRoute>,
    front: boolean,
    strength: number,
    flightLift: number,
) {
    const first = stoatStanceCenter(0, front);
    const halfStance = stoatBound.stance / 2;
    // The pair is held at the same world point for the whole stance. Swing
    // between this print and the next one, including through route turns.
    const cycle = (distance - first) / stoatBound.stride + halfStance;
    const center = stoatStanceCenter(Math.floor(cycle), front);
    const phase = cycle - Math.floor(cycle);
    const swing = Math.max(
        0,
        (phase - stoatBound.stance) / (1 - stoatBound.stance),
    );
    const arc = Math.sin(Math.PI * swing) ** 2;
    const anchor = stoatPawPair(walk, returning, center, front);
    if (swing > 0) {
        const next = stoatPawPair(
            walk,
            returning,
            center + stoatBound.stride,
            front,
        );
        const forward = MathUtils.smoothstep(swing, 0, 1);
        anchor.x = MathUtils.lerp(anchor.x, next.x, forward);
        anchor.z = MathUtils.lerp(anchor.z, next.z, forward);
        anchor.yaw = blendYaw(anchor.yaw, next.yaw, forward);
    }
    const dx = anchor.x - route.x;
    const dz = anchor.z - route.z;
    const sine = Math.sin(route.yaw);
    const cosine = Math.cos(route.yaw);
    const restForward =
        (front ? stoatBound.front : stoatBound.hind) + stoatBound.soleForward;
    const reach = dx * sine + dz * cosine - restForward;
    // The forepaws land under the chest. Lean both pairs back toward their
    // hips as they reach. The rig rotates each leg about its sole anchor.
    const contactOffset = front ? stoatBound.frontContactOffset : 0;
    const lean = -Math.atan2(reach - contactOffset, stoatBound.legLength);
    return {
        x: strength * (dx * cosine - dz * sine),
        z: restForward + strength * reach,
        yaw: strength * blendYaw(0, anchor.yaw - route.yaw, 1),
        lift: (stoatBound.swingLift * arc + flightLift) * strength,
        pitch: (lean + 0.45 * Math.sin(2 * Math.PI * swing) * arc) * strength,
    };
}

export type StoatPawPose = ReturnType<typeof stoatPairPose>;

function stoatTravel(time: number, duration: number, distance: number) {
    const ramp = Math.min(stoatRamp, duration / 2);
    const rampDistance = ramp / 2;
    let position: number;
    if (time < ramp) position = (time * time) / (2 * ramp);
    else if (time > duration - ramp)
        position = duration - ramp - (duration - time) ** 2 / (2 * ramp);
    else position = time - rampDistance;
    return (distance * position) / (duration - ramp);
}

function walkStoat(actor: Group, walk: WinterWalk, age: number) {
    const { points, heading, look, duration, pause, returnDuration } = walk;
    const count = points.length - 1;
    const time =
        (age % (stoatBound.lead + duration + pause + returnDuration + 1.6)) -
        stoatBound.lead;
    const returning = time > duration + pause - 0.55;
    const travel = returning ? time - duration - pause : time;
    const length = returning ? returnDuration : duration;
    const moving = travel >= 0 && travel < length;
    const distance = moving
        ? stoatTravel(travel, length, count)
        : travel < 0
          ? 0
          : count;
    const route = sampleStoatRoute(walk, returning, distance);
    const idleAtCover = returning ? travel < 0 : travel >= length;
    const standYaw = idleAtCover ? look : heading;
    const yaw = moving
        ? route.yaw
        : blendYaw(
              standYaw,
              route.yaw,
              travel < 0
                  ? MathUtils.smoothstep(travel, -0.55, 0)
                  : 1 - MathUtils.smoothstep(travel, length, length + 0.5),
          );
    actor.position.set(route.x, route.y, route.z);
    actor.rotation.set(0, yaw, 0);
    const rest =
        MathUtils.smoothstep(time - duration, 0.25, 0.7) *
        (1 - MathUtils.smoothstep(time - duration, pause - 0.9, pause - 0.49));
    if (!moving) return { moving, rest, stride: 0, bound: 0 };

    const stride = (distance / stoatBound.stride) * 2 * Math.PI;
    const strength =
        MathUtils.smoothstep(distance, 0, stoatRunBlend) *
        MathUtils.smoothstep(count - distance, 0, stoatRunBlend);
    const phase =
        (distance / stoatBound.stride + 0.5 + stoatBound.stance / 2 - 0.25) %
        0.5;
    const bodyLift =
        phase < stoatBound.stance
            ? -0.008 * Math.sin((Math.PI * phase) / stoatBound.stance) ** 2
            : 0.018 *
              Math.sin(
                  (Math.PI * (phase - stoatBound.stance)) /
                      (0.5 - stoatBound.stance),
              ) **
                  2;
    // Between contacts both pairs follow the rising body. Compression still
    // leaves planted soles on the ground.
    const flightLift = Math.max(0, bodyLift);
    return {
        moving,
        rest,
        stride,
        bound: flightLift,
        stoat: {
            returning,
            distance,
            bodyLift: strength * bodyLift,
            front: stoatPairPose(
                walk,
                returning,
                distance,
                route,
                true,
                strength,
                flightLift,
            ),
            hind: stoatPairPose(
                walk,
                returning,
                distance,
                route,
                false,
                strength,
                flightLift,
            ),
        },
    };
}

export type StoatMotion = NonNullable<ReturnType<typeof walkStoat>['stoat']>;

export function walkWinterAnimal(
    actor: Group,
    walk: WinterWalk,
    age: number,
): {
    moving: boolean;
    rest: number;
    stride: number;
    bound: number;
    stoat?: StoatMotion;
} {
    const { points, duration, returnDuration, look, species, pause, heading } =
        walk;
    if (species === 'WinterStoat') return walkStoat(actor, walk, age);
    const count = points.length - 1;
    const deer = species === 'WinterRoeDeer';
    const lead = winterLead;
    const t = (age % (lead + duration + pause + returnDuration + 1.6)) - lead;
    const back = t > duration + pause - 0.55;
    const travel = back ? t - duration - pause : t;
    const length = back ? returnDuration : duration;
    const step = count ? count * MathUtils.clamp(travel / length, 0, 1) : 0;
    const progress = back ? count - step : step;
    const index = Math.max(0, Math.min(count - 1, Math.floor(progress)));
    const start = points[index],
        end = points[index + 1] ?? start;
    actor.position.lerpVectors(start, end, progress - index);
    const turn = (i: number) =>
        Math.atan2(
            points[i + 1].x - points[i].x,
            points[i + 1].z - points[i].z,
        ) + (back ? Math.PI : 0);
    let yaw = count ? turn(index) : look;
    if (count) {
        if (progress - index < 0.24 && index > 0)
            yaw = blendYaw(
                turn(index - 1),
                yaw,
                MathUtils.smoothstep(progress - index, -0.24, 0.24),
            );
        if (progress - index > 0.76 && index < count - 1)
            yaw = blendYaw(
                yaw,
                turn(index + 1),
                MathUtils.smoothstep(progress - index, 0.76, 1.24),
            );
        yaw = blendYaw(
            back ? look : heading,
            yaw,
            MathUtils.smoothstep(travel, -0.55, 0),
        );
        yaw = blendYaw(
            yaw,
            back ? heading : look,
            MathUtils.smoothstep(travel, length, length + 0.5),
        );
    }
    actor.rotation.set(0, yaw, 0);
    const moving = travel >= 0 && travel < length;
    const bound =
        deer && (back || walk.leap) && moving
            ? Math.sin(Math.PI * (step % 1))
            : 0;
    const rest =
        MathUtils.smoothstep(t - duration, 0.4, 1.15) *
        (1 - MathUtils.smoothstep(t - duration, pause - 1.3, pause - 0.58));
    actor.position.y += bound * 0.23;
    return {
        stride: step * Math.PI * (species === 'WinterFox' ? 1 / 0.22 : 3),
        moving,
        bound,
        rest,
    };
}
