import { type Group, MathUtils, Vector3 } from 'three';
import { flopPenguin, slidePenguin } from './penguinSlide';
import {
    isWinterEdge,
    type WinterClaims,
    type WinterGround,
    type WinterStep,
    winterCellKey,
    winterDirections,
    winterReach,
    winterRoute,
    winterTargetBeside,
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
    blendYaw,
    planWinterLeg,
    type WinterWalk,
    type WinterWalker,
    walkWinterAnimal,
    winterLegStart,
    winterTurn,
} from './winterWalk';

// An animal roams this far from the tile it was placed on, and this far in
// one go, so it keeps to its own corner of a large garden.
const homeRange = 8;
const strollRange = 4;

type Place = {
    /** Where to walk first. */
    step: WinterStep;
    /** Which way to face there; the way it came when left out. */
    look?: number;
    /** Where the act itself ends up, for one that covers ground. */
    to?: Vector3;
    leap?: boolean;
    /** Head down on the trail all the way there. */
    trailing?: boolean;
};

type Leg = {
    kind: 'walk';
    walk: WinterWalk;
    duration: number;
    trailing: boolean;
};
type Stop = {
    kind: 'act';
    name: WinterActName;
    duration: number;
    from: Vector3;
    to: Vector3;
    heading: number;
    look: number;
    /** A slide that starts on a snow bank beside the ice. */
    bank?: boolean;
};

export type WinterRoamGarden = {
    ground: WinterGround;
    home: Vector3;
    heading: number;
    claims: WinterClaims;
};

const towards = (from: Vector3, to: { x: number; z: number }) =>
    Math.atan2(to.x - from.x, to.z - from.z);

// What each animal does about a player who comes this close, and how long it
// is before it does so again. The shy ones keep moving away from a player who
// follows them; the others greet one now and then and get on with their day.
const reactions: Partial<
    Record<
        WinterWalker,
        { act: WinterActName; distance: number; cooldown: number }
    >
> = {
    WinterFox: { act: 'sit', distance: 2.4, cooldown: 28 },
    WinterPenguin: { act: 'wave', distance: 3.4, cooldown: 30 },
    WinterReindeer: { act: 'bow', distance: 2.2, cooldown: 28 },
    WinterRoeDeer: { act: 'listen', distance: 1.8, cooldown: 2 },
    WinterStoat: { act: 'burrow', distance: 1.6, cooldown: 6 },
};

/**
 * One animal on foot. It walks a little way, does something there and walks
 * on, all from its own seed, so two of a kind never move in step. `update`
 * takes an edited garden without sending the animal home, unless its plan has
 * lost the ground under it.
 */
export function createWinterGroundRoam(
    species: WinterWalker,
    id: string,
    seed = hashWinterSeed(id),
) {
    const random = createWinterRandom(seed);
    const take = createActDeck(winterActs[species], random);
    let garden: WinterRoamGarden | undefined;
    let ground: WinterGround;
    let claims: WinterClaims;
    let home = new Vector3();
    let at = home;
    let heading = 0;
    let queue: (Leg | Stop)[] = [];
    let start = 0;
    let lastAge = 0;
    let reactAt = 0;
    let forced: WinterActName | undefined;
    const spot = new Vector3();
    // Where the last sample left it. The actor itself is back home by the next.
    const stood = new Vector3();

    const free = (key: string) => claims.isFree(key, id);
    const standsOn = (cells: Set<string>, point: Vector3) =>
        cells.has(winterCellKey(point));

    function settle(point: Vector3, yaw: number) {
        at = point.clone();
        stood.copy(at);
        heading = yaw;
        claims.claim(id, [winterCellKey(at)]);
    }

    function stop(
        name: WinterActName,
        look = heading,
        to = at,
        duration = winterActSeconds(name, random),
    ): Stop {
        return {
            kind: 'act',
            name,
            duration,
            from: at.clone(),
            to: to.clone(),
            heading,
            look,
        };
    }

    function goHome(yaw: number) {
        queue = [];
        start = lastAge;
        settle(home, yaw);
        queue.push(stop('idle', heading, at, 0.85));
    }

    /** Whether stopping here would shut another animal in. */
    function blocksWay({ x, z }: Vector3) {
        const here = winterCellKey({ x, z });
        return winterDirections.some(([dx, dz]) => {
            const next = { x: x + dx, z: z + dz };
            if (free(winterCellKey(next))) return false;
            return !winterDirections.some(([nx, nz]) => {
                const way = winterCellKey({ x: next.x + nx, z: next.z + nz });
                return way !== here && ground.cells.has(way);
            });
        });
    }

    /** The cells it can walk to from here, the one it stands on first. */
    function reach(range = strollRange) {
        return winterReach(
            ground,
            at,
            range,
            (key, point) =>
                free(key) &&
                Math.abs(point.x - home.x) + Math.abs(point.z - home.z) <=
                    homeRange,
        ).filter(({ point, distance }) => !distance || !blocksWay(point));
    }

    function pick(steps: WinterStep[]) {
        // It moves on whenever there is anywhere else to go.
        const elsewhere = steps.filter((step) => step.distance > 0);
        const from = elsewhere.length ? elsewhere : steps;
        return from[Math.floor(random() * from.length)];
    }

    /**
     * Nothing grows on the ice, and it makes a cold bed. Without another dry
     * place to go to, an animal that could walk on does something else.
     */
    function pickOffIce(steps: WinterStep[]) {
        const dry = steps.filter(({ point }) => !standsOn(ground.ice, point));
        const moves = dry.some(({ distance }) => distance > 0);
        return moves || steps.length === 1 ? pick(dry) : undefined;
    }

    /** The straight line of free cells from a point, for a leap or a slide. */
    function line(
        from: Vector3,
        [dx, dz]: readonly [number, number],
        cells: Set<string>,
    ) {
        const points: Vector3[] = [];
        for (let i = 1; i <= homeRange; i++) {
            const key = winterCellKey({
                x: from.x + dx * i,
                z: from.z + dz * i,
            });
            const point = ground.cells.get(key);
            if (
                !point ||
                !cells.has(key) ||
                !free(key) ||
                Math.abs(point.y - from.y) > 0.001
            )
                break;
            points.push(point);
        }
        return points;
    }

    /**
     * The way to face at the end of a walk: onward, or else the nearest
     * quarter turn with no prop or neighbour where a lowered head would go.
     */
    function openLook({ point, previous }: WinterStep) {
        const onward = previous ? towards(previous.point, point) : heading;
        const turn = ([dx, dz]: readonly [number, number]) =>
            Math.abs(blendYaw(0, Math.atan2(dx, dz) - onward, 1));
        const open = winterDirections.filter(([dx, dz]) => {
            const key = winterCellKey({ x: point.x + dx, z: point.z + dz });
            const next = ground.cells.get(key);
            return next
                ? next.y < point.y + 0.001 && free(key)
                : !ground.occupied.has(key);
        });
        if (!open.length) return;
        const [dx, dz] = open.reduce((best, direction) =>
            turn(direction) < turn(best) - 0.001 ? direction : best,
        );
        // Keep a heading between two quarters if the way ahead is clear.
        return turn([dx, dz]) < Math.PI / 4 + 0.001
            ? onward
            : Math.atan2(dx, dz);
    }

    function place(name: WinterActName): Place | undefined {
        const steps = reach();
        const beside = (
            ...kinds: Parameters<typeof winterTargetBeside>[2][]
        ) => {
            const step = pick(
                reach(homeRange).filter((candidate) =>
                    winterTargetBeside(ground, candidate.point, ...kinds),
                ),
            );
            if (!step) return;
            const target = winterTargetBeside(ground, step.point, ...kinds);
            return target && { step, look: towards(step.point, target.point) };
        };
        switch (name) {
            case 'nuzzle':
                return beside('gift');
            case 'browse':
                return beside('pine');
            case 'peek':
                return beside('log', 'drift');
            case 'sleep': {
                // The fox beds down at the edge of the garden, out of the way.
                const far = reach(homeRange).filter(
                    ({ point }) =>
                        isWinterEdge(ground, point) &&
                        !standsOn(ground.ice, point),
                );
                const step = pickOffIce(far.length ? far.slice(-4) : steps);
                return step && { step };
            }
            case 'sniff': {
                const edge = reach(6).filter(
                    (step) =>
                        step.distance > 1 && isWinterEdge(ground, step.point),
                );
                const step = pick(edge.length ? edge : steps);
                return step && { step, trailing: true };
            }
            case 'pounce': {
                const leaps = steps.flatMap((step) =>
                    standsOn(ground.snow, step.point)
                        ? winterDirections.flatMap((direction) => {
                              const [to] = line(
                                  step.point,
                                  direction,
                                  ground.snow,
                              );
                              return to ? [{ step, to }] : [];
                          })
                        : [],
                );
                const leap = leaps[Math.floor(random() * leaps.length)];
                return (
                    leap && {
                        ...leap,
                        look: towards(leap.step.point, leap.to),
                    }
                );
            }
            case 'burrow': {
                const [here, ...others] = steps;
                if (!standsOn(ground.snow, at)) {
                    const bank = pick(
                        others.filter(({ point }) =>
                            standsOn(ground.snow, point),
                        ),
                    );
                    return (
                        bank && { step: bank, to: bank.point, trailing: false }
                    );
                }
                const exit = pick(
                    others.filter(
                        ({ point, distance }) =>
                            distance > 1 && standsOn(ground.snow, point),
                    ),
                );
                return (
                    exit && {
                        step: here,
                        to: exit.point,
                        look: towards(at, exit.point),
                    }
                );
            }
            case 'slide': {
                // The longest clear stretch of ice from anywhere close by. A
                // slide off a snow bank needs two ice tiles beyond it.
                let best: (Place & { to: Vector3; length: number }) | undefined;
                for (const step of reach(homeRange))
                    for (const direction of winterDirections) {
                        const run = line(step.point, direction, ground.ice);
                        const least = standsOn(ground.ice, step.point) ? 1 : 2;
                        const to = run.at(-1);
                        if (!to || run.length < least) continue;
                        const score = run.length - step.distance * 0.4;
                        if (best && score <= best.length) continue;
                        best = {
                            step,
                            to,
                            look: towards(step.point, to),
                            length: score,
                        };
                    }
                return best;
            }
            case 'spin': {
                const step = pick(
                    reach(homeRange).filter(({ point }) =>
                        standsOn(ground.ice, point),
                    ),
                );
                return step && { step };
            }
            case 'graze':
            case 'dig':
            case 'lie': {
                const step = pickOffIce(steps);
                return step && { step, look: openLook(step) };
            }
            default: {
                const step = pick(steps);
                return step && { step, look: openLook(step) };
            }
        }
    }

    function begin(name: WinterActName, spotted: Place) {
        const { step, look, to, leap = false, trailing = false } = spotted;
        const keys = winterRoute(step).map(winterCellKey);
        if (to) {
            // Everything between take-off and landing is taken too.
            const count = Math.round(
                Math.abs(to.x - step.point.x) + Math.abs(to.z - step.point.z),
            );
            for (let i = 1; i <= count; i++)
                keys.push(
                    winterCellKey(spot.lerpVectors(step.point, to, i / count)),
                );
        }
        claims.claim(id, keys);
        let facing = heading;
        if (step.distance > 0) {
            const walk = planWinterLeg(
                species,
                winterRoute(step),
                heading,
                look,
                leap,
            );
            queue.push({
                kind: 'walk',
                walk,
                trailing,
                duration: winterTurn.before + walk.duration + winterTurn.after,
            });
            facing = walk.look;
        }
        const act = stop(name, look ?? facing, to ?? step.point);
        act.from.copy(step.point);
        act.heading = facing;
        if (name === 'slide') {
            act.duration = 1.3 + 0.65 * act.from.distanceTo(act.to);
            act.bank = !standsOn(ground.ice, act.from);
        }
        if (name === 'burrow')
            act.duration = burrowSeconds(act.from.distanceTo(act.to));
        queue.push(act);
        // A fox gets up from a nap with a long stretch.
        if (name === 'sleep') {
            const wake = stop('stretch', act.look, act.to);
            wake.from.copy(act.to);
            wake.heading = act.look;
            queue.push(wake);
        }
    }

    function react(visitor: { x: number; z: number }) {
        const reaction = reactions[species];
        if (!reaction) return false;
        const facing = towards(at, visitor);
        if (species === 'WinterPenguin') {
            // It waddles over to say hello, up to one tile away.
            const near = reach().reduce((best, step) =>
                Math.abs(gap(step.point, visitor) - 1.1) <
                Math.abs(gap(best.point, visitor) - 1.1)
                    ? step
                    : best,
            );
            begin('wave', { step: near, look: towards(near.point, visitor) });
            return true;
        }
        if (species === 'WinterRoeDeer' || species === 'WinterStoat') {
            if (species === 'WinterStoat') {
                const hole = place('burrow');
                if (hole?.to && hole.step.distance === 0) {
                    begin('burrow', hole);
                    return true;
                }
            }
            const away = reach(5).reduce((best, step) =>
                gap(step.point, visitor) > gap(best.point, visitor)
                    ? step
                    : best,
            );
            begin(species === 'WinterStoat' ? 'stand' : 'listen', {
                step: away,
                look: towards(away.point, visitor),
                leap: species === 'WinterRoeDeer' && away.distance > 0,
            });
            return true;
        }
        begin(reaction.act, {
            step: { point: at, distance: 0 },
            look: facing,
        });
        return true;
    }

    const gap = (point: Vector3, visitor: { x: number; z: number }) =>
        Math.hypot(point.x - visitor.x, point.z - visitor.z);

    function plan(age: number, visitor: WinterMoment['visitor']) {
        const asked = forced;
        forced = undefined;
        if (asked) {
            const spotted = place(asked);
            if (spotted) return begin(asked, spotted);
        }
        const reaction = reactions[species];
        if (
            visitor &&
            reaction &&
            age >= reactAt &&
            gap(at, visitor) < reaction.distance
        ) {
            reactAt = age + reaction.cooldown;
            if (react(visitor)) return;
        }
        const next = take((name) => {
            const spotted = place(name);
            return spotted && { name, spotted };
        });
        if (next) begin(next.name, next.spotted);
        else queue.push(stop('idle'));
    }

    /** Brings what it is doing to an early but unhurried end. */
    function interrupt(elapsed: number) {
        const [current] = queue;
        if (!current) return;
        queue.length = 1;
        if (current.kind === 'act') {
            // Nobody stops halfway through a leap, a slide or a tunnel.
            if (!current.from.equals(current.to)) return;
            current.duration = Math.min(
                current.duration,
                elapsed + winterActEase(current.name),
            );
            return;
        }
        const { walk } = current;
        const walked = elapsed - winterTurn.before;
        if (species === 'WinterStoat' || walked <= 0) return;
        // Stop at the next tile instead of at the end of the route.
        const count = walk.points.length - 1;
        const next = Math.min(
            count,
            Math.floor((walked / walk.duration) * count) + 1,
        );
        if (next === count) return;
        const short = planWinterLeg(
            species,
            walk.points.slice(0, next + 1),
            walk.heading,
            undefined,
            walk.leap,
        );
        current.walk = short;
        current.duration =
            winterTurn.before + short.duration + winterTurn.after;
    }

    function sample(
        actor: Group,
        age: number,
        { visitor, command }: WinterMoment = {},
    ): WinterRoamSample | undefined {
        if (!garden) return;
        // The clock stops while nobody can see the garden.
        if (age < lastAge || age - lastAge > 2) {
            start += age - lastAge;
            reactAt += age - lastAge;
        }
        lastAge = age;
        const asked = winterActs[species].find((name) => name === command);
        if (asked) forced = asked;
        const reaction = reactions[species];
        if (
            asked ||
            (visitor &&
                reaction &&
                age >= reactAt &&
                queue[0] &&
                !(queue[0].kind === 'act' && queue[0].name === 'sleep') &&
                gap(stood, visitor) < reaction.distance)
        )
            interrupt(age - start);
        for (let i = 0; i < 4; i++) {
            const [current] = queue;
            if (!current) {
                plan(age, visitor);
                continue;
            }
            if (age - start < current.duration) break;
            start += current.duration;
            queue.shift();
            if (current.kind === 'walk') {
                const end = current.walk.points.at(-1);
                if (end) at = end.clone();
                heading = current.walk.look;
            } else {
                at = current.to.clone();
                heading = current.look;
            }
            if (!queue.length) claims.claim(id, [winterCellKey(at)]);
        }
        const [current] = queue;
        if (!current) {
            actor.position.copy(at);
            actor.rotation.set(0, heading, 0, 'YXZ');
            return { behavior: 'idle' };
        }
        const time = Math.max(0, age - start);
        const result =
            current.kind === 'walk'
                ? walking(actor, current, time)
                : acting(actor, current, time);
        stood.copy(actor.position);
        return result;
    }

    function walking(actor: Group, leg: Leg, time: number): WinterRoamSample {
        const motion = walkWinterAnimal(
            actor,
            leg.walk,
            winterLegStart(species) + time,
        );
        if (species === 'WinterPenguin' && motion.moving) {
            motion.stride = 10 * time;
            const sway = 0.15 * Math.sin(motion.stride);
            actor.rotation.order = 'YXZ';
            actor.rotation.z = sway;
            actor.position.y += 0.09 * Math.abs(sway);
        }
        return {
            ...motion,
            rest: 0,
            trail: leg.trailing
                ? MathUtils.smoothstep(time, 0.2, 0.7) *
                  MathUtils.smoothstep(leg.duration - time, 0.1, 0.6)
                : 0,
            walk: leg.walk,
            behavior: leg.walk.leap ? 'bound' : 'walk',
        };
    }

    function acting(actor: Group, act: Stop, time: number): WinterRoamSample {
        actor.position.copy(act.from);
        actor.rotation.set(
            0,
            blendYaw(
                act.heading,
                act.look,
                MathUtils.smoothstep(time, 0, winterTurn.before),
            ),
            0,
            'YXZ',
        );
        const sampled = sampleWinterAct(act.name, time, act.duration);
        const motion = {
            behavior: act.name,
            act: sampled,
            ...moveWinterAct(actor, act, sampled),
        };
        // The curl, the peek and the two reaches toward a target are the
        // poses the rig already knows as a rest.
        if (
            act.name === 'sleep' ||
            act.name === 'peek' ||
            act.name === 'nuzzle' ||
            act.name === 'browse'
        )
            return { ...motion, rest: sampled.amount };
        return motion;
    }

    function update(next: WinterRoamGarden) {
        const moved = !garden || !next.home.equals(garden.home);
        const turned = next.heading !== garden?.heading;
        garden?.claims.release(id);
        garden = next;
        ({ ground, home, claims } = next);
        if (moved) return goHome(next.heading);
        // Carry on when the rest of the plan still has ground under it.
        const route = queue.flatMap((item) =>
            item.kind === 'walk' ? item.walk.points : [item.from, item.to],
        );
        const stands = (point: Vector3) =>
            ground.cells.get(winterCellKey(point))?.y === point.y ||
            point.equals(home);
        if (!stands(at) || !route.every(stands)) return goHome(next.heading);
        claims.claim(id, [at, ...route].map(winterCellKey));
        if (turned) turnTo(next.heading);
    }

    /** The player turned it: it faces that way where it stands. */
    function turnTo(yaw: number) {
        const [current] = queue;
        if (current?.kind === 'act' && current.from.equals(current.to)) {
            heading = yaw;
            queue = [stop('idle', yaw)];
            start = lastAge;
            return;
        }
        // On its way it first comes to a stop.
        interrupt(lastAge - start);
        const last = queue[0];
        if (!last) return;
        const { to, look } =
            last.kind === 'walk'
                ? {
                      to: last.walk.points.at(-1) ?? at,
                      look: last.walk.look,
                  }
                : last;
        const turn = stop('idle', yaw, to);
        turn.from.copy(to);
        turn.heading = look;
        queue.push(turn);
    }

    return {
        sample,
        /** Takes an edited garden, or the first one. */
        update,
        /** Gives its cells back. The next `update` starts over from home. */
        release() {
            garden?.claims.release(id);
            garden = undefined;
        },
        targetId: () => `cell-${winterCellKey(at)}`,
    };
}

export type WinterGroundRoam = ReturnType<typeof createWinterGroundRoam>;

// Just deep enough for its tail, so it never shows below a tile at the edge.
const burrowDepth = 0.38;
const burrowTimes = { dive: 0.95, emerge: 0.3, look: 1.3, out: 0.5 };
function burrowSeconds(distance: number) {
    const { dive, emerge, look, out } = burrowTimes;
    return dive + 0.35 + 0.18 * distance + emerge + look + out;
}

/** Eases from 0 to 1 between two moments. */
const between = (time: number, from: number, to: number) =>
    MathUtils.smoothstep(time, from, to);
/** The height of a hop, 0 at both ends and 1 in the middle. */
const arc = (share: number) => 4 * share * (1 - share);

/**
 * Moves the whole animal for the acts that leave the spot: leaps, spins,
 * slides and tunnels. The rig poses its joints from the same act.
 */
function moveWinterAct(
    actor: Group,
    { name, from, to, look, duration, bank }: Stop,
    { time, amount }: { time: number; amount: number },
): Pick<WinterRoamSample, 'dive' | 'moving' | 'stride' | 'air' | 'hidden'> {
    const { position, rotation } = actor;
    switch (name) {
        case 'pronk': {
            // Three springs straight up off all four feet.
            const hop = (time - 0.3) / 0.6;
            if (hop < 0 || hop >= 3) return {};
            const air = arc(hop % 1);
            position.y += 0.3 * air;
            return { air };
        }
        case 'pounce': {
            // Listen, crouch, then dive nose first through the snow.
            const leap = MathUtils.clamp((time - 1.9) / 0.62, 0, 1);
            const pull = between(time, 3.7, 4.25);
            position.lerpVectors(from, to, 0.66 * leap + 0.34 * pull);
            // Deep enough for its whole head, with the hind feet on top.
            const dug = between(leap, 0.75, 1) * (1 - pull);
            position.y += 0.52 * arc(leap) + 0.06 * arc(pull) - 0.15 * dug;
            rotation.x =
                leap === 0
                    ? 0
                    : MathUtils.lerp(-0.55, 1.16, between(leap, 0.1, 1)) *
                      between(leap, 0, 0.12) *
                      (1 - pull);
            return { air: leap > 0 && leap < 1 ? arc(leap) : 0 };
        }
        case 'dance': {
            // The stoat's war dance: twisting hops round in a ring.
            const hop = time / 0.36;
            const air = arc(hop % 1) * amount;
            // Whole turns, so it ends up facing the way it began.
            const turn =
                2 *
                Math.PI *
                Math.round(duration / 1.3) *
                between(time, 0, duration);
            position.x += 0.17 * amount * Math.sin(turn);
            position.z += 0.17 * amount * Math.cos(turn);
            position.y += 0.13 * air;
            rotation.y += turn;
            rotation.z = 0.42 * air * (Math.floor(hop) % 2 === 0 ? 1 : -1);
            return { air };
        }
        case 'burrow': {
            const { dive, emerge, look: gaze, out } = burrowTimes;
            const upAt = duration - out - gaze - emerge;
            if (time < dive) {
                // Up, over and down into its own landing spot.
                const drop = MathUtils.clamp((time - 0.5) / (dive - 0.5), 0, 1);
                position.y +=
                    0.15 * arc(Math.min(1, drop * 1.35)) -
                    burrowDepth * drop ** 3;
                rotation.x = 1.35 * between(drop, 0.15, 0.6);
                return { air: drop > 0 ? 1 : 0 };
            }
            if (time < upAt) {
                const under = between(time, dive, upAt);
                position.lerpVectors(from, to, under);
                position.y -= burrowDepth;
                return { hidden: true };
            }
            // Pop up like a cork, look round from the hole, then hop out.
            position.copy(to);
            rotation.y = look;
            const rise = between(time, upAt, upAt + emerge);
            const leave = between(time, duration - out, duration - 0.05);
            position.y += -0.42 * (1 - rise) + 0.08 * arc(leave);
            rotation.x = -1.3 * (1 - leave);
            return { air: arc(leave) };
        }
        case 'slide': {
            const { dive } = slidePenguin(
                actor,
                from,
                to,
                time / duration,
                bank,
            );
            const stride = 10 * time;
            const sway = 0.15 * Math.sin(stride) * (1 - dive) * amount;
            rotation.z = sway;
            position.y += 0.09 * Math.abs(sway);
            return { dive, moving: true, stride };
        }
        case 'flop': {
            // It trips, lies there kicking and gets up again.
            const dive =
                between(time, 0.35, 0.75) * (1 - between(time, 2.6, 3.2));
            flopPenguin(actor, dive);
            return { dive };
        }
        case 'spin': {
            const turn = between(time, 0.3, duration - 0.3);
            rotation.y += turn * 6 * Math.PI;
            rotation.z = 0.09 * Math.sin(turn * 6 * Math.PI) * amount;
            return {};
        }
        default:
            return {};
    }
}
