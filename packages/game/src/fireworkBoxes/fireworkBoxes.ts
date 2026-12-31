import type { FireworkShapeName } from '../newYear/fireworks/fireworkShapes';
import type { FireworkKind } from '../newYear/fireworks/fireworkShow';

/** One effect a box can launch. A picture names what it draws. */
export type FireworkBoxEffect =
    | Exclude<FireworkKind, 'shape'>
    | `shape:${FireworkShapeName}`;

type FireworkBox = {
    /** Block name in the catalogue, the entity map and the 3D model. */
    name: string;
    effects: readonly FireworkBoxEffect[];
};

/**
 * Which effects each firework box launches. Together the boxes hold every
 * effect of the New Year show, so any later show can be built from them.
 */
export const fireworkBoxes = [
    {
        name: 'FireworkBoxPeony',
        effects: ['peony', 'chrysanthemum', 'strobe'],
    },
    { name: 'FireworkBoxWillow', effects: ['willow', 'palm'] },
    { name: 'FireworkBoxRing', effects: ['ring', 'saturn'] },
    { name: 'FireworkBoxCrackle', effects: ['crackle', 'crossette'] },
    {
        name: 'FireworkBoxGarden',
        effects: [
            'shape:heart',
            'shape:sunflower',
            'shape:carrot',
            'shape:tomato',
            'shape:leaf',
        ],
    },
    { name: 'FireworkBoxFountain', effects: ['fountain', 'mine', 'comet'] },
    { name: 'FireworkBoxFinale', effects: ['kamuro', 'shape:year'] },
] as const satisfies readonly FireworkBox[];

export type FireworkBoxName = (typeof fireworkBoxes)[number]['name'];

export function getFireworkBox(name: string | undefined) {
    return fireworkBoxes.find((box) => box.name === name);
}
