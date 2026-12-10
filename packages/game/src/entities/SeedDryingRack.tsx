import type { EntityInstanceProps } from '../types/runtime/EntityInstanceProps';
import { StaticProp, type StaticPropModel } from './StaticProp';

export const seedDryingRackModel = {
    name: 'SeedDryingRack',
    asset: 'SeedDryingRack',
    disableSnowWithWeather: true,
    parts: [
        {
            node: 'SeedDryingRack_Arrangement',
            snow: { maxThickness: 0.012, coverageMultiplier: 0.3 },
        },
    ],
} satisfies StaticPropModel;

export function SeedDryingRack(props: EntityInstanceProps) {
    return <StaticProp {...props} model={seedDryingRackModel} />;
}
