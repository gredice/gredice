import type { EntityInstanceProps } from '../types/runtime/EntityInstanceProps';
import { StaticProp, type StaticPropModel } from './StaticProp';
import { getWalkwayPlacementYOffset } from './walkwayPlacement';

const plankSnow = { maxThickness: 0.018, slopeExponent: 2.7, noiseScale: 3.2 };

export const woodenWalkwayModel = {
    name: 'WoodenWalkway',
    asset: 'WoodenWalkway',
    placementYOffset: getWalkwayPlacementYOffset,
    parts: [
        {
            material: 'Material.WoodenWalkway.LightWood',
            node: 'WoodenWalkway_PlanksLight',
            snow: plankSnow,
        },
        {
            material: 'Material.WoodenWalkway.WarmWood',
            node: 'WoodenWalkway_PlanksWarm',
            snow: plankSnow,
        },
        {
            material: 'Material.WoodenWalkway.Pegs',
            node: 'WoodenWalkway_Pegs',
            snow: { ...plankSnow, maxThickness: 0.008 },
        },
    ],
} satisfies StaticPropModel;

export function WoodenWalkway(props: EntityInstanceProps) {
    return <StaticProp {...props} model={woodenWalkwayModel} />;
}
