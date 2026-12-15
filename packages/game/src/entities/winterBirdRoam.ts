import { type Group, MathUtils, Vector3 } from 'three';
import type { AnimalFlightObstacle } from './animals/animalFlightSafety';
import type { FaunaWorld } from './animals/faunaWorld';
import {
    holdWoodpecker,
    peekOwl,
    type WoodpeckerContacts,
    winterFlightPath,
} from './winterFlight';
import {
    type WinterClaims,
    type WinterGround,
    winterCellKey,
} from './winterGround';
import {
    createActDeck,
    createWinterRandom,
    hashWinterSeed,
    sampleWinterAct,
    type WinterActName,
    type WinterMoment,
    type WinterRoamSample,
    winterActEase,
    winterActSeconds,
    winterActs,
} from './winterRoutine';
import {
    isWinterPerchTaken,
    type WinterBird,
    type WinterPerch,
} from './winterWildlife';

const homeRange = 8;
/** How far a bird flies to another spot on the ground. */
const groundRange = 3.6;
/** Climbing the trunk, before the woodpecker turns to anything else. */
const climbSeconds = 5;
const hollowSeconds = 2.1;

export type WinterBirdGarden = {
    perches: WinterPerch[];
    ground: WinterGround;
    obstacles: AnimalFlightObstacle[];
    home: Vector3;
    heading: number;
    claims: WinterClaims;
    night: boolean;
};

type Spot = WinterPerch & { ground: boolean };
type Stay = {
    kind: 'act';
    name: WinterActName | 'climb' | 'enter' | 'leave';
    duration: number;
};
type Flight = {
    kind: 'fly';
    path: NonNullable<ReturnType<typeof winterFlightPath>>;
    to: Spot;
    duration: number;
    /** How far it leans back on the trunk as it lets go. */
    pitch: number;
};

/**
 * One placed bird. It flies from spot to spot in its corner of the garden and
 * does something at each one: perches suit some acts, the ground others. A
 * hollow tree is the owl's house, where it sleeps through the day, and a
 * woodpecker spends the night on its trunk. `update` takes an edited garden
 * without sending the bird home.
 */
export function createWinterBirdRoam(
    species: WinterBird,
    id: string,
    world: FaunaWorld,
    seed = hashWinterSeed(id),
) {
    const random = createWinterRandom(seed);
    const take = createActDeck(winterActs[species], random);
    let here: WinterBirdGarden | undefined;
    let garden: WinterBirdGarden;
    let spot: Spot;
    let queue: (Flight | Stay)[] = [];
    let start = 0;
    let lastAge = 0;
    let reactAt = 0;
    let climbed = 0;
    let inside = false;
    let napped = false;
    let peek = 0;
    let forced: WinterActName | undefined;

    function groundSpot(point: Vector3, yaw: number): Spot {
        const key = winterCellKey(point);
        return {
            species,
            primary: false,
            ground: true,
            trunk: undefined,
            lookout: undefined,
            blockId: garden.ground.blocks.get(key) ?? key,
            position: point.clone(),
            yaw,
            // It comes down over its own tail.
            approach: new Vector3(
                point.x - 0.4 * Math.sin(yaw),
                point.y + 0.5,
                point.z - 0.4 * Math.cos(yaw),
            ),
        };
    }

    function homeSpot() {
        return groundSpot(garden.home, garden.heading);
    }

    const targetOf = (at: Spot) =>
        at.ground
            ? `cell-${winterCellKey(at.position)}`
            : `entity-${at.blockId}`;

    function occupy(next: Spot, now: number) {
        garden.claims.claim(
            id,
            next.ground ? [winterCellKey(next.position)] : [],
        );
        // Other birds look here for a landing that is already taken.
        world.reportDebug({
            id,
            species,
            label: species,
            behavior: 'entity',
            phase: 'visit',
            activity: 'perch',
            debugBehaviors: [...winterActs[species]],
            targetId: targetOf(next),
            position: next.position,
            updatedAt: now,
        });
    }

    const inRange = ({ x, z }: Vector3) =>
        Math.hypot(x - garden.home.x, z - garden.home.z) <= homeRange;

    function perchSpots(accept: (perch: WinterPerch) => boolean = () => true) {
        return garden.perches
            .filter(
                (perch) =>
                    inRange(perch.position) &&
                    accept(perch) &&
                    (perch.blockId === spot.blockId ||
                        !isWinterPerchTaken(perch, world, id)),
            )
            .map((perch): Spot => ({ ...perch, ground: false }));
    }

    function groundSpots() {
        const spots: Spot[] = [];
        for (const [key, point] of garden.ground.cells) {
            const distance = Math.hypot(
                point.x - spot.position.x,
                point.z - spot.position.z,
            );
            if (
                distance < 0.5 ||
                distance > groundRange ||
                !inRange(point) ||
                !garden.claims.isFree(key, id)
            )
                continue;
            spots.push(
                groundSpot(
                    point,
                    Math.atan2(
                        point.x - spot.position.x,
                        point.z - spot.position.z,
                    ),
                ),
            );
        }
        return spots;
    }

    function spotsFor(name: WinterActName) {
        switch (name) {
            case 'drum':
                return perchSpots(({ trunk }) => trunk !== undefined);
            case 'hop':
            case 'hunt':
                return groundSpots();
            case 'peck': {
                const food = perchSpots(({ primary }) => primary);
                return species === 'WinterRobin' &&
                    random() < 0.6 &&
                    food.length
                    ? food
                    : groundSpots();
            }
            case 'sing':
            case 'hoot':
            case 'bob': {
                const high = perchSpots();
                return high.length ? high : groundSpots();
            }
            default: {
                const high = perchSpots();
                return high.length && random() < 0.6 ? high : groundSpots();
            }
        }
    }

    function flyTo(actor: Group, next: Spot, now: number) {
        const from = actor.position.clone();
        const lift = spot.ground
            ? new Vector3(
                  from.x + 0.25 * Math.sin(next.yaw),
                  from.y + 0.5,
                  from.z + 0.25 * Math.cos(next.yaw),
              )
            : spot.approach;
        const path = winterFlightPath(
            {
                ...spot,
                position: from,
                approach: lift,
                yaw: actor.rotation.y,
            },
            next,
            garden.obstacles,
        );
        if (!path) return false;
        queue.push({
            kind: 'fly',
            path,
            to: next,
            duration: path.duration,
            pitch: actor.rotation.x,
        });
        occupy(next, now);
        return true;
    }

    /** Flies to one of these spots, in a random order, if any can be reached. */
    function flyToAny(actor: Group, spots: Spot[], now: number) {
        const others = spots.filter(({ blockId }) => blockId !== spot.blockId);
        for (let i = 0; i < 12 && others.length; i++) {
            const [next] = others.splice(
                Math.floor(random() * others.length),
                1,
            );
            if (flyTo(actor, next, now)) return next;
        }
        return undefined;
    }

    function stay(
        name: Stay['name'],
        duration = name === 'climb' || name === 'enter' || name === 'leave'
            ? hollowSeconds
            : winterActSeconds(name, random),
    ) {
        queue.push({ kind: 'act', name, duration });
    }

    function settleOn(next: Spot, name: WinterActName) {
        if (next.trunk) {
            stay('climb', climbSeconds);
            if (name !== 'drum') stay('drum');
        }
        stay(name);
    }

    function goTo(actor: Group, name: WinterActName, now: number) {
        const spots = spotsFor(name);
        // Rather another patch of ground than the same perch again.
        const next =
            flyToAny(actor, spots, now) ??
            (name === 'drum' ? undefined : flyToAny(actor, groundSpots(), now));
        if (next) {
            settleOn(next, name);
            return true;
        }
        // Nowhere else to go: stay where this spot suits the act too.
        if (
            spots.some(({ blockId }) => blockId === spot.blockId) ||
            (spot.ground && name !== 'drum')
        ) {
            stay(name);
            return true;
        }
        return false;
    }

    function roost(actor: Group, now: number) {
        // Only a hollow or a trunk is a place to sleep through.
        const bed = (perch: WinterPerch) =>
            perch.lookout !== undefined || perch.trunk !== undefined;
        if (!bed(spot) && !flyToAny(actor, perchSpots(bed), now)) return false;
        const last = queue.at(-1);
        const at = last?.kind === 'fly' ? last.to : spot;
        if (at.lookout && !inside) stay('enter');
        stay('doze');
        return true;
    }

    const sleepsNow = () =>
        species === 'WinterOwl'
            ? !garden.night
            : species === 'WinterWoodpecker' && garden.night;

    function plan(
        actor: Group,
        age: number,
        now: number,
        visitor: WinterMoment['visitor'],
    ) {
        const asked = forced;
        forced = undefined;
        if (!asked && sleepsNow() && roost(actor, now)) return;
        if (inside) {
            forced = asked;
            stay('leave');
            return;
        }
        if (asked && goTo(actor, asked, now)) return;
        if (visitor && age >= reactAt && near(visitor, 3.5)) {
            reactAt = age + 12;
            if (species === 'WinterRobin') {
                // A robin follows the gardener for what the spade turns up.
                const close = groundSpots().filter(({ position }) => {
                    const gap = Math.hypot(
                        position.x - visitor.x,
                        position.z - visitor.z,
                    );
                    return gap > 0.8 && gap < 1.8;
                });
                const next = flyToAny(actor, close, now);
                if (next) {
                    stay('peck');
                    stay('sing');
                    return;
                }
            }
        }
        // With no house to sleep in, a robin only naps between its rounds.
        napped =
            species === 'WinterRobin' &&
            garden.night &&
            !napped &&
            goTo(actor, 'doze', now);
        if (napped) return;
        const done = take((name) => goTo(actor, name, now) || undefined);
        if (!done) stay('idle');
    }

    /** It opens one eye at whoever walks by its house or drums on it. */
    const disturbed = (visitor: WinterMoment['visitor']) =>
        (visitor !== undefined && near(visitor, 3)) ||
        world
            .getSpeciesPresences('WinterWoodpecker')
            .some(
                ({ behavior, position }) =>
                    behavior === 'drum' && near(position, 1.1),
            );

    const near = ({ x, z }: { x: number; z: number }, distance: number) =>
        Math.hypot(spot.position.x - x, spot.position.z - z) < distance;

    function sample(
        actor: Group,
        age: number,
        { now = age, visitor, command, contacts }: WinterMoment = {},
    ): WinterRoamSample | undefined {
        if (!here) return;
        // The clock stops while nobody can see the garden.
        if (age < lastAge || age - lastAge > 2) {
            start += age - lastAge;
            reactAt += age - lastAge;
        }
        const delta = Math.max(0, age - lastAge);
        lastAge = age;
        peek = MathUtils.damp(
            peek,
            inside && disturbed(visitor) ? 0.75 : 0,
            9,
            delta,
        );
        const asked = winterActs[species].find((name) => name === command);
        if (asked) forced = asked;
        const [running] = queue;
        const startled =
            species === 'WinterWoodpecker' &&
            visitor !== undefined &&
            near(visitor, 1.4) &&
            age >= reactAt;
        const called =
            species === 'WinterRobin' &&
            visitor !== undefined &&
            near(visitor, 3.5) &&
            age >= reactAt;
        const waking =
            running?.kind === 'act' && running.name === 'doze' && !sleepsNow();
        if (
            running?.kind === 'act' &&
            (asked || startled || called || (waking && species === 'WinterOwl'))
        ) {
            if (startled) reactAt = age + 10;
            const ease =
                running.name === 'climb' ||
                running.name === 'enter' ||
                running.name === 'leave'
                    ? undefined
                    : winterActEase(running.name);
            queue.length = 1;
            if (ease !== undefined)
                running.duration = Math.min(
                    running.duration,
                    age - start + ease,
                );
        }
        for (let i = 0; i < 4; i++) {
            const [current] = queue;
            if (!current) {
                // The actor still stands where the last act left it.
                plan(actor, age, now, visitor);
                continue;
            }
            if (age - start < current.duration) break;
            start += current.duration;
            queue.shift();
            if (current.kind === 'fly') {
                spot = current.to;
                climbed = 0;
                inside = false;
            } else if (current.name === 'climb') climbed = 3;
            else if (current.name === 'enter') inside = true;
            else if (current.name === 'leave') inside = false;
            pose(actor, queue[0], 0, contacts);
        }
        return pose(actor, queue[0], Math.max(0, age - start), contacts);
    }

    function pose(
        actor: Group,
        current: Flight | Stay | undefined,
        time: number,
        contacts?: WoodpeckerContacts,
    ): WinterRoamSample {
        if (current?.kind === 'fly') {
            actor.rotation.set(0, 0, 0, 'YXZ');
            const { flight } = current.path(actor, time);
            actor.rotation.x =
                current.pitch * (1 - MathUtils.smoothstep(time, 0, 0.35));
            return { behavior: 'flight', perched: true, flight };
        }
        actor.position.copy(spot.position);
        actor.rotation.set(0, spot.yaw, 0, 'YXZ');
        const perched = !spot.ground;
        const name = current?.name ?? 'idle';
        if (spot.trunk)
            holdWoodpecker(
                actor,
                spot,
                name === 'climb' ? (time - 1) / 1.16 : climbed,
                // It leans in as its feet take hold.
                climbed ? 1 : MathUtils.smoothstep(time, 0, 0.35),
                contacts,
            );
        const climb = spot.trunk !== undefined;
        if (name === 'climb') return { behavior: name, perched, climb };
        if (spot.lookout && (name === 'enter' || name === 'leave' || inside)) {
            const elapsed =
                name === 'enter'
                    ? hollowSeconds - time
                    : name === 'leave'
                      ? time
                      : 0.9;
            const { arc } = peekOwl(
                actor,
                spot,
                spot.lookout,
                // It stays at the opening, where its face shows.
                Math.max(0.9, elapsed),
            );
            if (name !== 'doze')
                return {
                    behavior: name,
                    perched,
                    flight: arc * 0.62,
                    gaze: 0,
                };
        }
        if (name === 'enter' || name === 'leave')
            return { behavior: name, perched };
        const act = sampleWinterAct(name, time, current?.duration ?? 1);
        if (name === 'hop') hopInRing(actor, spot.yaw, act.progress);
        return {
            behavior: name,
            perched,
            climb,
            act,
            peek: name === 'doze' ? peek * act.amount : 0,
        };
    }

    function update(next: WinterBirdGarden) {
        const moved = !here || !next.home.equals(here.home);
        const turned = next.heading !== here?.heading;
        if (here && next.claims !== here.claims) here.claims.release(id);
        garden = here = next;
        if (moved) return goHome();
        const stands = (at: Spot) =>
            at.ground
                ? at.position.equals(garden.home) ||
                  garden.ground.cells
                      .get(winterCellKey(at.position))
                      ?.equals(at.position)
                : garden.perches.some(
                      ({ blockId, position, yaw }) =>
                          blockId === at.blockId &&
                          position.equals(at.position) &&
                          yaw === at.yaw,
                  );
        const [current] = queue;
        const target = current?.kind === 'fly' ? current.to : spot;
        // With its landing gone it starts over, from a tile that is its own.
        if (!stands(target)) return goHome();
        // The player turned it. On a perch the perch decides how it sits.
        if (turned && spot.ground && current?.kind !== 'fly') {
            spot = groundSpot(spot.position, next.heading);
            queue = [];
            start = lastAge;
            stay('idle');
        }
    }

    function goHome() {
        queue = [];
        start = lastAge;
        climbed = 0;
        inside = false;
        spot = homeSpot();
        garden.claims.claim(id, [winterCellKey(spot.position)]);
        stay('idle', 1.1);
    }

    return {
        sample,
        /** Takes an edited garden, or the first one. */
        update,
        /** Gives its landing back. The next `update` starts over from home. */
        release() {
            here?.claims.release(id);
            here = undefined;
            world.removeActor(id);
        },
        targetId() {
            const [current] = queue;
            return targetOf(current?.kind === 'fly' ? current.to : spot);
        },
    };
}

export type WinterBirdRoam = ReturnType<typeof createWinterBirdRoam>;

/** Six little hops round in a ring that ends where it began. */
function hopInRing(actor: Group, yaw: number, progress: number) {
    const hops = 6;
    const hop = Math.min(hops - 1e-6, progress * hops);
    const share = hop % 1;
    const turn =
        (2 *
            Math.PI *
            (Math.floor(hop) + MathUtils.smoothstep(share, 0.15, 0.85))) /
        hops;
    const radius = 0.15;
    const side = radius * (1 - Math.cos(turn));
    const ahead = radius * Math.sin(turn);
    actor.position.x += side * Math.cos(yaw) + ahead * Math.sin(yaw);
    actor.position.z += ahead * Math.cos(yaw) - side * Math.sin(yaw);
    actor.position.y += 0.065 * 4 * share * (1 - share);
    actor.rotation.y = yaw + turn;
}
