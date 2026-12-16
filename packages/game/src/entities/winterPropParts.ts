import type { winterCollectionNames } from '@gredice/js/winterCollection';
import type { GLTFResult } from '../models/GameAssets';
import type { SnowMaterialOptions } from '../snow/SnowOverlay';
import { canopyDomeSlopeRange, snowPresets } from '../snow/snowPresets';

const finishes = [
    { suffix: 'Model', roughness: 0.55, snow: snowPresets.winterSatin },
    { suffix: 'Gloss', roughness: 0.35, snow: snowPresets.winterGloss },
    { suffix: 'Wet', roughness: 0.15, snow: snowPresets.winterIce },
    { suffix: 'Matte', roughness: 0.8, snow: snowPresets.giftBox },
] as const;

const firCanopySnow = {
    ...snowPresets.pine,
    maxThickness: 0.045,
    coverageMultiplier: 1,
    slopeRange: canopyDomeSlopeRange,
};

// The baubles, star and pot share the fir's gloss mesh. The hare and banks
// are snow already. A second cap hides the hare's face and seams the drifts.
const bare = { coverageMultiplier: 0 };

// Snow only on top of the greenery, so the ribbon and cones stay in sight.
const wreathSnow = {
    ...snowPresets.winterSatin,
    maxThickness: 0.025,
    slopeRange: [0.7, 0.95],
} as const;

function partSnow(
    name: (typeof winterCollectionNames)[number],
    suffix: (typeof finishes)[number]['suffix'],
    snow: SnowMaterialOptions,
): SnowMaterialOptions {
    if (name === 'WinterFir') return suffix === 'Model' ? firCanopySnow : bare;
    if (name === 'WinterSnowHare' || name.startsWith('WinterSnowBorder'))
        return bare;
    if (name === 'WinterAdventWreath' && suffix === 'Model') return wreathSnow;
    // A tread and its ice nosing lie under one sheet of snow.
    if (name === 'WinterSnowSteps') return snowPresets.giftBox;
    if (name.startsWith('WinterSledTrack')) return snowPresets.winterTrack;
    return snow;
}

type SurfaceNodeName = Extract<
    keyof GLTFResult['nodes'],
    `Winter${string}_${(typeof finishes)[number]['suffix']}`
>;

function hasSurfaceNode(
    nodes: object,
    node: `Winter${string}_${(typeof finishes)[number]['suffix']}`,
): node is SurfaceNodeName {
    return Object.hasOwn(nodes, node);
}

export function getWinterPropParts(
    name: (typeof winterCollectionNames)[number],
    nodes: object,
) {
    return finishes.flatMap(({ suffix, roughness, snow }) => {
        const node = `${name}_${suffix}` as const;
        if (!hasSurfaceNode(nodes, node)) return [];
        return [
            {
                node,
                roughness,
                snow: partSnow(name, suffix, snow),
            },
        ];
    });
}
