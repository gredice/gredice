import { type Group, MathUtils, type Mesh } from 'three';
import type { WinterAct } from './winterRoutine';

/** The joints of `winterRig.ts` that an act can pose, with their rest pose set. */
export type WinterJoints = {
    /** The carrier of every other joint. */
    body: Group;
    /** The body's own shell, which stretches without moving the joints. */
    shell: Mesh;
    head: Mesh;
    legs: { left: Mesh; right: Mesh; backL?: Mesh; backR?: Mesh };
    wings?: { left: Mesh; right: Mesh };
    ears?: { left: Mesh; right: Mesh };
    tail?: Mesh;
    /** Shuts the eyes by this share. */
    close(amount: number): void;
};

// How far the belly is above the ground and how long and how wide each kind
// of leg is, from the exported models.
const legSpecs = {
    WinterFox: { belly: 0.055, length: 0.211, foot: 0.055 },
    WinterReindeer: { belly: 0.2, length: 0.412, foot: 0.075 },
    WinterRoeDeer: { belly: 0.2, length: 0.385, foot: 0.05 },
    WinterStoat: { belly: 0.04, length: 0.083, foot: 0.03 },
};

export type ActingWalker = keyof typeof legSpecs;

/**
 * How far a straight leg leans so that its foot stays on the ground while its
 * hip comes down by `drop`. A flat foot first rises onto its edge, which only
 * lifts the hip, so a small drop tucks the leg into the body instead.
 */
export function leanForDrop(drop: number, length: number, foot: number) {
    const edge = Math.atan2(foot, length);
    const reach = Math.hypot(length, foot);
    const lean =
        edge + Math.acos(MathUtils.clamp((length - drop) / reach, -1, 1));
    // Upright until the drop can carry the foot over its edge.
    return lean * MathUtils.smoothstep(drop, 0, 0.35 * foot);
}

const wave = (time: number, perSecond: number, phase = 0) =>
    Math.sin(2 * Math.PI * perSecond * time + phase);
const ease = (value: number, from: number, to: number) =>
    MathUtils.smoothstep(value, from, to);

/**
 * Tips the body about the hips of `about` and keeps the `planted` legs upright
 * on the ground, as far as those hips stay where they are.
 */
function tip(
    { body }: WinterJoints,
    angle: number,
    about: Mesh,
    planted: Mesh[],
) {
    const { y, z } = about.position;
    const sine = Math.sin(angle);
    const cosine = Math.cos(angle);
    body.rotation.x += angle;
    body.position.y += y - (y * cosine - z * sine);
    body.position.z += z - (y * sine + z * cosine);
    for (const leg of planted) leg.rotation.x -= angle;
}

/** Poses a fox, a deer or a stoat for an act, on top of its rest pose. */
export function poseWalkerAct(
    joints: WinterJoints,
    species: ActingWalker,
    act: WinterAct,
    air: number,
) {
    const { body, head, ears, tail } = joints;
    const { left, right, backL, backR } = joints.legs;
    if (!backL || !backR) return;
    const { amount, time, progress } = act;
    const spec = legSpecs[species];
    const hips = left.position.z - backL.position.z;
    const lean = (drop: number) => leanForDrop(drop, spec.length, spec.foot);
    const hind = [backL, backR];
    const front = [left, right];

    function feed(share: number) {
        // Down on one forward and one trailing foreleg, like a deer at grass.
        const angle = 0.35 * share;
        tip(joints, angle, joints.legs.backL ?? left, hind);
        const step = lean(hips * Math.sin(angle));
        left.rotation.x += -step - angle;
        right.rotation.x += step - angle;
        head.rotation.x += share * (0.98 + 0.06 * wave(time, 1.4));
        head.position.z += 0.02 * share;
        head.rotation.y *= 1 - share;
        if (ears) {
            ears.left.rotation.z += 0.2 * share * Math.max(0, wave(time, 0.7));
            ears.right.rotation.z -= 0.2 * share * Math.max(0, wave(time, 0.5));
        }
    }

    function sinkTo(drop: number) {
        // Fold all four legs in under the belly as it comes down.
        body.position.y -= drop;
        const fold = lean(drop);
        for (const leg of front) leg.rotation.x += fold;
        for (const leg of hind) leg.rotation.x -= fold;
    }

    function tilt(period: number, share: number) {
        // One ear to the ground, then the other, with a pause on each.
        const swing = MathUtils.clamp(1.8 * wave(time, 1 / period), -1, 1);
        head.rotation.z += 0.36 * share * swing;
    }

    switch (act.name) {
        case 'graze':
            feed(amount);
            break;
        case 'dig': {
            // A reindeer clears the snow with a forefoot, then eats.
            const eat = ease(progress, 0.38, 0.5);
            const scrape = amount * (1 - eat);
            const kick = wave(time, 1.5);
            right.rotation.x += scrape * (-0.42 + 0.4 * kick);
            right.position.y +=
                scrape * 0.06 * Math.max(0, wave(time, 1.5, -Math.PI / 2));
            head.rotation.x += 0.5 * scrape;
            head.rotation.y *= 1 - scrape;
            feed(amount * eat);
            break;
        }
        case 'shake': {
            // Two quick shakes, hard enough to ring the bell on its collar.
            const burst = amount * Math.abs(wave(time, 0.55)) ** 0.6;
            head.rotation.z += 0.3 * burst * wave(time, 3.1);
            head.rotation.y += 0.12 * burst * wave(time, 3.1, 1);
            head.rotation.x += 0.12 * burst;
            if (ears) {
                ears.left.rotation.z -= 0.45 * burst * wave(time, 3.1, -0.9);
                ears.right.rotation.z -= 0.45 * burst * wave(time, 3.1, -0.9);
            }
            break;
        }
        case 'prance': {
            // Up on its hind legs twice, paddling with the front ones.
            const up = amount * Math.abs(wave(time, 1 / 2.8)) ** 0.8;
            const angle = -0.46 * up;
            tip(joints, angle, backL, hind);
            left.rotation.x += up * (-0.55 + 0.3 * wave(time, 2));
            right.rotation.x += up * (-0.55 - 0.3 * wave(time, 2));
            head.rotation.x += 0.2 * up;
            if (tail) tail.rotation.x += 0.4 * up;
            break;
        }
        case 'bow':
            // Two slow nods to the player, then a look.
            head.rotation.x +=
                amount * 0.62 * Math.max(0, Math.sin(progress * 4 * Math.PI)) -
                0.1 * amount;
            head.rotation.y *= 1 - amount;
            break;
        case 'lie': {
            sinkTo(spec.belly * amount);
            const drowsy = amount * ease(wave(time, 0.11, -1), -0.1, 0.6);
            head.rotation.x += 0.12 * amount + 0.2 * drowsy;
            head.rotation.y *= 1 - 0.6 * drowsy;
            // It chews the cud while it is awake.
            head.rotation.z += 0.04 * amount * (1 - drowsy) * wave(time, 1.2);
            joints.close(drowsy);
            break;
        }
        case 'listen':
            // Head high, ears turning, one foreleg lifted and held.
            head.rotation.x += -0.2 * amount;
            head.rotation.y = amount * 0.5 * wave(time, 0.22);
            right.rotation.x -= 0.62 * amount;
            right.position.y += 0.05 * amount;
            if (ears) {
                ears.left.rotation.z += 0.42 * amount;
                ears.right.rotation.z -= 0.42 * amount;
                ears.left.rotation.y += 0.45 * amount * wave(time, 0.45);
                ears.right.rotation.y += 0.45 * amount * wave(time, 0.37, 1);
            }
            break;
        case 'pronk':
            // Stiff legs, tail up: the deer springs straight into the air.
            left.rotation.x -= 0.3 * air;
            right.rotation.x -= 0.3 * air;
            backL.rotation.x += 0.34 * air;
            backR.rotation.x += 0.34 * air;
            head.rotation.x -= 0.14 * amount;
            if (tail) tail.rotation.x += 0.75 * amount;
            break;
        case 'sniff':
            head.rotation.x += 0.62 * amount;
            head.rotation.y = amount * 0.34 * wave(time, 0.8);
            if (tail) tail.rotation.y += 0.16 * amount * wave(time, 1.1);
            break;
        case 'sit': {
            // Haunches down between the forelegs, and a puzzled look.
            const angle = -0.36 * amount;
            tip(joints, angle, left, front);
            const tuck = lean(hips * Math.sin(-angle));
            for (const leg of hind) leg.rotation.x += -tuck - angle;
            head.rotation.x += 0.3 * amount;
            head.rotation.y *= 1 - amount;
            tilt(3.2, amount);
            if (tail) tail.rotation.y += 0.3 * amount * wave(time, 0.5);
            break;
        }
        case 'stretch': {
            // The long stretch after a nap: chest down, rump up, a yawn.
            const angle = 0.3 * amount;
            tip(joints, angle, backL, hind);
            const reach = lean(hips * Math.sin(angle));
            for (const leg of front) leg.rotation.x += -reach - angle;
            head.rotation.x -= 0.5 * amount;
            joints.close(amount * ease(amount, 0.5, 1));
            if (tail) tail.rotation.x += 0.5 * amount;
            break;
        }
        case 'pounce': {
            // Ears on a mouse under the snow, a wiggle, and in it goes.
            const hunt = 1 - ease(time, 1.75, 1.9);
            tilt(1.15, hunt * ease(time, 0.15, 0.4));
            head.rotation.x += 0.24 * hunt * amount;
            const crouch =
                ease(time, 1.15, 1.45) * (1 - ease(time, 1.82, 1.95));
            sinkTo(0.05 * crouch);
            body.position.x += 0.012 * crouch * wave(time, 3.4);
            const leap = ease(time, 1.9, 2.05) * (1 - ease(time, 3.75, 4.2));
            for (const leg of front) leg.rotation.x -= 0.75 * leap;
            for (const leg of hind) leg.rotation.x += 0.6 * leap;
            // Head under the snow, it kicks and wags until it lets go.
            const dug = ease(time, 2.5, 2.65) * (1 - ease(time, 3.6, 3.8));
            backL.rotation.x += 0.28 * dug * wave(time, 2.4);
            backR.rotation.x -= 0.28 * dug * wave(time, 2.4);
            if (tail) {
                tail.rotation.x += 0.35 * leap;
                tail.rotation.y +=
                    0.4 * dug * wave(time, 2.8) +
                    0.3 * crouch * wave(time, 3.4);
            }
            // Out again, with snow to shake off its face.
            const shake = ease(time, 4.1, 4.2) * amount;
            head.rotation.z += 0.26 * shake * wave(time, 4.2);
            head.rotation.y *= hunt;
            break;
        }
        case 'stand':
        case 'burrow': {
            const up = act.name === 'stand' ? amount : 0;
            if (up === 0) {
                for (const leg of front) leg.rotation.x += 0.5 * air;
                for (const leg of hind) leg.rotation.x += 0.5 * air;
                break;
            }
            // Bolt upright on its hind feet, paws dangling, looking round.
            const angle = -1.12 * up;
            tip(joints, angle, backL, hind);
            for (const leg of front) leg.rotation.x += 0.55 * up;
            head.rotation.x += 1.02 * up;
            head.rotation.y +=
                0.75 * up * MathUtils.clamp(1.5 * wave(time, 0.3), -1, 1);
            if (tail) tail.rotation.x += 1.02 * up;
            break;
        }
        case 'dance':
            for (const leg of front) leg.rotation.x -= 0.7 * air;
            for (const leg of hind) leg.rotation.x += 0.7 * air;
            head.rotation.x -= 0.3 * air;
            head.rotation.y += 0.4 * amount * wave(time, 1.4);
            if (tail) tail.rotation.x += 0.7 * amount;
            break;
    }
}

/** Poses a bird or the penguin for an act, on top of its rest pose. */
export function poseBirdAct(joints: WinterJoints, act: WinterAct) {
    const { body, shell, head, wings, tail } = joints;
    const { left, right } = joints.legs;
    if (!wings) return;
    const { amount, time, progress } = act;
    const spread = (angleL: number, angleR = angleL) => {
        wings.left.rotation.z += angleL;
        wings.right.rotation.z -= angleR;
    };
    const puff = (share: number) => {
        shell.scale.x *= 1 + share;
        shell.scale.y *= 1 + 0.4 * share;
        shell.scale.z *= 1 + share;
    };
    switch (act.name) {
        case 'peck': {
            const beat = Math.max(0, wave(time, 1.6)) ** 2;
            tip(joints, amount * (0.12 + 0.4 * beat), left, [left, right]);
            head.rotation.x += amount * (0.2 + 0.45 * beat);
            head.rotation.y *= 1 - amount;
            if (tail) tail.rotation.x += 0.3 * amount * beat;
            break;
        }
        case 'sing': {
            // Chest out and beak up, a trill and a breath.
            const trill = Math.max(0, wave(time, 0.6)) ** 0.5;
            head.rotation.x -= amount * (0.42 + 0.14 * trill);
            head.rotation.y *= 1 - 0.5 * amount;
            head.rotation.z += 0.08 * amount * trill * wave(time, 4);
            puff(amount * (0.03 + 0.05 * trill * (0.6 + 0.4 * wave(time, 5))));
            if (tail)
                tail.rotation.x += 0.22 * amount * trill * wave(time, 2.5);
            break;
        }
        case 'fluff': {
            // Round as a ball against the cold, after a good shake.
            const shake = amount * (1 - ease(time, 0.7, 1.1));
            puff(0.13 * amount);
            head.position.y -= 0.02 * amount;
            head.rotation.z += 0.18 * shake * wave(time, 5);
            spread(amount * 0.16 + 0.12 * shake * wave(time, 5));
            joints.close(0.55 * amount * ease(time, 1.4, 2.2));
            break;
        }
        case 'hop':
            spread(0.15 * amount);
            break;
        case 'hunt': {
            // Over a mouse it caught: wings half spread, looking round.
            spread(amount * (0.85 + 0.05 * wave(time, 2)));
            tip(joints, 0.16 * amount, left, [left, right]);
            head.rotation.x +=
                amount * 0.5 * ease(wave(time, 0.5, 0.6), -0.2, 0.4);
            break;
        }
        case 'bob': {
            // An owl measures the distance by moving its head.
            head.position.x += 0.045 * amount * wave(time, 0.5);
            head.position.y -= 0.03 * amount * Math.abs(wave(time, 0.5));
            head.rotation.y *= 1 - amount;
            break;
        }
        case 'stretch': {
            // One wing right out, then the other.
            const first = amount * (1 - ease(progress, 0.46, 0.54));
            const second = amount - first;
            spread(1.6 * first, 1.6 * second);
            head.rotation.y = 0.55 * (second - first);
            body.rotation.z += 0.05 * (second - first);
            break;
        }
        case 'hoot': {
            // Hu-huu: one short, one long.
            const call =
                ease(progress, 0.16, 0.22) -
                ease(progress, 0.28, 0.34) +
                ease(progress, 0.42, 0.5) -
                ease(progress, 0.76, 0.86);
            puff(amount * (0.03 + 0.09 * call));
            head.rotation.x += 0.16 * amount * call;
            head.rotation.y *= 1 - amount;
            head.position.y -= 0.012 * amount * call;
            break;
        }
        case 'preen': {
            // It tucks its beak under a wing and tidies the feathers.
            head.rotation.y = amount * 1.15;
            head.rotation.x += amount * (0.34 + 0.12 * wave(time, 2.2));
            spread(0.24 * amount, 0.04 * amount);
            break;
        }
        case 'doze':
            head.position.y -= 0.015 * amount;
            head.rotation.x += 0.16 * amount;
            head.rotation.y *= 1 - amount;
            puff(0.04 * amount);
            joints.close(amount);
            break;
        case 'drum': {
            // A roll fast enough to carry, then it listens for an answer.
            const roll = ease(wave(time, 0.6), 0, 0.3) * amount;
            const hit = roll * Math.max(0, wave(time, 7));
            head.rotation.x += 0.53 * hit;
            head.position.z += 0.04 * hit;
            break;
        }
        case 'listen':
            head.rotation.z += 0.42 * amount;
            head.rotation.y += 0.3 * amount;
            head.rotation.x -= 0.1 * amount;
            break;
        case 'flap': {
            // Up on its toes, wings out, trying once more to fly.
            const beat = wave(time, 2.6);
            spread(amount * (1.05 + 0.5 * beat));
            head.rotation.x -= 0.36 * amount;
            head.rotation.y *= 1 - amount;
            shell.scale.y *= 1 + 0.02 * amount * beat;
            break;
        }
        case 'wave': {
            // One flipper up for the player.
            spread(amount * (2.05 + 0.32 * wave(time, 1.7)), 0);
            head.rotation.z -= 0.14 * amount;
            head.rotation.x -= 0.08 * amount;
            head.rotation.y *= 1 - amount;
            break;
        }
        case 'spin':
            spread(1.1 * amount);
            head.rotation.x -= 0.16 * amount;
            head.rotation.y *= 1 - amount;
            break;
        case 'flop':
            // Flat on its belly, it paddles with everything it has.
            spread(
                0.2 * amount * wave(time, 2.6),
                -0.2 * amount * wave(time, 2.6),
            );
            break;
    }
}
