import { harvestPumpkins } from '@gredice/js/harvestPumpkins';
import { seasonalRoles } from '../scene/seasonalRoles';
import type { EntityInstanceProps } from '../types/runtime/EntityInstanceProps';
import { StaticProp, type StaticPropModel } from './StaticProp';

/**
 * Skin albedo for each catalogue colour. The catalogue keeps its identity
 * colours; the skin shows the bright roles from GAME_ART.md: pumpkin, cream
 * and the canopy green (`#43b93a` on screen), which stays apart from the
 * lawn it sits on.
 */
const skinColors: Record<string, string> = {
    '#e08a3c': seasonalRoles.pumpkin.albedo,
    '#eee3cb': seasonalRoles.cream.albedo,
    '#7d8f68': '#30712c',
};

export function harvestPumpkinSkinColor(catalogueColor: string) {
    return skinColors[catalogueColor.toLowerCase()] ?? catalogueColor;
}

export const harvestPumpkinModels = harvestPumpkins.map(
    ({ name, asset, color }): StaticPropModel => ({
        name,
        asset,
        groupName: 'HarvestPumpkin',
        parts: [
            {
                node: `${asset}_Body`,
                skin: {
                    color: harvestPumpkinSkinColor(color),
                    roughness: 0.4,
                    metalness: 0,
                },
                snow: { maxThickness: 0.02, coverageMultiplier: 0.4 },
            },
            {
                node: `${asset}_Stem`,
                snow: { maxThickness: 0.008, coverageMultiplier: 0.2 },
            },
        ],
    }),
);

export function HarvestPumpkin(props: EntityInstanceProps) {
    const model = harvestPumpkinModels.find(
        ({ name }) => name === props.block.name,
    );
    return model ? <StaticProp {...props} model={model} /> : null;
}
