import { memo, useMemo } from 'react';
import { GardenInitialAssetBoundary } from '../scene/GardenInitialAssetBoundary';
import { useLocalSnowCoverPresent } from '../snow/useLocalSnowCover';
import type { Stack } from '../types/Stack';
import { useGameState } from '../useGameState';
import { useGameGLTF } from '../utils/useGameGLTF';
import {
    type EntityBlockInstance,
    EntityInstancesGeometry,
    useEntityBlockInstances,
} from './EntityInstancesBlock';
import {
    hasIndexedEntityBlocks,
    useEntityBlockInstanceIndex,
} from './entityBlockInstanceIndex';
import { harvestCrateModels } from './HarvestCrate';
import { harvestPumpkinModels } from './HarvestPumpkin';
import { transformNode } from './instanceNodeTransform';
import { seedDryingRackModel } from './SeedDryingRack';
import { smallWoodenBridgeModel } from './SmallWoodenBridge';
import { stackedFirewoodModel } from './StackedFirewood';
import type { StaticPropModel } from './StaticProp';
import { stoneWalkwayModel } from './StoneWalkway';
import { woodenWalkwayModel } from './WoodenWalkway';
import { woodlandMushroomsModel } from './WoodlandMushrooms';

const models: StaticPropModel[] = [
    woodenWalkwayModel,
    stoneWalkwayModel,
    smallWoodenBridgeModel,
    woodlandMushroomsModel,
    seedDryingRackModel,
    stackedFirewoodModel,
    ...harvestCrateModels,
    ...harvestPumpkinModels,
];

export const staticPropInstancedBlockNames = models.map(({ name }) => name);
export const staticPropSnowPartCounts = new Map(
    models.map(({ name, parts }) => [name, parts.length]),
);

const StaticPropModelInstances = memo(function StaticPropModelInstances({
    model,
    renderSnow,
    stacks,
}: {
    model: StaticPropModel;
    renderSnow: boolean;
    stacks: Stack[] | undefined;
}) {
    const { materials, nodes } = useGameGLTF(model.asset);
    const instances = useEntityBlockInstances({ name: model.name, stacks });
    const { placementYOffset } = model;
    const positionedInstances = useMemo(() => {
        if (!placementYOffset) return instances;
        return instances?.map((instance): EntityBlockInstance => {
            const offset = placementYOffset(instance.stack, instance.block);
            if (offset === 0) return instance;
            const [x, y, z] = instance.position;
            return { ...instance, position: [x, y + offset, z] };
        });
    }, [instances, placementYOffset]);

    return model.parts.map((part) => {
        const node = nodes[part.node];
        if (!node.visible) return null;
        const props = {
            geometry: node.geometry,
            instanceKey: `${model.name}:${part.node}`,
            instances: positionedInstances,
            renderSnow,
            snow: part.snow,
            snowLift: 0,
            ...transformNode(node),
        };
        return part.skin ? (
            <EntityInstancesGeometry
                key={part.node}
                {...props}
                materialNode={<meshStandardMaterial {...part.skin} />}
            />
        ) : (
            <EntityInstancesGeometry
                key={part.node}
                {...props}
                material={
                    part.material ? materials[part.material] : node.material
                }
            />
        );
    });
});

export function StaticPropInstances({
    stacks,
    weatherDisabled,
}: {
    stacks: Stack[] | undefined;
    weatherDisabled?: boolean;
}) {
    const index = useEntityBlockInstanceIndex(stacks);
    const weatherSnow = useGameState((state) => state.snowCoverage >= 0.02);
    const disableWeather = useGameState(
        (state) => state.weatherVisualizationDisabled,
    );
    const localSnow = useLocalSnowCoverPresent();
    return models.map((model) => {
        if (!hasIndexedEntityBlocks(index, model.name)) return null;
        const renderSnow =
            (weatherSnow || localSnow) &&
            !(
                model.disableSnowWithWeather &&
                (weatherDisabled || disableWeather)
            );
        return (
            <GardenInitialAssetBoundary key={model.name}>
                <StaticPropModelInstances
                    model={model}
                    renderSnow={renderSnow}
                    stacks={stacks}
                />
            </GardenInitialAssetBoundary>
        );
    });
}
