import { useContext } from 'react';
import type { BufferGeometry } from 'three';
import { useBlockData } from '../hooks/useBlockData';
import { animated } from '../scene/sceneSpring';
import type { EntityInstanceProps } from '../types/runtime/EntityInstanceProps';
import { getStackHeight } from '../utils/stackHeightCore';
import { useGameGLTF } from '../utils/useGameGLTF';
import { EntityPreviewContext } from './helpers/EntityPreviewContext';
import {
    groundSurfaceColors,
    useGroundPatchStandardMaterial,
} from './helpers/groundPatchMaterial';
import { useAnimatedEntityYaw } from './helpers/useAnimatedEntityRotation';
import { RetainedEntitySceneContext } from './retainedEntitySceneContext';
import { SnowTerrainMesh } from './SnowTerrainMesh';
import { getSnowTileHiddenSides } from './winterTerrainLayout';

export function BlockSnow(props: EntityInstanceProps) {
    const { nodes } = useGameGLTF('BlockSand');
    return (
        <SnowTile
            {...props}
            rotation={0}
            geometry={nodes.Block_Sand_1.geometry}
        />
    );
}

export function SnowTile({
    geometry,
    rotation,
    stack,
    block,
    stacks,
    weatherDisabled,
}: EntityInstanceProps & { geometry: BufferGeometry }) {
    const yaw = useAnimatedEntityYaw(rotation);
    const { data } = useBlockData();
    const scene = useContext(RetainedEntitySceneContext);
    const preview = useContext(EntityPreviewContext);
    const currentStackHeight = getStackHeight(data, stack, block);
    const neighbours = preview ? undefined : scene.length ? scene : stacks;
    const hiddenSides = neighbours
        ? getSnowTileHiddenSides(
              neighbours,
              data,
              stack.position,
              currentStackHeight,
              rotation,
          )
        : 0;
    const snowMaterial = useGroundPatchStandardMaterial({
        color: groundSurfaceColors.snow,
        metalness: 0,
        roughness: 0.8,
        surface: 'snow',
    });

    return (
        <animated.group
            rotation-y={yaw}
            position={stack.position.clone().setY(currentStackHeight + 0.2)}
        >
            <SnowTerrainMesh
                geometry={geometry}
                blockId={block.id}
                terrainOrigin={[
                    stack.position.x,
                    currentStackHeight + 0.2,
                    stack.position.z,
                ]}
                terrainRotation={rotation}
                hiddenSides={hiddenSides}
                snowSkirts={block.name !== 'Block_Snow'}
                material={snowMaterial}
                weatherDisabled={weatherDisabled}
            />
        </animated.group>
    );
}
