import type { GameAssetName } from '../data/models';
import type { GLTFResult } from '../models/GameAssets';
import { animated } from '../scene/sceneSpring';
import type { SnowMaterialOptions } from '../snow/SnowOverlay';
import type { EntityInstanceProps } from '../types/runtime/EntityInstanceProps';
import { useGameState } from '../useGameState';
import { useStackHeight } from '../utils/getStackHeight';
import { useGameGLTF } from '../utils/useGameGLTF';
import { useAnimatedEntityRotation } from './helpers/useAnimatedEntityRotation';
import { WeatheredEntityPart } from './helpers/WeatheredEntityPart';

type StaticPropPart = {
    node: keyof GLTFResult['nodes'];
    material?: keyof GLTFResult['materials'];
    skin?: { color: string; roughness: number; metalness: number };
    snow: SnowMaterialOptions;
};

export type StaticPropModel = {
    name: string;
    asset: GameAssetName;
    groupName?: string;
    disableSnowWithWeather?: boolean;
    placementYOffset?: (
        stack: EntityInstanceProps['stack'],
        block: EntityInstanceProps['block'],
    ) => number;
    parts: readonly StaticPropPart[];
};

export function StaticProp({
    model,
    stack,
    block,
    rotation,
    weatherDisabled,
}: EntityInstanceProps & { model: StaticPropModel }) {
    const { materials, nodes } = useGameGLTF(model.asset);
    const [animatedRotation] = useAnimatedEntityRotation(rotation);
    const height = useStackHeight(stack, block);
    const disableWeather = useGameState(
        (state) => state.weatherVisualizationDisabled,
    );
    const renderSnow =
        !model.disableSnowWithWeather || !(weatherDisabled || disableWeather);
    const y = height + (model.placementYOffset?.(stack, block) ?? 0);

    return (
        <animated.group
            name={`${model.groupName ?? model.name}:${block.id}`}
            position={stack.position.clone().setY(y)}
            rotation-y={animatedRotation?.to((_, value) => value)}
        >
            {model.parts.map((part) => {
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
                    >
                        {part.skin && <meshStandardMaterial {...part.skin} />}
                    </WeatheredEntityPart>
                );
            })}
        </animated.group>
    );
}
