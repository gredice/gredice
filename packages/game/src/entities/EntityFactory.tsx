import { Edges } from '@react-three/drei/legacy';
import {
    type ComponentType,
    memo,
    type PropsWithChildren,
    useMemo,
} from 'react';
import { EntityDebugEdgesLine } from '../controls/EntityDebugEdgesLine';
import { useEntityInteractionActions } from '../controls/EntityInteractionActions';
import {
    type MovingEntityInteraction,
    PickableGroup,
} from '../controls/PickableGroup';
import { RotatableGroup } from '../controls/RotatableGroup';
import { SelectableGroup } from '../controls/SelectableGroup';
import { SceneBlockDataBoundary } from '../scene/SceneBlockDataBoundary';
import { useSceneBlockData } from '../scene/SceneBlockDataContext';
import { LocalSnowCoverBoundary } from '../snow/useLocalSnowCover';
import type { EntityInstanceProps } from '../types/runtime/EntityInstanceProps';
import {
    getBlockPlacementDropAnimationForBlockId,
    useGameState,
} from '../useGameState';
import { getStackHeight } from '../utils/getStackHeight';
import { areEntityFactoryPropsEqual } from './entityFactoryMemo';
import { entityNameMap } from './entityNameMap';
import { PlacementDropAnimation } from './helpers/PlacementDropAnimation';
import { isEnvironmentAnimalEntityName } from './ladybugs/environmentAnimalPolicy';
import { UnknownEntityPlaceholder } from './UnknownEntityPlaceholder';
import { WinterAnimalInteractionContext } from './WinterAnimal';
import { getWinterSpecies } from './winterWildlife';

export type EntityFactoryProps = {
    name: string;
    noControl?: boolean;
    noRenderInView?: string[];
};

type EntityFactoryComponentProps = EntityFactoryProps & EntityInstanceProps;

const instancedRenderModeDebugColor = '#22c55e';
const componentRenderModeDebugColor = '#f59e0b';
const entityComponents: Record<
    string,
    ComponentType<EntityInstanceProps>
> = entityNameMap;

function EntityRenderModeDebugOverlay({
    stack,
    block,
    instanced,
}: Pick<EntityInstanceProps, 'stack' | 'block'> & { instanced: boolean }) {
    const blockData = useSceneBlockData();
    const currentStackHeight = getStackHeight(blockData, stack, block);

    const blockHeight =
        blockData?.find((entity) => entity.information.name === block.name)
            ?.attributes.height ?? 1;
    const overlayHeight = Math.max(blockHeight, 0.35);
    const overlayScale = 1.05;

    return (
        <mesh
            name={`Debug:EntityRenderMode:${instanced ? 'instanced' : 'component'}:${block.name}:${block.id}`}
            position={[
                stack.position.x,
                currentStackHeight + overlayHeight / 2,
                stack.position.z,
            ]}
            scale={[overlayScale, 1.02, overlayScale]}
            renderOrder={10_001}
            raycast={() => null}
        >
            <boxGeometry args={[1, overlayHeight, 1]} />
            <meshBasicMaterial visible={false} />
            <Edges
                color={
                    instanced
                        ? instancedRenderModeDebugColor
                        : componentRenderModeDebugColor
                }
                LineComponent={EntityDebugEdgesLine}
                threshold={1}
            />
        </mesh>
    );
}

function EntityPlacementDropAnimation({
    children,
    stack,
    block,
    movingInteraction,
}: PropsWithChildren<Pick<EntityInstanceProps, 'stack' | 'block'>> & {
    movingInteraction?: MovingEntityInteraction;
}) {
    const { blocksData } = useEntityInteractionActions();
    const currentStackHeight = getStackHeight(blocksData, stack, block);
    const animation = useGameState((state) =>
        getBlockPlacementDropAnimationForBlockId(
            state.blockPlacementDropAnimations,
            block.id,
        ),
    );
    const bounceAnchor =
        animation?.kind === 'tap' || animation?.kind === 'pickup'
            ? movingInteraction?.bounceAnchor
            : null;

    return (
        <PlacementDropAnimation
            animation={animation}
            block={block}
            particlePosition={
                bounceAnchor ?? [
                    stack.position.x,
                    currentStackHeight,
                    stack.position.z,
                ]
            }
        >
            {children}
        </PlacementDropAnimation>
    );
}

function EntityFactoryComponent({
    name,
    stack,
    block,
    noControl,
    noRenderInView,
    ...rest
}: EntityFactoryComponentProps) {
    const debugVisible = useGameState(
        (state) => state.entityRenderModeDebugVisible,
    );
    const movingInteraction = useMemo<MovingEntityInteraction | undefined>(
        () =>
            getWinterSpecies(block.name)
                ? { actor: null, pressed: false, bounceAnchor: null }
                : undefined,
        [block.name],
    );

    if (isEnvironmentAnimalEntityName(name)) {
        return null;
    }

    const EntityComponent = entityComponents[name];
    const isInstancedInView = noRenderInView?.includes(name) ?? false;

    const debugOverlay = debugVisible ? (
        <SceneBlockDataBoundary>
            <EntityRenderModeDebugOverlay
                stack={stack}
                block={block}
                instanced={isInstancedInView}
            />
        </SceneBlockDataBoundary>
    ) : null;
    if (isInstancedInView) return debugOverlay;

    // Local snow cover (the magic snow block) lies on what stands in it:
    // the entity's snow reads from here whether it is reached.
    const entity = (
        <LocalSnowCoverBoundary x={stack.position.x} z={stack.position.z}>
            {EntityComponent ? (
                <EntityComponent stack={stack} block={block} {...rest} />
            ) : (
                <UnknownEntityPlaceholder
                    stack={stack}
                    block={block}
                    rotation={rest.rotation}
                />
            )}
        </LocalSnowCoverBoundary>
    );

    // Keep the visual subtree attached across bed transitions. The controls
    // remove their handlers in close-up, without rebuilding every mesh,
    // placement group, shadow caster and GPU buffer on the first frame.
    if (noControl) {
        return (
            <>
                {debugOverlay}
                {entity}
            </>
        );
    }

    const entityContent = (
        <EntityPlacementDropAnimation
            stack={stack}
            block={block}
            movingInteraction={movingInteraction}
        >
            <RotatableGroup block={block}>
                {debugOverlay}
                {movingInteraction ? (
                    <WinterAnimalInteractionContext.Provider
                        value={movingInteraction}
                    >
                        {entity}
                    </WinterAnimalInteractionContext.Provider>
                ) : (
                    entity
                )}
            </RotatableGroup>
        </EntityPlacementDropAnimation>
    );

    return (
        <SelectableGroup block={block}>
            <PickableGroup
                stack={stack}
                block={block}
                noControl={noControl}
                movingEntityInteraction={movingInteraction}
            >
                {entityContent}
            </PickableGroup>
        </SelectableGroup>
    );
}

export const EntityFactory = memo(
    EntityFactoryComponent,
    areEntityFactoryPropsEqual,
);
