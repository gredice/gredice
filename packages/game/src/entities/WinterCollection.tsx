import { getGardenBlockSpan } from '@gredice/js/gardenBlocks';
import {
    getWinterPreview,
    winterCollectionNames,
} from '@gredice/js/winterCollection';
import { useContext } from 'react';
import { DoubleSide } from 'three';
import { useBlockData } from '../hooks/useBlockData';
import { useCurrentGarden } from '../hooks/useCurrentGarden';
import { usePlantModel } from '../hooks/usePlantModel';
import type { GLTFResult } from '../models/GameAssets';
import { animated } from '../scene/sceneSpring';
import { GroundSnowMinCoverageContext } from '../snow/useGroundSnowSurface';
import type { EntityInstanceProps } from '../types/runtime/EntityInstanceProps';
import { useGameState } from '../useGameState';
import { getStackHeight, useStackHeight } from '../utils/getStackHeight';
import { useGameGLTF } from '../utils/useGameGLTF';
import { EntityNeighborStacksContext } from './helpers/EntityNeighborStacksContext';
import { useAnimatedEntityYaw } from './helpers/useAnimatedEntityRotation';
import { WeatheredEntityPart } from './helpers/WeatheredEntityPart';
import { StaticProp } from './StaticProp';
import { WinterAnimal } from './WinterAnimal';
import { WinterTerrain, WinterTrack } from './WinterTerrain';
import { getWinterPropParts } from './winterPropParts';
import {
    getWinterSnowBorderVariant,
    isWinterSnowBorder,
    resolveWinterSnowBorderNeighbors,
    type WinterSnowBorderName,
} from './winterSnowBorder';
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
    const { nodes } = usePlantModel('WinterColdFrame');
    const height = useStackHeight(stack, block);
    const yaw = useAnimatedEntityYaw(rotation);
    const disabled = useGameState(
        (state) => state.weatherVisualizationDisabled,
    );
    return (
        <animated.group
            name={`WinterColdFrame:${block.id}`}
            position={stack.position.clone().setY(height)}
            rotation-y={yaw}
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
                {/* A pale pane, opaque enough to show over soil and timber. */}
                <meshStandardMaterial
                    vertexColors
                    transparent
                    opacity={0.4}
                    depthWrite={false}
                    side={DoubleSide}
                    roughness={0.15}
                />
            </WeatheredEntityPart>
        </animated.group>
    );
}

// A run of snow borders is one bank: a piece joins its neighbours square at
// the tile edge and rounds down to the ground where the run stops.
function WinterSnowBorder({
    name,
    stack,
    block,
    rotation,
    weatherDisabled,
}: EntityInstanceProps & { name: WinterSnowBorderName }) {
    const { nodes } = useGameGLTF(name);
    const height = useStackHeight(stack, block);
    const yaw = useAnimatedEntityYaw(rotation);
    const disabled = useGameState(
        (state) => state.weatherVisualizationDisabled,
    );
    const { data: garden } = useCurrentGarden();
    const snowMinCoverage = useContext(GroundSnowMinCoverageContext);
    const neighborStacks = useContext(EntityNeighborStacksContext);
    const { data: blockData } = useBlockData();
    const variant = getWinterSnowBorderVariant(
        name,
        rotation,
        resolveWinterSnowBorderNeighbors(
            neighborStacks ?? garden?.stacks,
            stack,
            block,
            (other, otherBlock) => getStackHeight(blockData, other, otherBlock),
        ),
    );
    return (
        <animated.group
            name={`${name}:${block.id}`}
            position={stack.position.clone().setY(height)}
            rotation-y={yaw}
        >
            {getWinterPropParts(name, nodes).map(({ node, snow }) => (
                <WeatheredEntityPart
                    key={variant}
                    node={nodes[`${name}_${variant}`]}
                    material={nodes[node].material}
                    snow={weatherDisabled || disabled ? false : snow}
                    snowMinCoverage={snowMinCoverage}
                />
            ))}
        </animated.group>
    );
}

export function WinterCollection(props: EntityInstanceProps) {
    const { name } = props.block;
    const groundSnowMinCoverage = useContext(GroundSnowMinCoverageContext);
    if (name === 'WinterCliff' || name === 'WinterLakeIce')
        return <WinterTerrain {...props} name={name} />;
    if (
        name === 'WinterSledTrack' ||
        name === 'WinterSledTrackCurve' ||
        name === 'WinterSledTrack_Angle'
    )
        return <WinterTrack {...props} name={name} />;
    if (name === 'WinterColdFrame') return <WinterColdFrame {...props} />;
    if (isWinterSnowBorder(name))
        return <WinterSnowBorder {...props} name={name} />;
    const species = getWinterSpecies(name);
    if (species) return <WinterAnimal {...props} species={species} />;
    const model = models.find((entry) => entry.name === name);
    if (!model) return null;
    const entity = (
        <StaticProp
            {...props}
            model={model}
            // The treads are ground: their snow comes and goes with the snow
            // tiles around them.
            snowMinCoverage={
                name === 'WinterSnowSteps' ? groundSnowMinCoverage : undefined
            }
        />
    );
    if (name !== 'WinterWheelbarrow') return entity;
    const span = getGardenBlockSpan(getWinterPreview(name), props.rotation);
    return (
        <group position={[(span.width - 1) / 2, 0, (span.depth - 1) / 2]}>
            {entity}
        </group>
    );
}
