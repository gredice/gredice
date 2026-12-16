import { useContext } from 'react';
import { type BufferGeometry, MeshStandardMaterial } from 'three';
import { useBlockData } from '../hooks/useBlockData';
import { animated } from '../scene/sceneSpring';
import { seasonalRoles } from '../scene/seasonalRoles';
import { snowPresets } from '../snow/snowPresets';
import { GroundSnowMinCoverageContext } from '../snow/useGroundSnowSurface';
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
import { useAnimatedEntityYaw } from './helpers/useAnimatedEntityRotation';
import { WeatheredEntityPart } from './helpers/WeatheredEntityPart';
import { RetainedEntitySceneContext } from './retainedEntitySceneContext';
import { SnowTerrainMesh } from './SnowTerrainMesh';
import {
    createSharedTerrainRimResources,
    useSharedTerrainRimResource,
} from './terrainRim/terrainRimSharedResources';
import { getWinterPropParts } from './winterPropParts';
import {
    createWinterShoreGeometry,
    getSnowTileHiddenSides,
    getWinterTerrainLayout,
    getWinterTrackJoins,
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

// A side counts as open once the neighbour is clearly lower. The rock is
// modelled 0.42 from the centre and the tile edge is at 0.5.
const cliffOpenSide = 0.03;
const cliffRockReach = 0.42;

// The cap carries the snow of the tiles beside it, closed on every side by a
// lip or by the next tile, and the lips carry the same even depth down over the
// edge. Drifts or a square side would draw a line along it.
const cliffCapSnow = { ...snowPresets.snowTile, hiddenTerrainSides: 0b1111 };
const cliffLipSnow = { ...snowPresets.snow, noiseAmplitude: 0 };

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
    const ice = useSharedTerrainRimResource(shoreMaterials, {
        key: 'icicle',
        create: () =>
            new MeshStandardMaterial({
                vertexColors: true,
                roughness: seasonalRoles.iceBlue.roughness,
            }),
    });
    const disabled = useGameState(
        (state) => state.weatherVisualizationDisabled,
    );
    const snowLies = !(weatherDisabled || disabled);
    const snowMinCoverage = useContext(GroundSnowMinCoverageContext);
    // The rock stands back under the snow on an open side, behind the
    // icicles, and runs on to the tile edge where the cliff continues, so
    // a terrace shows one unbroken face.
    const [east, north, west, south] = clearance.map((gap) =>
        gap > cliffOpenSide ? cliffRockReach : 0.5,
    );
    return (
        <>
            <group
                position-x={(east - west) / 2}
                position-z={(south - north) / 2}
                scale-x={(east + west) / (2 * cliffRockReach)}
                scale-z={(south + north) / (2 * cliffRockReach)}
            >
                {getWinterPropParts('WinterCliff', nodes).map(
                    ({ node, snow: lying }) => (
                        <WeatheredEntityPart
                            key={node}
                            node={nodes[node]}
                            material={nodes[node].material}
                            snow={snowLies && lying}
                            snowMinCoverage={snowMinCoverage}
                        />
                    ),
                )}
            </group>
            <WeatheredEntityPart
                node={nodes.WinterCliff_Cap}
                material={cap}
                snow={snowLies && cliffCapSnow}
                snowMinCoverage={snowMinCoverage}
            />
            {cliffSides.map((side) => {
                if (clearance[side] <= cliffOpenSide) return null;
                const scale = icicleScale(clearance[side]);
                return (
                    <group key={side} rotation-y={(side * Math.PI) / 2}>
                        <WeatheredEntityPart
                            node={nodes.WinterCliff_Lip}
                            material={cap}
                            snow={snowLies && cliffLipSnow}
                            snowMinCoverage={snowMinCoverage}
                        />
                        {scale > 0 && (
                            <group
                                scale-y={scale}
                                position-y={0.319 * (1 - scale)}
                            >
                                <WeatheredEntityPart
                                    node={nodes.WinterCliff_Edges}
                                    material={ice}
                                />
                            </group>
                        )}
                    </group>
                );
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
    const { data } = useBlockData();
    const yaw = useAnimatedEntityYaw(rotation);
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
            rotation-y={yaw}
        >
            {name === 'WinterCliff' ? (
                <SnowCliff
                    clearance={clearance}
                    weatherDisabled={weatherDisabled}
                />
            ) : (
                <>
                    {getWinterPropParts(name, nodes).map(({ node }) => (
                        <WeatheredEntityPart
                            key={node}
                            node={nodes[node]}
                            material={nodes[node].material}
                        />
                    ))}
                    {shore !== 0 && <Shore mask={shore} />}
                    {/* The detail of each tile takes its own quarter turn,
                        so a pond does not repeat one tile. */}
                    <group rotation-y={(detailTurn * Math.PI) / 2}>
                        {glints && bubbles && (
                            <WeatheredEntityPart
                                node={bubbles}
                                material={bubbles.material}
                                castShadow={false}
                            />
                        )}
                        {children}
                    </group>
                </>
            )}
        </animated.group>
    );
}

export type WinterTrackName =
    | 'WinterSledTrack'
    | 'WinterSledTrackCurve'
    | 'WinterSledTrack_Angle';

export function WinterTrack({
    name,
    block,
    rotation,
    stack,
    stacks,
    weatherDisabled,
}: EntityInstanceProps & { name: WinterTrackName }) {
    const { nodes } = useGameGLTF(name);
    const { data } = useBlockData();
    const scene = useContext(RetainedEntitySceneContext);
    const preview = useContext(EntityPreviewContext);
    const disabled = useGameState(
        (state) => state.weatherVisualizationDisabled,
    );
    const yaw = useAnimatedEntityYaw(rotation);
    const height = getStackHeight(data, stack, block);
    const ramp = name === 'WinterSledTrack_Angle';
    const neighbours = preview
        ? empty
        : scene.length
          ? scene
          : (stacks ?? empty);
    const buried = getSnowTileHiddenSides(
        neighbours,
        data,
        stack.position,
        height,
        rotation,
    );
    // Only the crest is at the full tile height of the ramp.
    const hiddenSides = ramp ? buried & 1 : buried;
    const trackJoins = getWinterTrackJoins(
        neighbours,
        data,
        stack.position,
        height,
        name,
        rotation,
    );
    return (
        <animated.group
            name={`${name}:${block.id}`}
            position={stack.position.clone().setY(height)}
            rotation-y={yaw}
        >
            {getWinterPropParts(name, nodes).map(({ node: nodeName }) => {
                const node = nodes[nodeName];
                return (
                    <SnowTerrainMesh
                        key={nodeName}
                        geometry={node.geometry}
                        blockId={block.id}
                        terrainOrigin={[
                            stack.position.x,
                            height,
                            stack.position.z,
                        ]}
                        terrainRotation={rotation}
                        material={node.material}
                        name={node.name}
                        position={node.position}
                        rotation={node.rotation}
                        scale={node.scale}
                        visible={node.visible}
                        weatherDisabled={weatherDisabled || disabled}
                        track={ramp ? 'ramp' : 'flat'}
                        trackJoins={trackJoins}
                        hiddenSides={hiddenSides}
                    />
                );
            })}
        </animated.group>
    );
}
