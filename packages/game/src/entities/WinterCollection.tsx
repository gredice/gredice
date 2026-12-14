import { getGardenBlockSpan } from '@gredice/js/gardenBlocks';
import {
    getWinterPreview,
    winterCollectionNames,
} from '@gredice/js/winterCollection';
import { DoubleSide } from 'three';
import type { GLTFResult } from '../models/GameAssets';
import { animated } from '../scene/sceneSpring';
import type { EntityInstanceProps } from '../types/runtime/EntityInstanceProps';
import { useGameState } from '../useGameState';
import { useStackHeight } from '../utils/getStackHeight';
import { useGameGLTF } from '../utils/useGameGLTF';
import { useAnimatedEntityRotation } from './helpers/useAnimatedEntityRotation';
import { WeatheredEntityPart } from './helpers/WeatheredEntityPart';
import { StaticProp } from './StaticProp';
import { WinterAnimal } from './WinterAnimal';
import { WinterTerrain } from './WinterTerrain';
import { getWinterPropParts } from './winterPropParts';
import { getWinterSpecies, type WinterSpecies } from './winterWildlife';

type PropName = Exclude<(typeof winterCollectionNames)[number], WinterSpecies>;
const models = winterCollectionNames
    .filter((name): name is PropName => !getWinterSpecies(name))
    .map((name) => ({
        name,
        asset: name,
        disableSnowWithWeather: true,
        parts: (nodes: GLTFResult['nodes']) => getWinterPropParts(name, nodes),
    }));

function WinterColdFrame({
    stack,
    block,
    rotation,
    weatherDisabled,
}: EntityInstanceProps) {
    const { nodes } = useGameGLTF('WinterColdFrame');
    const height = useStackHeight(stack, block);
    const [turn] = useAnimatedEntityRotation(rotation);
    const disabled = useGameState(
        (state) => state.weatherVisualizationDisabled,
    );
    return (
        <animated.group
            name={`WinterColdFrame:${block.id}`}
            position={stack.position.clone().setY(height)}
            rotation-y={turn?.to((_, y) => y)}
        >
            {getWinterPropParts('WinterColdFrame', nodes).map(
                ({ node, snow }) => (
                    <WeatheredEntityPart
                        key={node}
                        node={nodes[node]}
                        material={nodes[node].material}
                        snow={weatherDisabled || disabled ? false : snow}
                    />
                ),
            )}
            <WeatheredEntityPart
                node={nodes.WinterColdFrame_Glass}
                castShadow={false}
            >
                <meshStandardMaterial
                    vertexColors
                    transparent
                    opacity={0.25}
                    depthWrite={false}
                    side={DoubleSide}
                    roughness={0.2}
                />
            </WeatheredEntityPart>
        </animated.group>
    );
}

export function WinterCollection(props: EntityInstanceProps) {
    const { name } = props.block;
    if (name === 'WinterCliff' || name === 'WinterLakeIce')
        return <WinterTerrain {...props} name={name} />;
    if (name === 'WinterColdFrame') return <WinterColdFrame {...props} />;
    const species = getWinterSpecies(name);
    if (species) return <WinterAnimal {...props} species={species} />;
    const model = models.find((entry) => entry.name === name);
    if (!model) return null;
    const entity = <StaticProp {...props} model={model} />;
    if (name !== 'WinterWheelbarrow') return entity;
    const span = getGardenBlockSpan(getWinterPreview(name), props.rotation);
    return (
        <group position={[(span.width - 1) / 2, 0, (span.depth - 1) / 2]}>
            {entity}
        </group>
    );
}
