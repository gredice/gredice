import type { winterCollectionNames } from '@gredice/js/winterCollection';
import type { GLTFResult } from '../models/GameAssets';
import { snowPresets } from '../snow/snowPresets';

const finishes = [
    { suffix: 'Model', roughness: 0.55, snow: snowPresets.winterSatin },
    { suffix: 'Gloss', roughness: 0.35, snow: snowPresets.winterGloss },
    { suffix: 'Wet', roughness: 0.15, snow: snowPresets.winterIce },
    { suffix: 'Matte', roughness: 0.8, snow: snowPresets.giftBox },
] as const;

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
                snow: name.startsWith('WinterSledTrack')
                    ? snowPresets.winterTrack
                    : snow,
            },
        ];
    });
}
