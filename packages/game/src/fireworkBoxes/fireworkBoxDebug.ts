import {
    type FireworkEffect,
    type FireworkProgramme,
    fireworkEffects,
    getFireworkProgrammeSeconds,
} from '../fireworks/fireworkProgramme';
import { fireworkBoxProgrammes } from './fireworkBoxProgrammes';
import {
    type FireworkBoxName,
    fireworkBoxes,
} from './fireworkBoxes';

export type FireworkDebugPlay = FireworkBoxName | FireworkEffect;

/** Fires a box or one effect without a box in the garden. */
export type FireworkDebugRequest = {
    play: FireworkDebugPlay;
    /** The second to start from. */
    at?: number;
    /** Stands still on that second, for a picture. */
    hold?: boolean;
    /** One firing for each point. */
    positions: readonly { x: number; y: number; z: number }[];
    /** A new number fires again. */
    run: number;
};

export const fireworkDebugPlays: readonly FireworkDebugPlay[] = [
    ...fireworkBoxes.map(({ name }) => name),
    ...fireworkEffects,
];

export function isFireworkDebugPlay(
    value: string | undefined,
): value is FireworkDebugPlay {
    return fireworkDebugPlays.some((play) => play === value);
}

export function getFireworkDebugProgramme(
    play: FireworkDebugPlay,
): FireworkProgramme {
    const box = fireworkBoxes.find(({ name }) => name === play);
    if (box) return fireworkBoxProgrammes[box.name];
    const effect = fireworkEffects.find((name) => name === play);
    // One effect opens after its rocket, as it would in a show.
    return { cues: effect ? [{ at: 2.5, effect }] : [] };
}

export function getFireworkDebugSeconds(play: FireworkDebugPlay) {
    return getFireworkProgrammeSeconds(getFireworkDebugProgramme(play));
}
