import { Group, MathUtils, Mesh, Raycaster, Vector3 } from 'three';
import {
    type AnimalFlightObstacle,
    createObstacleSafeFlightWaypoints,
} from './animals/animalFlightSafety';
import type { FaunaWorld } from './animals/faunaWorld';
import { treeEntityScale } from './treeEntityScale';
import { sampleWinterAct, type WinterAct } from './winterRoutine';
import { blendYaw } from './winterWalk';
import {
    chooseWinterPerch,
    type WinterPerch,
    type WoodpeckerTrunk,
    winterAnimalModelScales,
    woodpeckerClimbingFootPitch,
    woodpeckerTrunkAnchors,
} from './winterWildlife';

const climbStepHeight = 0.12;
const climbSteps = 3;
const climbingPitch = (inset: number) =>
    -0.41 - 2.8 * MathUtils.clamp(inset, 0, 0.065);

type BarkContact = { inset: number; yaw: number };
export type WoodpeckerContacts = Partial<
    Record<WoodpeckerTrunk, BarkContact[]>
>;

const contactsByBird = new WeakMap<Group, WeakMap<Group, BarkContact[]>>();

/** Measure contact against the same bark and feet that the game renders. */
export function measureWoodpeckerContacts(
    birdModel: Group,
    trunkModel: Group,
    name: WoodpeckerTrunk,
) {
    let byTrunk = contactsByBird.get(birdModel);
    if (!byTrunk) {
        byTrunk = new WeakMap();
        contactsByBird.set(birdModel, byTrunk);
    }
    const cached = byTrunk.get(trunkModel);
    if (cached) return cached;

    const bark = new Group();
    if (name === 'Tree') {
        const trunk = trunkModel.getObjectByName('Tree_1_1');
        if (!(trunk instanceof Mesh)) return;
        bark.add(new Mesh(trunk.geometry, trunk.material));
        bark.position.y = 0.5;
        bark.scale.set(...treeEntityScale);
    } else {
        bark.add(trunkModel.clone(true));
    }
    bark.updateMatrixWorld(true);

    const rig = birdModel.clone(true);
    const actor = new Group();
    actor.add(rig);
    actor.scale.setScalar(winterAnimalModelScales.WinterWoodpecker);
    const left = rig.getObjectByName('WinterWoodpecker_LegFL');
    const right = rig.getObjectByName('WinterWoodpecker_LegFR');
    if (!(left instanceof Mesh && right instanceof Mesh)) return;
    left.rotation.x = right.rotation.x = woodpeckerClimbingFootPitch;

    const toes = [left, right].map((foot) => {
        const attribute = foot.geometry.getAttribute('position');
        return {
            foot,
            vertices: Array.from({ length: attribute.count }, (_, index) =>
                new Vector3().fromBufferAttribute(attribute, index),
            ),
        };
    });
    const heading = name === 'Tree' ? Math.PI : 0;
    const inward = new Vector3(0, 0, name === 'Tree' ? -1 : 1);
    const ray = new Raycaster();
    const base = new Vector3(...woodpeckerTrunkAnchors[name]);
    const contacts: BarkContact[] = [];

    for (let step = 0; step <= climbSteps; step++) {
        let { inset, yaw } = contacts[step - 1] ?? { inset: 0, yaw: 0 };
        for (let attempt = 0; attempt < 4; attempt++) {
            actor.position.copy(base).addScaledVector(inward, inset);
            actor.position.y += climbStepHeight * step;
            actor.rotation.set(climbingPitch(inset), heading + yaw, 0, 'YXZ');
            actor.updateMatrixWorld(true);

            const [leftGap, rightGap] = toes.map(({ foot, vertices }) => {
                let clearance = Number.POSITIVE_INFINITY;
                const points = vertices.map((point) =>
                    point.clone().applyMatrix4(foot.matrixWorld),
                );
                // Cast from distinct points at the toes nearest the trunk.
                points.sort((a, b) => b.dot(inward) - a.dot(inward));
                const samples: Vector3[] = [];
                for (const point of points) {
                    if (
                        samples.some(
                            (other) => point.distanceToSquared(other) < 1e-7,
                        )
                    )
                        continue;
                    samples.push(point);
                    ray.set(point.clone().addScaledVector(inward, -1), inward);
                    const hit = ray.intersectObject(bark)[0];
                    if (hit) clearance = Math.min(clearance, hit.distance - 1);
                    if (samples.length === 12) break;
                }
                return clearance;
            });
            if (!Number.isFinite(leftGap + rightGap)) return;
            inset = MathUtils.clamp(
                inset + (leftGap + rightGap) / 2 - 0.002,
                -0.14,
                0.16,
            );
            yaw = MathUtils.clamp(yaw + (rightGap - leftGap) * 9, -0.55, 0.55);
        }
        contacts.push({ inset, yaw });
    }
    byTrunk.set(trunkModel, contacts);
    return contacts;
}

export function winterFlightPath(
    from: Omit<WinterPerch, 'primary'>,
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
    const fly = (actor: Group, age: number) => {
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
    return Object.assign(fly, { duration });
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

type WinterFlightSample = {
    flight: number;
    climb?: boolean;
    appearance?: number;
    gaze?: number;
    act?: WinterAct;
};

/**
 * Puts a woodpecker on its trunk, `height` climbing steps up from where it
 * landed, with its feet against the bark that was measured there.
 */
export function holdWoodpecker(
    actor: Group,
    { yaw, trunk }: WinterPerch,
    height: number,
    grip: number,
    barkContacts?: WoodpeckerContacts,
) {
    if (!trunk) return;
    const hop = MathUtils.clamp(height, 0, climbSteps);
    const step = Math.floor(hop);
    const progress = MathUtils.smoothstep(hop % 1, 0.05, 0.3);
    const contacts = barkContacts?.[trunk];
    const from = contacts?.[step];
    const to = contacts?.[Math.min(step + 1, climbSteps)];
    const contact = MathUtils.lerp(from?.inset ?? 0, to?.inset ?? 0, progress);
    const inset = contact * grip;
    actor.position.y += climbStepHeight * (step + progress) * grip;
    actor.position.x += Math.sin(yaw) * inset;
    actor.position.z += Math.cos(yaw) * inset;
    actor.rotation.y +=
        MathUtils.lerp(from?.yaw ?? 0, to?.yaw ?? 0, progress) * grip;
    // Lean the upper body away as the feet move into contact, so the chisel
    // beak can still draw back between strokes.
    actor.rotation.x = climbingPitch(contact) * grip;
}

/**
 * Brings an owl out of its hollow: it starts behind the bark, brings its eyes
 * to the opening, then clears the rim and settles on the branch beside it.
 */
export function peekOwl(
    actor: Group,
    { position, yaw }: WinterPerch,
    lookout: Vector3,
    elapsed: number,
) {
    const peek = MathUtils.smoothstep(elapsed, 0.1, 0.66);
    const hop = MathUtils.smoothstep(elapsed, 1.24, 2.1);
    const arc = Math.sin(hop * Math.PI);
    const eyeHeight = 0.446 * winterAnimalModelScales.WinterOwl;
    const reach = (-0.219 + 0.109 * peek) * (1 - hop) + 0.245 * arc;
    actor.position.lerpVectors(lookout, position, hop);
    actor.position.x += Math.sin(yaw) * reach;
    actor.position.z += Math.cos(yaw) * reach;
    actor.position.y += 0.115 * arc - eyeHeight * (1 - hop);
    actor.rotation.y = yaw;
    return { arc, hop };
}

const guestActSeconds = 3.2;
function guestAct(
    { species, primary }: WinterPerch,
    time: number,
    stop: number,
) {
    if (time <= 0 || time >= guestActSeconds) return;
    const name =
        species === 'WinterOwl'
            ? stop % 2 === 0
                ? 'bob'
                : 'hoot'
            : primary
              ? 'peck'
              : 'sing';
    return sampleWinterAct(name, time, guestActSeconds);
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
    function resetVisit() {
        target = undefined;
        path = undefined;
        checkAt = started = cursor = stops = awayUntil = 0;
        lastAge = -1;
        leaving = wasStill = false;
    }

    function release() {
        // The carried bird leaves both the occupancy index and its landing
        // reservation. On return, let it ask for a perch again.
        world.removeActor(id);
        resetVisit();
    }

    function sample(
        actor: Group,
        age: number,
        still: boolean,
        now = age,
        barkContacts?: WoodpeckerContacts,
    ): WinterFlightSample | 'away' | undefined {
        if (age < lastAge || wasStill !== still) {
            if (target) world.removeDebug(id);
            resetVisit();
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
            const { arc, hop } = peekOwl(
                actor,
                target,
                target.lookout,
                elapsed,
            );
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
        holdWoodpecker(
            actor,
            target,
            (elapsed - 1.25) / 1.16,
            1 - flight,
            barkContacts,
        );
        // A guest eats, sings or looks round before it flies on.
        const act =
            !still && !woodpecker && flight === 0
                ? guestAct(target, elapsed - (stops === 0 ? 1.4 : 0.7), stops)
                : undefined;
        return { flight, climb: woodpecker, appearance: 1 - flight ** 6, act };
    }
    return Object.assign(sample, { release });
}
