import type { GameAssetName } from '../data/models';
import { usePlantModel } from '../hooks/usePlantModel';
import type { GLTFResult } from '../models/GameAssets';
import { animated } from '../scene/sceneSpring';
import type { SnowMaterialOptions } from '../snow/SnowOverlay';
import type { EntityInstanceProps } from '../types/runtime/EntityInstanceProps';
import { useGameState } from '../useGameState';
import { useStackHeight } from '../utils/getStackHeight';
import { useAnimatedEntityRotation } from './helpers/useAnimatedEntityRotation';
import { WeatheredEntityPart } from './helpers/WeatheredEntityPart';

type StaticPropPart = {
    node: keyof GLTFResult['nodes'];
    material?: keyof GLTFResult['materials'];
    skin?: { color: string; roughness: number; metalness: number };
    snow: SnowMaterialOptions;
};

type StaticPropParts =
    | readonly StaticPropPart[]
    | ((nodes: GLTFResult['nodes']) => readonly StaticPropPart[]);

export type StaticPropModel<
    Parts extends StaticPropParts = readonly StaticPropPart[],
> = {
    name: string;
    asset: GameAssetName;
    disableSnowWithWeather?: boolean;
    placementYOffset?: (
        stack: EntityInstanceProps['stack'],
        block: EntityInstanceProps['block'],
    ) => number;
    parts: Parts;
};

export function StaticProp({
    model,
    stack,
    block,
    rotation,
    weatherDisabled,
    snowMinCoverage,
}: EntityInstanceProps & {
    model: StaticPropModel<StaticPropParts>;
    snowMinCoverage?: number;
}) {
    const { materials, nodes } = usePlantModel(model.asset);
    const [animatedRotation] = useAnimatedEntityRotation(rotation);
    const height = useStackHeight(stack, block);
    const disableWeather = useGameState(
        (state) => state.weatherVisualizationDisabled,
    );
    const renderSnow =
        !model.disableSnowWithWeather || !(weatherDisabled || disableWeather);
    const y = height + (model.placementYOffset?.(stack, block) ?? 0);
    const parts =
        typeof model.parts === 'function' ? model.parts(nodes) : model.parts;

    return (
        <animated.group
            name={`${model.name}:${block.id}`}
            position={stack.position.clone().setY(y)}
            rotation-y={animatedRotation?.to((_, value) => value)}
        >
            {parts.map((part) => {
                const node = nodes[part.node];
                return (
                    <WeatheredEntityPart
                        key={part.node}
                        node={node}
                        material={
                            part.skin
                                ? undefined
                                : part.material
                                  ? materials[part.material]
                                  : node.material
                        }
                        snow={renderSnow ? part.snow : false}
                        snowMinCoverage={snowMinCoverage}
                    >
                        {part.skin && <meshStandardMaterial {...part.skin} />}
                    </WeatheredEntityPart>
                );
            })}
        </animated.group>
    );
}
