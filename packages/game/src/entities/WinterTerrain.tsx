import { useContext } from 'react';
import { type BufferGeometry, MeshStandardMaterial } from 'three';
import { useBlockData } from '../hooks/useBlockData';
import { animated } from '../scene/sceneSpring';
import { seasonalRoles } from '../scene/seasonalRoles';
import { snowPresets } from '../snow/snowPresets';
import type { EntityInstanceProps } from '../types/runtime/EntityInstanceProps';
import type { Stack } from '../types/Stack';
import { useGameState } from '../useGameState';
import { getStackHeight } from '../utils/stackHeightCore';
import { useGameGLTF } from '../utils/useGameGLTF';
import { EntityPreviewContext } from './helpers/EntityPreviewContext';
import {
    groundSurfaceColors,
    useGroundPatchStandardMaterial,
} from './helpers/groundPatchMaterial';
import { useAnimatedEntityRotation } from './helpers/useAnimatedEntityRotation';
import { WeatheredEntityPart } from './helpers/WeatheredEntityPart';
import { RetainedEntitySceneContext } from './retainedEntitySceneContext';
import {
    createSharedTerrainRimResources,
    useSharedTerrainRimResource,
} from './terrainRim/terrainRimSharedResources';
import { getWinterPropParts } from './winterPropParts';
import {
    createWinterShoreGeometry,
    getWinterTerrainLayout,
    icicleScale,
} from './winterTerrainLayout';

const empty: Stack[] = [];
const cliffSides = [0, 1, 2, 3];
const shoreShapes = createSharedTerrainRimResources<BufferGeometry>((shape) =>
    shape.dispose(),
);
const shoreMaterials = createSharedTerrainRimResources<MeshStandardMaterial>(
    (material) => material.dispose(),
);

function Shore({ mask }: { mask: number }) {
    const geometry = useSharedTerrainRimResource(shoreShapes, {
        key: String(mask),
        create: () => createWinterShoreGeometry(mask),
    });
    const material = useSharedTerrainRimResource(shoreMaterials, {
        key: 'rime',
        create: () =>
            new MeshStandardMaterial({
                color: seasonalRoles.rime.albedo,
                roughness: seasonalRoles.rime.roughness,
            }),
    });
    return <mesh geometry={geometry} material={material} receiveShadow />;
}

function SnowCliff({
    clearance,
    weatherDisabled,
}: {
    clearance: number[];
    weatherDisabled?: boolean;
}) {
    const { nodes } = useGameGLTF('WinterCliff');
    const cap = useGroundPatchStandardMaterial({
        color: groundSurfaceColors.snow,
        metalness: 0,
        roughness: seasonalRoles.snow.roughness,
        surface: 'snow',
    });
    const disabled = useGameState(
        (state) => state.weatherVisualizationDisabled,
    );
    const edge = nodes.WinterCliff_Edges;
    return (
        <>
            <WeatheredEntityPart
                node={nodes.WinterCliff_Cap}
                material={cap}
                snow={weatherDisabled || disabled ? false : snowPresets.snow}
            />
            {cliffSides.map((side) => {
                const scale = icicleScale(clearance[side]);
                return scale > 0 ? (
                    <group
                        key={side}
                        rotation-y={(side * Math.PI) / 2}
                        scale-y={scale}
                        position-y={0.319 * (1 - scale)}
                    >
                        <WeatheredEntityPart
                            node={edge}
                            material={edge.material}
                        />
                    </group>
                ) : null;
            })}
        </>
    );
}

export function WinterTerrain({
    name,
    stack,
    stacks,
    block,
    rotation,
    weatherDisabled,
    children,
}: EntityInstanceProps & {
    name: 'WinterLakeIce' | 'WinterMagicIce' | 'WinterCliff';
    children?: React.ReactNode;
}) {
    const { nodes } = useGameGLTF(name);
    const scene = useContext(RetainedEntitySceneContext);
    const preview = useContext(EntityPreviewContext);
    const disabled = useGameState(
        (state) => state.weatherVisualizationDisabled,
    );
    const { data } = useBlockData();
    const [turn] = useAnimatedEntityRotation(rotation);
    const height = getStackHeight(data, stack, block);
    const neighbours = preview
        ? empty
        : scene.length
          ? scene
          : (stacks ?? empty);
    const { shore, clearance, glints, detailTurn } = getWinterTerrainLayout(
        neighbours,
        data,
        stack.position,
        height,
        rotation,
    );
    const bubbles =
        name === 'WinterCliff' ? undefined : nodes[`${name}_Glints`];
    return (
        <animated.group
            name={`${name}:${block.id}`}
            position={stack.position.clone().setY(height)}
            rotation-y={turn?.to((_, y) => y)}
        >
            {getWinterPropParts(name, nodes).map(({ node, snow }) => (
                <WeatheredEntityPart
                    key={node}
                    node={nodes[node]}
                    material={nodes[node].material}
                    snow={
                        name !== 'WinterCliff' || weatherDisabled || disabled
                            ? false
                            : snow
                    }
                />
            ))}
            {name === 'WinterCliff' ? (
                <SnowCliff
                    clearance={clearance}
                    weatherDisabled={weatherDisabled}
                />
            ) : (
                <>
                    {shore !== 0 && <Shore mask={shore} />}
                    {glints && bubbles && (
                        <group rotation-y={(detailTurn * Math.PI) / 2}>
                            <WeatheredEntityPart
                                node={bubbles}
                                material={bubbles.material}
                                castShadow={false}
                            />
                        </group>
                    )}
                    {children}
                </>
            )}
        </animated.group>
    );
}
