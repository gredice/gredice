import { fireworkPalette } from '../fireworks/fireworkPalette';
import type { FireworkProgramme } from '../fireworks/fireworkProgramme';
import type { FireworkBoxName } from './fireworkBoxes';

const { red, orange, gold, green, mint, sky, violet, pink, cream, ice } =
    fireworkPalette;

/**
 * What each box fires. A programme uses exactly the effects its box lists
 * in `fireworkBoxes.ts`. `docs/fireworks.md` explains the numbers.
 */
export const fireworkBoxProgrammes: Record<FireworkBoxName, FireworkProgramme> =
    {
        /** A bouquet: single blooms, pairs, then a glittering cloud. */
        FireworkBoxPeony: {
            cues: [
                { at: 1.3, effect: 'peony', up: 2.7, colors: [gold, cream] },
                {
                    at: 2.7,
                    effect: 'peony',
                    x: -1.3,
                    up: 2.5,
                    scale: 0.8,
                    colors: [red, gold],
                },
                {
                    at: 3.5,
                    effect: 'peony',
                    x: 1.3,
                    up: 2.9,
                    scale: 0.8,
                    colors: [sky, ice],
                },
                {
                    at: 5.1,
                    effect: 'chrysanthemum',
                    up: 3,
                    colors: [green, gold],
                },
                {
                    at: 6.9,
                    effect: 'peony',
                    x: -1.5,
                    up: 2.9,
                    scale: 0.85,
                    colors: [violet, pink],
                },
                {
                    at: 7.2,
                    effect: 'peony',
                    x: 1.5,
                    up: 2.5,
                    scale: 0.85,
                    colors: [orange, mint],
                },
                {
                    at: 8.9,
                    effect: 'chrysanthemum',
                    x: -0.3,
                    up: 3.1,
                    colors: [pink, cream],
                },
                {
                    at: 10.3,
                    effect: 'strobe',
                    x: 0.2,
                    up: 2.9,
                    colors: [cream, ice],
                },
            ],
        },
        /** Slow gold: palms open the way for willows that hang to the ground. */
        FireworkBoxWillow: {
            cues: [
                {
                    at: 1.5,
                    effect: 'palm',
                    x: -1,
                    up: 2.6,
                    scale: 0.75,
                    colors: [gold, orange],
                },
                {
                    at: 2.2,
                    effect: 'palm',
                    x: 1,
                    up: 2.9,
                    scale: 0.75,
                    colors: [gold, orange],
                },
                { at: 4.6, effect: 'willow', up: 3.3, colors: [gold, orange] },
                {
                    at: 7.4,
                    effect: 'willow',
                    x: -1.4,
                    up: 3,
                    scale: 0.8,
                    colors: [pink, gold],
                },
                {
                    at: 8.3,
                    effect: 'willow',
                    x: 1.4,
                    up: 3.2,
                    scale: 0.8,
                    colors: [mint, ice],
                },
                {
                    at: 10.8,
                    effect: 'palm',
                    up: 3.2,
                    colors: [red, gold],
                },
                {
                    at: 12.4,
                    effect: 'willow',
                    up: 3.5,
                    scale: 1.15,
                    colors: [gold, cream],
                },
            ],
        },
        /** Circles that link up, and planets inside them. */
        FireworkBoxRing: {
            cues: [
                { at: 1.2, effect: 'ring', up: 2.6, colors: [gold, gold] },
                {
                    at: 2.6,
                    effect: 'ring',
                    x: -1.1,
                    up: 2.7,
                    scale: 0.8,
                    colors: [mint, mint],
                },
                {
                    at: 2.95,
                    effect: 'ring',
                    x: 1.1,
                    up: 2.7,
                    scale: 0.8,
                    colors: [pink, pink],
                },
                { at: 4.7, effect: 'saturn', up: 2.9, colors: [violet, gold] },
                {
                    at: 6.4,
                    effect: 'saturn',
                    x: -1.4,
                    up: 2.5,
                    scale: 0.8,
                    colors: [orange, sky],
                },
                {
                    at: 6.9,
                    effect: 'saturn',
                    x: 1.4,
                    up: 2.9,
                    scale: 0.8,
                    colors: [sky, orange],
                },
                {
                    at: 8.6,
                    effect: 'ring',
                    x: -1.2,
                    up: 3.1,
                    scale: 0.7,
                    colors: [red, red],
                },
                {
                    at: 8.95,
                    effect: 'ring',
                    up: 2.6,
                    scale: 0.7,
                    colors: [gold, gold],
                },
                {
                    at: 9.3,
                    effect: 'ring',
                    x: 1.2,
                    up: 3.1,
                    scale: 0.7,
                    colors: [green, green],
                },
                {
                    at: 11,
                    effect: 'saturn',
                    up: 3.1,
                    scale: 1.2,
                    colors: [pink, violet],
                },
            ],
        },
        /** Stars that split and a rustle of sparks after each of them. */
        FireworkBoxCrackle: {
            cues: [
                {
                    at: 1.2,
                    effect: 'crossette',
                    up: 2.6,
                    colors: [gold, sky],
                },
                {
                    at: 3,
                    effect: 'crackle',
                    x: -0.9,
                    up: 2.8,
                    scale: 0.85,
                    colors: [red, gold],
                },
                {
                    at: 4.7,
                    effect: 'crossette',
                    x: 1.2,
                    up: 2.6,
                    scale: 0.85,
                    colors: [mint, pink],
                },
                {
                    at: 5.3,
                    effect: 'crossette',
                    x: -1.2,
                    up: 3,
                    scale: 0.85,
                    colors: [pink, mint],
                },
                {
                    at: 7.3,
                    effect: 'crackle',
                    x: 1,
                    up: 2.9,
                    scale: 0.9,
                    colors: [violet, gold],
                },
                {
                    at: 9.1,
                    effect: 'crossette',
                    up: 3,
                    scale: 1.1,
                    colors: [orange, green],
                },
                {
                    at: 10.6,
                    effect: 'crackle',
                    up: 3,
                    scale: 1.15,
                    colors: [orange, cream],
                },
            ],
        },
        /** One picture at a time, so each can be recognised. */
        FireworkBoxGarden: {
            cues: [
                { at: 1.5, effect: 'shape:leaf', up: 2.7, scale: 0.85 },
                { at: 4.6, effect: 'shape:carrot', x: -0.7, up: 2.8 },
                {
                    at: 7.7,
                    effect: 'shape:tomato',
                    x: 0.7,
                    up: 2.7,
                    scale: 1.05,
                },
                { at: 10.8, effect: 'shape:sunflower', up: 2.9 },
                { at: 14.2, effect: 'shape:heart', up: 2.9, scale: 1.15 },
            ],
        },
        /** Everything rises from the box itself: jets, fans and showers. */
        FireworkBoxFountain: {
            cues: [
                { at: 0.4, effect: 'fountain', colors: [gold, cream] },
                {
                    at: 3,
                    effect: 'comet',
                    lean: -24,
                    colors: [red, cream],
                },
                {
                    at: 3.35,
                    effect: 'comet',
                    lean: -8,
                    colors: [orange, cream],
                },
                { at: 3.7, effect: 'comet', lean: 8, colors: [gold, cream] },
                {
                    at: 4.05,
                    effect: 'comet',
                    lean: 24,
                    colors: [green, cream],
                },
                {
                    at: 5.6,
                    effect: 'mine',
                    colors: [green, gold],
                },
                {
                    at: 6.8,
                    effect: 'fountain',
                    lean: -14,
                    colors: [mint, ice],
                },
                {
                    at: 7.1,
                    effect: 'fountain',
                    lean: 14,
                    colors: [pink, cream],
                },
                { at: 9.2, effect: 'comet', lean: 26, colors: [sky, ice] },
                {
                    at: 9.55,
                    effect: 'comet',
                    lean: 0,
                    scale: 1.15,
                    colors: [violet, ice],
                },
                { at: 9.9, effect: 'comet', lean: -26, colors: [pink, ice] },
                {
                    at: 11.6,
                    effect: 'mine',
                    lean: -12,
                    colors: [orange, gold],
                },
                {
                    at: 12.1,
                    effect: 'mine',
                    lean: 12,
                    colors: [sky, mint],
                },
                {
                    at: 13.2,
                    effect: 'mine',
                    scale: 1.25,
                    colors: [red, gold],
                },
            ],
        },
        /** Crowns that grow, one held breath, then the year in the last one. */
        FireworkBoxFinale: {
            cues: [
                {
                    at: 1.4,
                    effect: 'kamuro',
                    up: 2.6,
                    scale: 0.36,
                    climb: 1.3,
                    power: 0.5,
                    colors: [gold, orange],
                },
                {
                    at: 3,
                    effect: 'kamuro',
                    x: -1.8,
                    up: 2.9,
                    scale: 0.4,
                    climb: 1.4,
                    power: 0.5,
                    colors: [red, gold],
                },
                {
                    at: 3.8,
                    effect: 'kamuro',
                    x: 1.8,
                    up: 2.9,
                    scale: 0.4,
                    climb: 1.4,
                    power: 0.5,
                    colors: [sky, ice],
                },
                {
                    at: 5.6,
                    effect: 'kamuro',
                    up: 3.4,
                    scale: 0.46,
                    climb: 1.5,
                    power: 0.6,
                    colors: [green, gold],
                },
                {
                    at: 7,
                    effect: 'kamuro',
                    x: -2,
                    up: 2.8,
                    scale: 0.42,
                    climb: 1.4,
                    power: 0.55,
                    colors: [violet, pink],
                },
                {
                    at: 7.5,
                    effect: 'kamuro',
                    x: 2,
                    up: 3.2,
                    scale: 0.42,
                    climb: 1.4,
                    power: 0.55,
                    colors: [pink, gold],
                },
                {
                    at: 8.4,
                    effect: 'kamuro',
                    x: 0.2,
                    up: 3,
                    scale: 0.46,
                    climb: 1.4,
                    power: 0.6,
                    colors: [orange, cream],
                },
                {
                    at: 12,
                    effect: 'kamuro',
                    up: 3.3,
                    scale: 0.8,
                    power: 1,
                    colors: [gold, orange],
                },
                {
                    // The crown's middle has cleared, so the year stands alone.
                    at: 14.4,
                    effect: 'shape:year',
                    up: 3.3,
                    climb: 0,
                },
            ],
        },
    };
