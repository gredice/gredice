import { animated } from '../scene/sceneSpring';
import { SnowOverlay } from '../snow/SnowOverlay';
import { snowPresets } from '../snow/snowPresets';
import type { EntityInstanceProps } from '../types/runtime/EntityInstanceProps';
import { useGameState } from '../useGameState';
import { useStackHeight } from '../utils/getStackHeight';
import { useGameGLTF } from '../utils/useGameGLTF';
import {
    groundSurfaceColors,
    useGroundPatchStandardMaterial,
} from './helpers/groundPatchMaterial';
import { useAnimatedEntityRotation } from './helpers/useAnimatedEntityRotation';
import { StandaloneMagicSnowFlakes } from './StandaloneMagicSnowFlakes';

/** The mesh is centred on the middle of the block; its top is this far up. */
const blockHalfHeight = 0.2;

/**
 * The magic snow block on its own, as a HUD drag preview and an entity
 * viewer draw it: a snow block with snow falling on its one tile, the same
 * flakes as in the garden. In the garden it is drawn with the other snow
 * blocks (`EntityInstances`), its ice body by the terrain rim and its
 * snowfall by `MagicSnowfall`, over the whole patch of snow it lies in.
 */
export function BlockSnowFalling({
    stack,
    block,
    rotation,
    weatherDisabled,
}: EntityInstanceProps) {
    const { nodes } = useGameGLTF('BlockSand');
    const [animatedRotation] = useAnimatedEntityRotation(rotation);
    const currentStackHeight = useStackHeight(stack, block);
    const snowMaterial = useGroundPatchStandardMaterial({
        color: groundSurfaceColors.snow,
        metalness: 0,
        roughness: 0.8,
        surface: 'snow',
    });

    // Weather visuals off (a player setting, or a preview capture) hides the
    // falling flakes; a frozen frame would show them hanging in mid-air.
    const weatherVisualizationDisabled = useGameState(
        (state) => state.weatherVisualizationDisabled,
    );

    return (
        <animated.group
            position={stack.position
                .clone()
                .setY(currentStackHeight + blockHalfHeight)}
            rotation={animatedRotation as unknown as [number, number, number]}
        >
            <mesh
                castShadow
                receiveShadow
                geometry={nodes.Block_Sand_1.geometry}
                material={snowMaterial}
            />
            <SnowOverlay
                geometry={nodes.Block_Sand_1.geometry}
                {...snowPresets.snow}
            />
            {!weatherDisabled && !weatherVisualizationDisabled && (
                <group position={[0, blockHalfHeight, 0]}>
                    <StandaloneMagicSnowFlakes
                        depth={1}
                        seedKey="preview"
                        width={1}
                    />
                </group>
            )}
        </animated.group>
    );
}
