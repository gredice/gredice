import { harvestCrates } from '@gredice/js/harvestCrates';
import { harvestPumpkins } from '@gredice/js/harvestPumpkins';
import { snowPresets } from '../snow/snowPresets';
import { harvestPumpkinSkinColor } from './HarvestPumpkin';
import type { StaticPropModel } from './StaticProp';

// The autumn starter-pack capture pins the authored component files. The
// WebGL parity test compares these batch definitions with those components.
export const stoneWalkwayModel = {
    name: 'StoneWalkway',
    asset: 'StoneWalkway',
    parts: [
        {
            material: 'Material.StoneWalkway.LightStone',
            node: 'StoneWalkway_StonesLight',
            snow: snowPresets.stone,
        },
        {
            material: 'Material.StoneWalkway.MidStone',
            node: 'StoneWalkway_StonesMid',
            snow: snowPresets.stone,
        },
        {
            material: 'Material.StoneWalkway.WarmStone',
            node: 'StoneWalkway_StonesWarm',
            snow: snowPresets.stone,
        },
    ],
} satisfies StaticPropModel;

export const woodlandMushroomsModel = {
    name: 'WoodlandMushrooms',
    asset: 'WoodlandMushrooms',
    disableSnowWithWeather: true,
    parts: [
        {
            node: 'WoodlandMushrooms_Cluster',
            snow: { maxThickness: 0.025, coverageMultiplier: 0.65 },
        },
    ],
} satisfies StaticPropModel;

const snow = { maxThickness: 0.018, coverageMultiplier: 0.35 };
const partNames = [
    'Timber',
    'Frame',
    'ProducePrimary',
    'ProduceSecondary',
    'Stems',
] as const;

export const harvestCrateModels = harvestCrates.map(
    ({ name }): StaticPropModel => ({
        name,
        asset: name,
        parts: partNames.map((part) => ({ node: `${name}_${part}`, snow })),
    }),
);

export const harvestPumpkinModels = harvestPumpkins.map(
    ({ name, asset, color }): StaticPropModel => ({
        name,
        asset,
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
