import { MathUtils, type Object3D } from 'three';

// What a visiting hedgehog stops for, with how long each takes.
export const hedgehogActSeconds = {
    rummage: 4.5,
    rear: 3.6,
    scratch: 3,
    curl: 5,
};
export type HedgehogAct = keyof typeof hedgehogActSeconds;
const acts: HedgehogAct[] = ['rummage', 'curl', 'rear', 'scratch'];

/** Two different acts for each visit, so two visits in a row share none. */
export function pickHedgehogActs(seed: number, sequence: number) {
    const first = (seed + sequence) % acts.length;
    return [acts[first], acts[(first + 2) % acts.length]] as const;
}

/**
 * How it answers a player who comes close: it rolls up and waits, then peeks
 * out and goes on even if the player is still there. It stays calm for a
 * while after that, so nobody can hold it in place.
 */
export const hedgehogFright = { near: 1, far: 1.5, longest: 7, calm: 8 };

export function createHedgehogFright() {
    let amount = 0;
    let since: number | undefined;
    let calmUntil = -Infinity;
    return {
        /** How far it is rolled up, from 0 to 1. `distance` is to the player. */
        update(now: number, delta: number, distance: number) {
            if (since === undefined) {
                if (now >= calmUntil && distance < hedgehogFright.near)
                    since = now;
            } else if (
                distance > hedgehogFright.far ||
                now - since > hedgehogFright.longest
            ) {
                since = undefined;
                calmUntil = now + hedgehogFright.calm;
            }
            const speed = since === undefined ? -1 / 0.9 : 1 / 0.3;
            amount = MathUtils.clamp(amount + speed * delta, 0, 1);
            return MathUtils.smoothstep(amount, 0, 1);
        },
    };
}

const between = MathUtils.smoothstep;

/**
 * Poses the rig for the acts, which have no clips of their own. The model
 * faces -Z. `reset` puts every pivot back before a clip plays again.
 */
export function createHedgehogPoser(model: Object3D) {
    const find = (name: string) => {
        const node = model.getObjectByName(`Hedgehog_${name}`);
        if (!node) throw new Error(`Missing Hedgehog_${name}`);
        return node;
    };
    const root = find('Root');
    const body = find('BodyPivot');
    const head = find('HeadPivot');
    const legs = [0, 1, 2, 3].map((i) => find(`LegPivot${i}`));
    const rests = [root, body, head, ...legs].map((node) => ({
        node,
        position: node.position.clone(),
        quaternion: node.quaternion.clone(),
        scale: node.scale.clone(),
    }));

    function reset() {
        for (const { node, position, quaternion, scale } of rests) {
            node.position.copy(position);
            node.quaternion.copy(quaternion);
            node.scale.copy(scale);
        }
    }

    /**
     * A spiky ball. The smooth front of the coat turns down to the ground,
     * so spines cover the face, and the head shrinks to fit inside.
     */
    function curl(amount: number) {
        root.position.y -= 0.006 * amount;
        body.rotation.x -= 1.1 * amount;
        body.scale.x *= 1 + 0.08 * amount;
        body.scale.y *= 1 + 0.12 * amount;
        body.scale.z *= 1 - 0.25 * amount;
        head.rotation.x -= amount;
        head.position.z += 0.12 * amount;
        head.scale.multiplyScalar(1 - 0.5 * amount);
        // Its forefeet still show under the ball.
        for (const [i, leg] of legs.entries()) {
            const hind = i < 2;
            leg.position.y += (hind ? 0.03 : 0.006) * amount;
            leg.position.z -= (hind ? 0.07 : 0) * amount;
        }
    }

    /** A fright rolls it up out of whatever it was doing. */
    function pose(act: HedgehogAct | undefined, time: number, fright = 0) {
        reset();
        const duration = act ? hedgehogActSeconds[act] : 0;
        const amount =
            between(time, 0, 0.4) *
            between(duration - time, 0, 0.4) *
            (1 - fright);
        switch (act) {
            case 'rummage': {
                // Nose in the leaves, shuffling left and right.
                root.rotation.y = 0.5 * amount * Math.sin(1.7 * time);
                head.rotation.x -= amount * (0.26 + 0.07 * Math.sin(12 * time));
                head.rotation.y = 0.3 * amount * Math.sin(2.9 * time);
                for (const i of [2, 3]) {
                    const scrape = Math.sin(9 * time + (i === 2 ? 0 : Math.PI));
                    legs[i].rotation.x -= 0.5 * amount * Math.max(0, scrape);
                }
                break;
            }
            case 'rear': {
                // Up on its hind feet with its nose in the air.
                const tilt = 0.5 * amount;
                root.rotation.x = tilt;
                root.position.y += 0.095 * Math.sin(tilt);
                root.position.z += 0.095 * (1 - Math.cos(tilt));
                legs[0].rotation.x -= tilt;
                legs[1].rotation.x -= tilt;
                legs[2].rotation.x += 0.3 * amount;
                legs[3].rotation.x += 0.3 * amount;
                head.rotation.x += amount * (0.05 * Math.sin(13 * time) - 0.05);
                head.rotation.y = 0.45 * amount * Math.sin(1.9 * time);
                break;
            }
            case 'scratch': {
                // Leans over and drums at its flank with one hind foot.
                const kick = Math.sin(24 * time);
                const lean = amount * (0.34 + 0.03 * kick);
                root.rotation.z = -lean;
                root.position.y += 0.06 * Math.sin(lean);
                head.rotation.y = 0.45 * amount;
                head.rotation.z = -0.2 * amount;
                // The near hind foot comes out from under the coat.
                legs[0].position.x -= 0.075 * amount;
                legs[0].position.y += (0.05 + 0.025 * kick) * amount;
                legs[0].position.z -= (0.04 + 0.03 * kick) * amount;
                legs[0].rotation.z -= 1.1 * amount;
                break;
            }
            case 'curl': {
                // Rolls up, rocks from side to side and shakes itself out.
                const ball =
                    between(time, 0.1, 0.6) *
                    (1 - between(time, duration - 1.5, duration - 0.8));
                curl(ball);
                const rock = 0.2 * ball * Math.sin(2.6 * time);
                const shake =
                    0.14 *
                    Math.sin(34 * time) *
                    between(time, duration - 0.8, duration - 0.6) *
                    (1 - between(time, duration - 0.25, duration));
                root.rotation.z = rock + shake;
                root.position.x -= 0.1 * rock;
                break;
            }
        }
        curl(fright);
    }

    return { reset, pose };
}
