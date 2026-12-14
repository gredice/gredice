import { useContext } from 'react';
import { useBlockData } from '../hooks/useBlockData';
import type { EntityInstanceProps } from '../types/runtime/EntityInstanceProps';
import { getStackHeight } from '../utils/stackHeightCore';
import { useGameGLTF } from '../utils/useGameGLTF';
import { EntityPreviewContext } from './helpers/EntityPreviewContext';
import {
    groundSurfaceColors,
    useGroundPatchStandardMaterial,
} from './helpers/groundPatchMaterial';
import { RetainedEntitySceneContext } from './retainedEntitySceneContext';
import { SnowTerrainMesh } from './SnowTerrainMesh';
import { getSnowTileHiddenSides } from './winterTerrainLayout';

export function BlockSnow({
    stack,
    block,
    stacks,
    weatherDisabled,
}: EntityInstanceProps) {
    const { nodes } = useGameGLTF('BlockSand');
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
          )
        : 0;
    const geometry = nodes.Block_Sand_1.geometry;
    const snowMaterial = useGroundPatchStandardMaterial({
        color: groundSurfaceColors.snow,
        metalness: 0,
        roughness: 0.8,
        surface: 'snow',
    });

    return (
        <group position={stack.position.clone().setY(currentStackHeight + 0.2)}>
            <SnowTerrainMesh
                geometry={geometry}
                blockId={block.id}
                terrainOrigin={[
                    stack.position.x,
                    currentStackHeight + 0.2,
                    stack.position.z,
                ]}
                hiddenSides={hiddenSides}
                material={snowMaterial}
                weatherDisabled={weatherDisabled}
            />
        </group>
    );
}
