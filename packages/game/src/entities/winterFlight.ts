import { type Group, MathUtils, type Vector3 } from 'three';
import {
    type AnimalFlightObstacle,
    createObstacleSafeFlightWaypoints,
} from './animals/animalFlightSafety';
import type { FaunaWorld } from './animals/faunaWorld';
import { blendYaw } from './winterWalk';
import { chooseWinterPerch, type WinterPerch } from './winterWildlife';

export function winterFlightPath(
    from: WinterPerch,
    to: WinterPerch,
    obstacles: AnimalFlightObstacle[],
) {
    const distance = from.position.distanceTo(to.position);
    const hop = from.species === 'WinterRobin' && distance < 1.38;
    const start = hop ? from.position : from.approach;
    const end = hop ? to.position : to.approach;
    const waypoints = createObstacleSafeFlightWaypoints({
        obstacles,
        from: start,
        to: end,
        ignoredBlockIds: new Set([from.blockId, to.blockId]),
    });
    if (!waypoints.length) return;
    const points = hop
        ? [start, ...waypoints]
        : [from.position, start, ...waypoints, to.position];
    const lengths = points.map((point, index) =>
        index ? point.distanceTo(points[index - 1]) : 0,
    );
    const total = lengths.reduce((sum, length) => sum + length, 0);
    const duration = hop ? 0.53 : 0.82 + total / 2.5;
    return (actor: Group, age: number) => {
        const fraction = MathUtils.clamp(age / duration, 0, 1);
        let remaining = MathUtils.smoothstep(fraction, 0, 1) * total;
        let index = 1;
        while (index < points.length - 1 && remaining > lengths[index])
            remaining -= lengths[index++];
        const a = points[index - 1],
            b = points[index];
        actor.position.lerpVectors(
            a,
            b,
            remaining / Math.max(0.001, lengths[index]),
        );
        const lift = Math.sin(fraction * Math.PI);
        actor.position.y += lift * (hop ? 0.19 : 0.29);
        const yaw = Math.atan2(
            to.position.x - from.position.x,
            to.position.z - from.position.z,
        );
        actor.rotation.y = blendYaw(
            blendYaw(from.yaw, yaw, MathUtils.smoothstep(fraction, 0, 0.27)),
            to.yaw,
            MathUtils.smoothstep(fraction, 0.73, 1),
        );
        return {
            flight: hop ? 0.18 * lift : Math.min(1, lift * 2.7),
            done: fraction === 1,
        };
    };
}

export function owlGaze(
    position: Vector3,
    yaw: number,
    avatar: { x: number; z: number },
) {
    const dx = avatar.x - position.x,
        dz = avatar.z - position.z;
    if (Math.hypot(dx, dz) > 4) return;
    return MathUtils.clamp(
        blendYaw(yaw, Math.atan2(dx, dz), 1) - yaw,
        -1.36,
        1.36,
    );
}

// Own a single, interruptible visit. Rebuilding the garden discards in-flight
// targets. Occupancy is sampled at a lower rate than wing and head motion.
export function createWinterFlight(
    perches: WinterPerch[],
    obstacles: AnimalFlightObstacle[],
    world: FaunaWorld,
    id: string,
) {
    let target: WinterPerch | undefined;
    let path: ReturnType<typeof winterFlightPath>;
    let checkAt = 0;
    let started = 0;
    let cursor = 0;
    let stops = 0;
    let lastAge = -1;
    let awayUntil = 0;
    let leaving = false;
    let wasStill = false;
    return (actor: Group, age: number, still: boolean, now = age) => {
        if (age < lastAge || wasStill !== still) {
            if (target) world.removeDebug(id);
            target = undefined;
            path = undefined;
            checkAt = cursor = stops = awayUntil = 0;
            leaving = false;
        }
        lastAge = age;
        wasStill = still;
        if (age < awayUntil) return 'away' as const;
        const previous = target;
        if (!leaving && (age >= checkAt || still)) {
            checkAt = age + 0.28;
            const safe = chooseWinterPerch(perches, cursor, world, id, target);
            if (safe !== target) {
                target = safe;
                started = age;
                path = undefined;
                stops = 0;
            }
        }
        if (!target) {
            if (previous) world.removeDebug(id);
            return;
        }
        const woodpecker = target.species === 'WinterWoodpecker';
        const owl = target.species === 'WinterOwl';
        const duration = owl ? 7.4 : 5.2;
        let elapsed = still ? 2 : age - started;
        actor.scale.setScalar(owl ? 0.55 : woodpecker ? 0.54 : 0.66);
        if (
            !still &&
            !leaving &&
            !path &&
            elapsed >= duration &&
            perches.length > 1 &&
            stops < perches.length - 1 &&
            !woodpecker
        ) {
            cursor = perches.indexOf(target) + 1;
            const next = chooseWinterPerch(perches, cursor, world, id);
            if (next && next !== target) {
                path = winterFlightPath(target, next, obstacles);
                if (path) {
                    target = next;
                    started = age;
                    elapsed = 0;
                    stops++;
                }
            }
        }
        // Publish the intended landing straight away, before a second actor
        // can pick the same support while this one is still in the air.
        if (target !== previous) {
            world.reportDebug({
                id,
                species: target.species,
                label: target.species,
                behavior: 'entity',
                phase: 'visit',
                activity: 'perch',
                targetId: `entity-${target.blockId}`,
                position: target.position,
                updatedAt: now,
            });
        }
        if (path && !still) {
            const { done, flight } = path(actor, elapsed);
            if (!done) return { flight };
            path = undefined;
            started = age;
            elapsed = 0;
        }
        if (elapsed >= duration + 1.1) {
            // Release the perch once departure ends. The bird is offscreen
            // until the next arrival, even if another animal occupies it.
            world.removeDebug(id);
            target = undefined;
            leaving = false;
            checkAt = 0;
            cursor++;
            awayUntil = started + duration + 3;
            return 'away' as const;
        }
        if (target.lookout && !still && stops === 0 && elapsed < 2.1) {
            // Start behind the bark, bring the eyes to the opening, then
            // clear the rim before settling onto the adjacent branch.
            const peek = MathUtils.smoothstep(elapsed, 0.1, 0.66);
            const hop = MathUtils.smoothstep(elapsed, 1.24, 2.1);
            const arc = Math.sin(hop * Math.PI);
            const eyeHeight = 0.446 * actor.scale.y;
            const reach = (-0.219 + 0.109 * peek) * (1 - hop) + 0.245 * arc;
            actor.position.lerpVectors(target.lookout, target.position, hop);
            actor.position.x += Math.sin(target.yaw) * reach;
            actor.position.z += Math.cos(target.yaw) * reach;
            actor.position.y += 0.115 * arc - eyeHeight * (1 - hop);
            actor.rotation.y = target.yaw;
            return {
                flight: arc * 0.62,
                gaze: 0.16 * Math.sin(elapsed * 4) * (1 - hop),
            };
        }
        const entry =
            stops === 0 ? 1 - MathUtils.smoothstep(elapsed, 0, 1.1) : 0;
        const departure = MathUtils.smoothstep(
            elapsed,
            duration,
            duration + 1.1,
        );
        leaving = departure > 0;
        const flight = Math.max(entry, departure);
        actor.position.lerpVectors(target.position, target.approach, flight);
        actor.rotation.y = target.yaw + Math.PI * entry;
        actor.scale.multiplyScalar(1 - flight ** 6);
        if (woodpecker) {
            const hop = MathUtils.clamp((elapsed - 1.25) / 1.16, 0, 3);
            const phase = hop % 1;
            const rise =
                (Math.floor(hop) + MathUtils.smoothstep(phase, 0.05, 0.3)) *
                (1 - flight);
            actor.position.y += 0.12 * rise;
            // Each successive section of the trunk is narrower.
            const inset = (target.trunkTaper * rise) / 3;
            actor.position.x += Math.sin(target.yaw) * inset;
            actor.position.z += Math.cos(target.yaw) * inset;
            actor.rotation.x = -0.41 * (1 - flight);
        }
        return { flight, climb: woodpecker };
    };
}
