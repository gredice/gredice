import { MathUtils } from 'three';
import type { WoodpeckerContacts } from './winterFlight';
import type { WinterMotion } from './winterRig';
import type { WinterWalk } from './winterWalk';
import type { WinterSpecies } from './winterWildlife';

// What each winter animal does between its walks or flights. Every one of
// them works through its own list in a shuffled order, so a visitor sees all
// of it within a few minutes and never the same thing twice in a row.
export const winterActs = {
    WinterFox: ['pounce', 'sniff', 'sit', 'sleep'],
    WinterRoeDeer: ['graze', 'browse', 'listen', 'pronk', 'lie'],
    WinterReindeer: ['dig', 'nuzzle', 'shake', 'prance', 'lie'],
    WinterStoat: ['peek', 'stand', 'dance', 'burrow'],
    WinterPenguin: ['slide', 'spin', 'flap', 'preen', 'flop'],
    WinterRobin: ['peck', 'sing', 'fluff', 'hop'],
    WinterOwl: ['hunt', 'bob', 'stretch', 'hoot', 'preen'],
    WinterWoodpecker: ['drum', 'listen', 'preen', 'peck'],
} as const satisfies Record<WinterSpecies, readonly string[]>;

type ListedAct = (typeof winterActs)[WinterSpecies][number];
/** Acts outside the lists answer the player or the time of day. */
export type WinterActName = ListedAct | 'idle' | 'bow' | 'wave' | 'doze';

const seconds: Record<WinterActName, readonly [number, number]> = {
    bob: [3, 4.5],
    bow: [3.4, 3.4],
    browse: [4, 6],
    burrow: [0, 0],
    dance: [3.4, 4.2],
    dig: [6.5, 9],
    doze: [9, 14],
    drum: [3.2, 4.4],
    flap: [2.8, 3.8],
    flop: [3.6, 3.6],
    fluff: [3.5, 5],
    graze: [5, 8],
    hoot: [3.2, 3.2],
    hop: [2.6, 2.6],
    hunt: [2.8, 3.6],
    idle: [1.4, 2.4],
    lie: [9, 14],
    listen: [3.4, 5],
    nuzzle: [3.6, 5],
    peck: [3, 4.5],
    peek: [2.6, 3.6],
    pounce: [4.8, 4.8],
    prance: [2.8, 2.8],
    preen: [3.5, 5],
    pronk: [2.4, 2.4],
    shake: [1.9, 1.9],
    sing: [3.5, 5],
    sit: [4, 6],
    sleep: [9, 13],
    slide: [0, 0],
    sniff: [2.6, 3.6],
    spin: [2.8, 2.8],
    stand: [3.2, 4.6],
    stretch: [3.4, 3.4],
    wave: [3, 3],
};

export function winterActSeconds(name: WinterActName, random: () => number) {
    const [least, most] = seconds[name];
    return least + random() * (most - least);
}

// Settling down and getting up take longer than starting a gesture.
const fade = (name: WinterActName) =>
    name === 'sleep' || name === 'lie' || name === 'doze' ? 0.9 : 0.4;

/** An act as the rig poses it. `amount` eases it in and out of the stance. */
export type WinterAct = {
    name: WinterActName;
    amount: number;
    /** Seconds since it began, and the share of it that has passed. */
    time: number;
    progress: number;
};

export function sampleWinterAct(
    name: WinterActName,
    time: number,
    duration: number,
): WinterAct {
    const ease = fade(name);
    return {
        name,
        time,
        progress: MathUtils.clamp(time / duration, 0, 1),
        amount:
            MathUtils.smoothstep(time, 0, ease) *
            MathUtils.smoothstep(duration - time, 0, ease),
    };
}

/** How long a running act needs to ease out when something interrupts it. */
export const winterActEase = fade;

export type WinterRoamSample = WinterMotion & {
    behavior: string;
    /** Under the snow. */
    hidden?: boolean;
    /** On a support above the ground, where no ground shadow belongs. */
    perched?: boolean;
    walk?: WinterWalk;
};

/** What an animal knows about the moment besides the garden itself. */
export type WinterMoment = {
    /** Scene time, for what it tells the other animals. */
    now?: number;
    /** The bark a woodpecker holds on to, once it is measured. */
    contacts?: WoodpeckerContacts;
    /** The player, while they walk in the garden. */
    visitor?: { x: number; z: number };
    /** An act asked for by the debug HUD. */
    command?: string;
};

export function hashWinterSeed(value: string) {
    let hash = 2_166_136_261;
    for (let i = 0; i < value.length; i++)
        hash = Math.imul(hash ^ value.charCodeAt(i), 16_777_619);
    return hash >>> 0;
}

export function createWinterRandom(seed: number) {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
        mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed);
        return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296;
    };
}

/**
 * Deals the acts like a shuffled deck. `take` hands out the next one that
 * `accept` can place in the garden right now and leaves the others for later.
 */
export function createActDeck<Name>(
    names: readonly Name[],
    random: () => number,
) {
    let deck: Name[] = [];
    let last: Name | undefined;
    function shuffled() {
        const next = [...names];
        for (let i = next.length - 1; i > 0; i--) {
            const j = Math.floor(random() * (i + 1));
            [next[i], next[j]] = [next[j], next[i]];
        }
        return next;
    }
    return function take<Plan>(accept: (name: Name) => Plan | undefined) {
        // What is left of this deck comes first, then a fresh one. The last
        // act may only repeat when nothing else fits.
        for (const fresh of [false, true]) {
            if (fresh) deck = shuffled();
            for (const name of deck) {
                if (name === last) continue;
                const plan = accept(name);
                if (plan === undefined) continue;
                deck = deck.filter((other) => other !== name);
                last = name;
                return plan;
            }
        }
        return last === undefined ? undefined : accept(last);
    };
}
