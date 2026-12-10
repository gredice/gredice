import type { EntityInstanceProps } from '../types/runtime/EntityInstanceProps';
import { StaticProp, type StaticPropModel } from './StaticProp';

export const stackedFirewoodModel = {
    name: 'StackedFirewood',
    asset: 'StackedFirewood',
    disableSnowWithWeather: true,
    parts: [
        {
            node: 'StackedFirewood_Timber',
            snow: { maxThickness: 0.012, coverageMultiplier: 0.3 },
        },
    ],
} satisfies StaticPropModel;

export function StackedFirewood(props: EntityInstanceProps) {
    return <StaticProp {...props} model={stackedFirewoodModel} />;
}
