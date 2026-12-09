import type { EntityInstanceProps } from '../types/runtime/EntityInstanceProps';
import { StaticProp, type StaticPropModel } from './StaticProp';
import { getWaterSurfacePlacementYOffset } from './waterSurfacePlacement';

const plankSnow = { maxThickness: 0.045, slopeExponent: 2.7, noiseScale: 3.2 };

export const smallWoodenBridgeModel = {
    name: 'SmallWoodenBridge',
    asset: 'SmallWoodenBridge',
    placementYOffset: getWaterSurfacePlacementYOffset,
    parts: [
        {
            material: 'Material.SmallWoodenBridge.LightWood',
            node: 'SmallWoodenBridge_PlanksLight',
            snow: plankSnow,
        },
        {
            material: 'Material.SmallWoodenBridge.WarmWood',
            node: 'SmallWoodenBridge_PlanksWarm',
            snow: plankSnow,
        },
        {
            material: 'Material.SmallWoodenBridge.DeepWood',
            node: 'SmallWoodenBridge_Stringers',
            snow: { ...plankSnow, maxThickness: 0.035 },
        },
        {
            material: 'Material.SmallWoodenBridge.DeepWood',
            node: 'SmallWoodenBridge_Pegs',
            snow: { ...plankSnow, maxThickness: 0.025 },
        },
    ],
} satisfies StaticPropModel;

export function SmallWoodenBridge(props: EntityInstanceProps) {
    return <StaticProp {...props} model={smallWoodenBridgeModel} />;
}
