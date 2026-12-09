import { harvestCrates } from '@gredice/js/harvestCrates';
import type { EntityInstanceProps } from '../types/runtime/EntityInstanceProps';
import { StaticProp, type StaticPropModel } from './StaticProp';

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
        groupName: 'HarvestCrate',
        parts: partNames.map((part) => ({ node: `${name}_${part}`, snow })),
    }),
);

export function HarvestCrate(props: EntityInstanceProps) {
    const model = harvestCrateModels.find(
        ({ name }) => name === props.block.name,
    );
    return model ? <StaticProp {...props} model={model} /> : null;
}
