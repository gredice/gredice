/**
 * The wrapped gift each door of the winter calendar shows. The boxes are
 * the game's own gift box blocks, in a fixed shuffled order so no two
 * neighbouring doors match in the six-column or the four-column board, and
 * a small hue shift (`tint`) gives the five boxes fifteen looks. The gold
 * box is kept for the last door.
 */
export type WinterAdventGiftBox =
    | 'red-white'
    | 'green-gold'
    | 'blue-white'
    | 'purple-silver'
    | 'white-green'
    | 'gold-red';

export type WinterAdventGift = {
    box: WinterAdventGiftBox;
    /** Hue shift of the artwork: one step back, none, or one step on. */
    tint: -1 | 0 | 1;
};

const gifts: WinterAdventGift[] = [
    { box: 'green-gold', tint: -1 },
    { box: 'purple-silver', tint: -1 },
    { box: 'green-gold', tint: 1 },
    { box: 'red-white', tint: -1 },
    { box: 'white-green', tint: 0 },
    { box: 'red-white', tint: 0 },
    { box: 'blue-white', tint: 1 },
    { box: 'white-green', tint: -1 },
    { box: 'blue-white', tint: -1 },
    { box: 'purple-silver', tint: 0 },
    { box: 'green-gold', tint: 0 },
    { box: 'purple-silver', tint: 1 },
    { box: 'red-white', tint: -1 },
    { box: 'green-gold', tint: -1 },
    { box: 'red-white', tint: 1 },
    { box: 'white-green', tint: 0 },
    { box: 'blue-white', tint: 0 },
    { box: 'white-green', tint: 1 },
    { box: 'blue-white', tint: 1 },
    { box: 'purple-silver', tint: -1 },
    { box: 'green-gold', tint: 0 },
    { box: 'purple-silver', tint: 1 },
    { box: 'green-gold', tint: 1 },
    { box: 'gold-red', tint: 0 },
];

export function getWinterAdventGift(day: number): WinterAdventGift {
    return gifts[(day - 1) % gifts.length] ?? { box: 'red-white', tint: 0 };
}
