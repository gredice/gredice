import { snowPresets } from '../snow/snowPresets';
import type { EntityInstanceProps } from '../types/runtime/EntityInstanceProps';
import { StaticProp, type StaticPropModel } from './StaticProp';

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

export function StoneWalkway(props: EntityInstanceProps) {
    return <StaticProp {...props} model={stoneWalkwayModel} />;
}
