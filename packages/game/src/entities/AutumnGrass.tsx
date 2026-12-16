import {
    autumnGrassSelectionAnchors,
    autumnGrassWind,
    getAutumnGrass,
} from '@gredice/js/autumnGrasses';
import { animated } from '../scene/sceneSpring';
import type { EntityInstanceProps } from '../types/runtime/EntityInstanceProps';
import { useGameState } from '../useGameState';
import { useStackHeight } from '../utils/getStackHeight';
import { useGameGLTF } from '../utils/useGameGLTF';
import { useAnimatedEntityYaw } from './helpers/useAnimatedEntityRotation';
import { WindWeatheredEntityPart } from './helpers/WindWeatheredEntityPart';

export function AutumnGrass({
    stack,
    block,
    rotation,
    weatherDisabled,
}: EntityInstanceProps) {
    const modelName = getAutumnGrass(block.name)?.name ?? 'AutumnGrassTuft';
    const { nodes } = useGameGLTF(modelName);
    const node =
        modelName === 'AutumnGrassTuft'
            ? nodes.AutumnGrassTuft_Foliage
            : nodes.AutumnSeedHeads_Foliage;
    const height = useStackHeight(stack, block);
    const yaw = useAnimatedEntityYaw(rotation);
    const globallyDisabled = useGameState(
        (state) => state.weatherVisualizationDisabled,
    );
    const disabled = weatherDisabled || globallyDisabled;
    return (
        <animated.group
            name={`AutumnGrass:${block.id}`}
            position={stack.position.clone().setY(height)}
            rotation-y={yaw}
        >
            <group
                name={`AutumnGrass:selection:${block.id}`}
                position={autumnGrassSelectionAnchors[modelName]}
            />
            {autumnGrassWind.roots.map((position, index) => (
                <group
                    key={`${position[0]}:${position[2]}`}
                    name={`AutumnGrass:wind-root:${index}:${block.id}`}
                    position={position}
                />
            ))}
            <group
                name={`AutumnGrass:wind-foliage:${block.id}`}
                userData={{ role: 'ornamental-grass', ...autumnGrassWind }}
            >
                <WindWeatheredEntityPart
                    node={node}
                    windRole={
                        modelName === 'AutumnGrassTuft' ? 'grass' : 'seed-heads'
                    }
                    seed={block.id}
                    disabled={Boolean(disabled)}
                    snow={
                        disabled
                            ? false
                            : { maxThickness: 0.008, coverageMultiplier: 0.25 }
                    }
                    rain={disabled ? false : { glossiness: 0.08 }}
                />
            </group>
        </animated.group>
    );
}
