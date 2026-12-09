import type { EntityInstanceProps } from '../types/runtime/EntityInstanceProps';
import { StaticProp, type StaticPropModel } from './StaticProp';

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

export function WoodlandMushrooms(props: EntityInstanceProps) {
    return <StaticProp {...props} model={woodlandMushroomsModel} />;
}
