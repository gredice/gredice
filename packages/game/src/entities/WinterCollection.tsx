import { getGardenBlockSpan } from '@gredice/js/gardenBlocks';
import {
    getWinterPreview,
    winterCollectionNames,
} from '@gredice/js/winterCollection';
import { DoubleSide } from 'three';
import { animated } from '../scene/sceneSpring';
import type { EntityInstanceProps } from '../types/runtime/EntityInstanceProps';
import { useGameState } from '../useGameState';
import { useStackHeight } from '../utils/getStackHeight';
import { useGameGLTF } from '../utils/useGameGLTF';
import { useAnimatedEntityRotation } from './helpers/useAnimatedEntityRotation';
import { WeatheredEntityPart } from './helpers/WeatheredEntityPart';
import { StaticProp, type StaticPropModel } from './StaticProp';
import { WinterAnimal } from './WinterAnimal';
import { WinterTerrain } from './WinterTerrain';
import { getWinterSpecies, type WinterSpecies } from './winterWildlife';

const winterSnow = { maxThickness: 0.018, coverageMultiplier: 0.35 };
type PropName = Exclude<(typeof winterCollectionNames)[number], WinterSpecies>;
const models = winterCollectionNames
    .filter((name): name is PropName => !getWinterSpecies(name))
    .map(
        (name): StaticPropModel => ({
            name,
            asset: name,
            disableSnowWithWeather: true,
            parts: [
                {
                    node: `${name}_Model`,
                    snow: winterSnow,
                },
            ],
        }),
    );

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
            <WeatheredEntityPart
                node={nodes.WinterColdFrame_Model}
                material={nodes.WinterColdFrame_Model.material}
                snow={weatherDisabled || disabled ? false : winterSnow}
            />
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
