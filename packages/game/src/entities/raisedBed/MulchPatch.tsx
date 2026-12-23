import { useThree } from '@react-three/fiber';
import {
    memo,
    Suspense,
    useCallback,
    useContext,
    useEffect,
    useId,
    useLayoutEffect,
    useMemo,
    useRef,
} from 'react';
import { type BufferGeometry, DoubleSide, MeshStandardMaterial } from 'three';
import { useBlockData } from '../../hooks/useBlockData';
import type { GLTFResult } from '../../models/GameAssets';
import { EntityGridBlock } from '../../scene/resources/EntityGridBlock';
import { EntityGridStreamContext } from '../../scene/resources/EntityGridStreamContext';
import { isWebGpuRenderer } from '../../scene/sceneRenderer';
import { countGeometryTriangles } from '../../scene/weatherSurfaceGeometry';
import { registerWeatherSurfaceRenderEntry } from '../../scene/weatherSurfaceRenderRegistry';
import { nativeGarden } from '../../scene/webgpu/nativeGarden';
import {
    SnowOverlay,
    useSnowMaterial,
    useSnowOverlayVisible,
} from '../../snow/SnowOverlay';
import { snowPresets } from '../../snow/snowPresets';
import { useLocalSnowCoverReachesAny } from '../../snow/useLocalSnowCover';
import type { EntityInstanceProps } from '../../types/runtime/EntityInstanceProps';
import type { Stack } from '../../types/Stack';
import { useGameState } from '../../useGameState';
import { getStackHeight, useStackHeight } from '../../utils/getStackHeight';
import { useGameGLTF } from '../../utils/useGameGLTF';
import {
    type EntityBlockInstance,
    EntityInstancesGeometry,
    useEntityBlockInstances,
} from '../EntityInstancesBlock';
import { createPlacementDropAnimationRenderIdsSelector } from '../placementAnimationChunks';
import {
    chunkGroundMulchTiles,
    createGroundMulchBatchGeometry,
    createGroundMulchGeometryCache,
    type GroundMulchChunk,
    type GroundMulchGeometryCache,
    type GroundMulchVariant,
    getGroundMulchChunkBatches,
    getGroundMulchTiles,
    groundMulchSize,
    groundMulchSnowLift,
    groupGroundMulchVariants,
    resolveGroundMulchPatch,
} from './groundMulchBatches';
import {
    createMulchBlockPatchGeometry,
    isMulchBlockName,
    isolatedMulchPatchConnectionMask,
    type MulchBlockName,
    type MulchPatchPieceOptions,
    type MulchPatchTarget,
    type MulchPieceDetail,
    mulchBlockNames,
    resolveMulchPatchConnectionMask,
} from './mulchPatchGeometry';

const mulchModelNodes = {
    MulchCoconut: 'Mulch_Coconut',
    MulchHey: 'Mulch_Hey',
    MulchWood: 'Mulch_Wood',
} satisfies Record<MulchBlockName, keyof GLTFResult['nodes']>;

const mulchPatchVertexParameters = `
attribute float mulchEdge;
attribute vec4 mulchBounds;
attribute vec4 mulchExposedEdges;
attribute vec4 mulchInnerCorners;
varying vec3 vMulchPatchPosition;
varying float vMulchEdge;
varying vec4 vMulchBounds;
varying vec4 vMulchExposedEdges;
varying vec4 vMulchInnerCorners;
`;

const mulchPatchVertex = (bakedTileSpace: boolean) => `
vMulchPatchPosition = ${bakedTileSpace ? 'mulchTilePosition' : 'position'};
vMulchEdge = mulchEdge;
vMulchBounds = mulchBounds;
vMulchExposedEdges = mulchExposedEdges;
vMulchInnerCorners = mulchInnerCorners;
`;

const mulchPatchFragmentParameters = `
varying vec3 vMulchPatchPosition;
varying float vMulchEdge;
varying vec4 vMulchBounds;
varying vec4 vMulchExposedEdges;
varying vec4 vMulchInnerCorners;
`;

const mulchPatchColorFragment = `
const float mulchPatchInnerCornerRadius = 0.11;
const float mulchPatchStraightEdgeBandWidth = 0.14;
const float mulchPatchInnerEdgeBandWidth = 0.055;
float mulchPatchStraightEdgeDistance = 1000.0;
float mulchPatchInnerEdgeDistance = 1000.0;
if (vMulchExposedEdges.x > 0.5) {
    mulchPatchStraightEdgeDistance = min(mulchPatchStraightEdgeDistance, abs(vMulchPatchPosition.x - vMulchBounds.y));
}
if (vMulchExposedEdges.y > 0.5) {
    mulchPatchStraightEdgeDistance = min(mulchPatchStraightEdgeDistance, abs(vMulchPatchPosition.z - vMulchBounds.z));
}
if (vMulchExposedEdges.z > 0.5) {
    mulchPatchStraightEdgeDistance = min(mulchPatchStraightEdgeDistance, abs(vMulchPatchPosition.x - vMulchBounds.x));
}
if (vMulchExposedEdges.w > 0.5) {
    mulchPatchStraightEdgeDistance = min(mulchPatchStraightEdgeDistance, abs(vMulchPatchPosition.z - vMulchBounds.w));
}
if (
    vMulchInnerCorners.x > 0.5 &&
    vMulchPatchPosition.x > vMulchBounds.y - mulchPatchInnerCornerRadius - mulchPatchInnerEdgeBandWidth &&
    vMulchPatchPosition.z < vMulchBounds.z + mulchPatchInnerCornerRadius + mulchPatchInnerEdgeBandWidth
) {
    mulchPatchInnerEdgeDistance = min(
        mulchPatchInnerEdgeDistance,
        abs(length(vMulchPatchPosition.xz - vec2(vMulchBounds.y, vMulchBounds.z)) - mulchPatchInnerCornerRadius)
    );
}
if (
    vMulchInnerCorners.y > 0.5 &&
    vMulchPatchPosition.x > vMulchBounds.y - mulchPatchInnerCornerRadius - mulchPatchInnerEdgeBandWidth &&
    vMulchPatchPosition.z > vMulchBounds.w - mulchPatchInnerCornerRadius - mulchPatchInnerEdgeBandWidth
) {
    mulchPatchInnerEdgeDistance = min(
        mulchPatchInnerEdgeDistance,
        abs(length(vMulchPatchPosition.xz - vec2(vMulchBounds.y, vMulchBounds.w)) - mulchPatchInnerCornerRadius)
    );
}
if (
    vMulchInnerCorners.z > 0.5 &&
    vMulchPatchPosition.x < vMulchBounds.x + mulchPatchInnerCornerRadius + mulchPatchInnerEdgeBandWidth &&
    vMulchPatchPosition.z < vMulchBounds.z + mulchPatchInnerCornerRadius + mulchPatchInnerEdgeBandWidth
) {
    mulchPatchInnerEdgeDistance = min(
        mulchPatchInnerEdgeDistance,
        abs(length(vMulchPatchPosition.xz - vec2(vMulchBounds.x, vMulchBounds.z)) - mulchPatchInnerCornerRadius)
    );
}
if (
    vMulchInnerCorners.w > 0.5 &&
    vMulchPatchPosition.x < vMulchBounds.x + mulchPatchInnerCornerRadius + mulchPatchInnerEdgeBandWidth &&
    vMulchPatchPosition.z > vMulchBounds.w - mulchPatchInnerCornerRadius - mulchPatchInnerEdgeBandWidth
) {
    mulchPatchInnerEdgeDistance = min(
        mulchPatchInnerEdgeDistance,
        abs(length(vMulchPatchPosition.xz - vec2(vMulchBounds.x, vMulchBounds.w)) - mulchPatchInnerCornerRadius)
    );
}
float mulchPatchStraightEdgeBand = 1.0 - smoothstep(0.0, mulchPatchStraightEdgeBandWidth, mulchPatchStraightEdgeDistance);
float mulchPatchInnerEdgeBand = 1.0 - smoothstep(0.0, mulchPatchInnerEdgeBandWidth, mulchPatchInnerEdgeDistance);
float mulchPatchEdgeBand = max(mulchPatchStraightEdgeBand, mulchPatchInnerEdgeBand);
float mulchPatchShade = max(vMulchEdge, mulchPatchEdgeBand * 0.82);
// A faint edge tone only: the rounded edge itself carries the shading.
diffuseColor.rgb *= mix(1.0, 0.9, mulchPatchShade);
`;

type StackMulchPatchTarget = MulchPatchTarget & {
    blockId: string;
    stackX: number;
    stackZ: number;
};

function createMulchPatchMaterial(bakedTileSpace: boolean, native: boolean) {
    // The bed and every piece bring their colour per vertex.
    const material = native
        ? nativeGarden().createNativeMulchPatchMaterial(bakedTileSpace)
        : new MeshStandardMaterial();
    material.setValues({
        metalness: 0,
        roughness: 0.8,
        side: DoubleSide,
        vertexColors: true,
    });

    if (native) return material;

    material.onBeforeCompile = (shader) => {
        const vertexParameters = bakedTileSpace
            ? `${mulchPatchVertexParameters}\nattribute vec3 mulchTilePosition;`
            : mulchPatchVertexParameters;
        shader.vertexShader = shader.vertexShader
            .replace(
                '#include <common>',
                `#include <common>\n${vertexParameters}`,
            )
            .replace(
                '#include <begin_vertex>',
                `#include <begin_vertex>\n${mulchPatchVertex(bakedTileSpace)}`,
            );
        shader.fragmentShader = shader.fragmentShader
            .replace(
                '#include <common>',
                `#include <common>\n${mulchPatchFragmentParameters}`,
            )
            .replace(
                '#include <color_fragment>',
                `#include <color_fragment>\n${mulchPatchColorFragment}`,
            );
    };
    material.customProgramCacheKey = () =>
        `mulch-patch-edge-shading-v3:${bakedTileSpace}`;
    material.needsUpdate = true;

    return material;
}

export function MulchPatchMaterial({
    bakedTileSpace = false,
}: {
    bakedTileSpace?: boolean;
}) {
    const native = useThree((state) => isWebGpuRenderer(state.renderer));
    const material = useMemo(
        () => createMulchPatchMaterial(bakedTileSpace, native),
        [bakedTileSpace, native],
    );

    useEffect(() => () => material.dispose(), [material]);

    return <primitive attach="material" object={material} />;
}

/**
 * One mulch patch: the bed for `mask`, with the pieces of the block's model
 * lying on it. Suspends while the model loads. A new `detail` builds a new
 * patch and frees the old one, with the snow overlay made from it.
 */
export function useMulchPatchGeometry({
    blockName,
    detail = 'full',
    mask,
    pieceOverhang,
    pieceRepeat,
    pieceScale,
    pieceTurns,
    pieceWallInset,
}: {
    blockName: MulchBlockName;
    detail?: MulchPieceDetail;
    mask: number;
} & MulchPatchPieceOptions) {
    const { nodes } = useGameGLTF(blockName);
    const model = nodes[mulchModelNodes[blockName]].geometry;
    const [repeatX = 1, repeatZ = 1] = pieceRepeat ?? [];
    const [wallInsetX, wallInsetZ] = pieceWallInset ?? [];
    const geometry = useMemo(
        () =>
            createMulchBlockPatchGeometry({
                blockName,
                detail,
                mask,
                model,
                pieceOverhang,
                pieceRepeat: [repeatX, repeatZ],
                pieceScale,
                pieceTurns,
                pieceWallInset:
                    wallInsetX === undefined || wallInsetZ === undefined
                        ? undefined
                        : [wallInsetX, wallInsetZ],
            }),
        [
            blockName,
            detail,
            mask,
            model,
            pieceOverhang,
            pieceScale,
            pieceTurns,
            repeatX,
            repeatZ,
            wallInsetX,
            wallInsetZ,
        ],
    );

    useEffect(() => () => geometry.dispose(), [geometry]);

    return geometry;
}

function createStackMulchPatchTargets({
    blockData,
    stacks,
}: {
    blockData: ReturnType<typeof useBlockData>['data'];
    stacks: Stack[] | undefined;
}) {
    if (!blockData || !stacks) {
        return [];
    }

    const targets: StackMulchPatchTarget[] = [];

    for (const stack of stacks) {
        for (const block of stack.blocks) {
            if (!isMulchBlockName(block.name)) {
                continue;
            }

            targets.push({
                blockId: block.id,
                position: [
                    stack.position.x,
                    getStackHeight(blockData, stack, block),
                    stack.position.z,
                ],
                size: groundMulchSize,
                stackX: stack.position.x,
                stackZ: stack.position.z,
            });
        }
    }

    return targets;
}

function findStackMulchPatchTarget({
    blockId,
    stackX,
    stackZ,
    targets,
}: {
    blockId: string;
    stackX: number;
    stackZ: number;
    targets: StackMulchPatchTarget[];
}) {
    return targets.find(
        (target) =>
            target.blockId === blockId &&
            target.stackX === stackX &&
            target.stackZ === stackZ,
    );
}

function MulchPatchMesh({
    blockName,
    mask,
}: {
    blockName: MulchBlockName;
    mask: number;
}) {
    const geometry = useMulchPatchGeometry({ blockName, mask });

    return (
        <mesh castShadow receiveShadow geometry={geometry}>
            <MulchPatchMaterial />
            <SnowOverlay geometry={geometry} {...snowPresets.mulch} />
        </mesh>
    );
}

export function MulchPatchEntity({
    block,
    rotation,
    stack,
    stacks,
}: EntityInstanceProps) {
    const { data: blockData } = useBlockData();
    const currentStackHeight = useStackHeight(stack, block);
    const targets = useMemo(
        () => createStackMulchPatchTargets({ blockData, stacks }),
        [blockData, stacks],
    );
    const target = findStackMulchPatchTarget({
        blockId: block.id,
        stackX: stack.position.x,
        stackZ: stack.position.z,
        targets,
    });

    if (!isMulchBlockName(block.name)) {
        return null;
    }

    const { mask, turns } = resolveGroundMulchPatch(
        block.name,
        stack.position.x,
        stack.position.z,
        rotation,
        target
            ? resolveMulchPatchConnectionMask(target, targets)
            : isolatedMulchPatchConnectionMask,
    );

    return (
        <group
            position={[stack.position.x, currentStackHeight, stack.position.z]}
            rotation={[0, turns * (Math.PI / 2), 0]}
        >
            <Suspense fallback={null}>
                <MulchPatchMesh blockName={block.name} mask={mask} />
            </Suspense>
        </group>
    );
}

type GroundMulchSnowProps = {
    renderSnow?: boolean;
    snowOverlayMinCoverage?: number;
};

function MulchPatchInstancedMesh({
    geometry,
    instances,
    instanceKey,
    renderSnow,
    snowOverlayMinCoverage,
}: GroundMulchSnowProps & {
    geometry: BufferGeometry;
    instances: EntityBlockInstance[];
    instanceKey: string;
}) {
    return (
        <EntityInstancesGeometry
            geometry={geometry}
            instanceKey={instanceKey}
            instances={instances}
            materialNode={<MulchPatchMaterial />}
            renderSnow={renderSnow}
            snow={snowPresets.mulch}
            snowLift={groundMulchSnowLift}
            snowOverlayMinCoverage={snowOverlayMinCoverage}
        />
    );
}

function ActiveMulchPatchGroup({
    blockName,
    detail,
    variant,
    ...snow
}: GroundMulchSnowProps & {
    blockName: MulchBlockName;
    detail: MulchPieceDetail;
    variant: GroundMulchVariant<EntityBlockInstance>;
}) {
    const geometry = useMulchPatchGeometry({
        blockName,
        detail,
        mask: variant.mask,
    });

    return (
        <MulchPatchInstancedMesh
            geometry={geometry}
            instanceKey={`${blockName}:mulch-patch:active:${variant.mask}`}
            instances={variant.instances}
            {...snow}
        />
    );
}

function GroundMulchBatch({
    blockName,
    geometryCache,
    instanceKey,
    variants,
    ...snow
}: GroundMulchSnowProps & {
    blockName: MulchBlockName;
    geometryCache: GroundMulchGeometryCache;
    instanceKey: string;
    variants: GroundMulchVariant<EntityBlockInstance>[];
}) {
    const { nodes } = useGameGLTF(blockName);
    const model = nodes[mulchModelNodes[blockName]].geometry;
    const getGeometry = useCallback(
        (mask: number) => geometryCache.get(blockName, model, mask),
        [blockName, geometryCache, model],
    );
    const first = variants[0];
    if (!first) return null;
    if (variants.length === 1) {
        return (
            <MulchPatchInstancedMesh
                geometry={getGeometry(first.mask)}
                instanceKey={instanceKey}
                instances={first.instances}
                {...snow}
            />
        );
    }

    return (
        <MergedGroundMulchBatch
            variants={variants}
            getGeometry={getGeometry}
            instanceKey={instanceKey}
            {...snow}
        />
    );
}

function MergedGroundMulchBatch({
    getGeometry,
    instanceKey,
    variants,
    renderSnow,
    snowOverlayMinCoverage,
}: GroundMulchSnowProps & {
    getGeometry: (mask: number) => BufferGeometry;
    instanceKey: string;
    variants: GroundMulchVariant<EntityBlockInstance>[];
}) {
    const origin = variants[0]?.instances[0]?.position ?? groundMulchOrigin;
    const geometry = useMemo(
        () =>
            createGroundMulchBatchGeometry(
                variants,
                getGeometry,
                false,
                origin,
            ),
        [variants, getGeometry, origin],
    );
    useEffect(() => () => geometry.dispose(), [geometry]);

    const snowVisible = useSnowOverlayVisible({
        minCoverage: snowOverlayMinCoverage,
    });
    // Local snow cover (the magic snow block) lies on the mulch it reaches
    // whatever the weather.
    const tiles = useMemo(
        () => variants.flatMap((variant) => variant.instances),
        [variants],
    );
    const localSnowCoverReached = useLocalSnowCoverReachesAny(tiles);
    const showSnow = renderSnow && (snowVisible || localSnowCoverReached);
    const snowGeometry = useMemo(
        () =>
            showSnow
                ? createGroundMulchBatchGeometry(
                      variants,
                      getGeometry,
                      true,
                      origin,
                  )
                : null,
        [showSnow, variants, getGeometry, origin],
    );
    useEffect(() => () => snowGeometry?.dispose(), [snowGeometry]);
    const weatherRegistryId = useId();
    useEffect(() => {
        if (!snowGeometry) return;
        return registerWeatherSurfaceRenderEntry(
            `${weatherRegistryId}:${instanceKey}`,
            {
                avoidedOverlaySubmissionCount: 0,
                avoidedOverlayTriangleCount: 0,
                fallbackOverlaySubmissionCount: 1,
                fallbackOverlayTriangleCount:
                    countGeometryTriangles(snowGeometry),
                integratedInstanceCount: 0,
                integratedMaterialCount: 0,
                mode: 'legacy',
                pluginVariantKeys: [],
            },
        );
    }, [instanceKey, snowGeometry, weatherRegistryId]);

    return (
        <group position={origin}>
            <mesh
                name={`MergedBlockChunk:${instanceKey}`}
                geometry={geometry}
                castShadow
                receiveShadow
            >
                <MulchPatchMaterial bakedTileSpace />
            </mesh>
            {snowGeometry && (
                <mesh
                    name={`SnowOverlay:${instanceKey}`}
                    geometry={snowGeometry}
                >
                    <GroundMulchSnowMaterial weatherSnow={snowVisible} />
                </mesh>
            )}
        </group>
    );
}

function GroundMulchSnowMaterial({ weatherSnow }: { weatherSnow: boolean }) {
    const material = useSnowMaterial({
        ...snowPresets.mulch,
        bakedTileSpace: true,
        weatherSnow,
    });
    return <primitive attach="material" object={material} />;
}

const groundMulchOrigin: [number, number, number] = [0, 0, 0];

const GroundMulchChunkView = memo(function GroundMulchChunkView({
    chunk,
    geometryCache,
    ...snow
}: GroundMulchSnowProps & {
    chunk: GroundMulchChunk<EntityBlockInstance>;
    geometryCache: GroundMulchGeometryCache;
}) {
    const batches = useMemo(() => getGroundMulchChunkBatches(chunk), [chunk]);
    const grid = useContext(EntityGridStreamContext);
    return batches.map(({ blockName, key, variants }) => {
        const batch = (
            <GroundMulchBatch
                key={key}
                blockName={blockName}
                geometryCache={geometryCache}
                variants={variants}
                instanceKey={`mulch-patch:${chunk.key}:${key}`}
                {...snow}
            />
        );
        return grid ? (
            <EntityGridBlock key={key} name={blockName} stream={grid}>
                {batch}
            </EntityGridBlock>
        ) : (
            <Suspense key={key} fallback={null}>
                {batch}
            </Suspense>
        );
    });
});

/**
 * Every mulch tile on the ground. `detail` follows the quality tier
 * (`resolveMulchPieceDetail`); a change swaps the patches in place, without
 * remounting a batch, and frees the old ones.
 */
export function MulchPatchInstances({
    detail = 'full',
    stacks,
    ...snow
}: GroundMulchSnowProps & {
    detail?: MulchPieceDetail;
    stacks: Stack[] | undefined;
}) {
    const geometryCache = useMemo(
        () => createGroundMulchGeometryCache(detail),
        [detail],
    );
    useEffect(() => () => geometryCache.dispose(), [geometryCache]);
    const blockInstances = useEntityBlockInstances({
        names: mulchBlockNames,
        stacks,
    });
    const tiles = useMemo(
        () => getGroundMulchTiles(blockInstances ?? []),
        [blockInstances],
    );
    const selectAnimatedIds = useMemo(
        () =>
            createPlacementDropAnimationRenderIdsSelector(
                blockInstances?.map(({ block }) => block.id) ?? [],
            ),
        [blockInstances],
    );
    const animatedIds = useGameState(selectAnimatedIds);
    const previousChunks = useRef<GroundMulchChunk<EntityBlockInstance>[]>([]);
    const { activeGroups, stableChunks } = useMemo(() => {
        // Picked and animated tiles still use the renderer that owns their
        // outlines and drop transforms. They also count for neighbour masks.
        const active = tiles.filter(
            (tile) =>
                tile.pickupOutlineVisible || animatedIds.has(tile.block.id),
        );
        const activeTiles = new Set(active);
        return {
            activeGroups: groupGroundMulchVariants(active),
            stableChunks: chunkGroundMulchTiles(
                tiles.filter((tile) => !activeTiles.has(tile)),
                previousChunks.current,
            ),
        };
    }, [tiles, animatedIds]);
    useLayoutEffect(() => {
        previousChunks.current = stableChunks;
    }, [stableChunks]);

    return (
        <>
            {stableChunks.map((chunk) => (
                <GroundMulchChunkView
                    key={chunk.key}
                    chunk={chunk}
                    geometryCache={geometryCache}
                    {...snow}
                />
            ))}
            {[...activeGroups].flatMap(([blockName, variants]) =>
                [...variants.values()].map((variant) => (
                    <Suspense
                        key={`${blockName}:${variant.mask}`}
                        fallback={null}
                    >
                        <ActiveMulchPatchGroup
                            blockName={blockName}
                            detail={detail}
                            variant={variant}
                            {...snow}
                        />
                    </Suspense>
                )),
            )}
        </>
    );
}
