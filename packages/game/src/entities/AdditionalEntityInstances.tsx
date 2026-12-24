import { useThree } from '@react-three/fiber';
import { type ReactNode, useEffect, useMemo, useRef } from 'react';
import {
    DoubleSide,
    type Material,
    MeshStandardMaterial,
    Vector4,
} from 'three';
import type { BufferGeometry } from 'three/src/Three.Core.js';
import { useHoveredBlockStore } from '../controls/useHoveredBlockStore';
import type { GameAssetName } from '../data/models';
import { useGameSceneDetails } from '../GameSceneDetailContext';
import { useBlockData } from '../hooks/useBlockData';
import { useCurrentGarden } from '../hooks/useCurrentGarden';
import { useOperations } from '../hooks/useOperations';
import { useSnapshotTime } from '../hooks/useSnapshotTime';
import type { GLTFResult } from '../models/GameAssets';
import { GardenInitialAssetBoundary } from '../scene/GardenInitialAssetBoundary';
import type { GameQualityProfileTier } from '../scene/gameQuality';
import { IdleBreathingGroup } from '../scene/IdleBreathingMotion';
import { SceneHtml } from '../scene/SceneHtml';
import { isWebGpuRenderer } from '../scene/sceneRenderer';
import { useActiveFrostSurfaceUniforms } from '../scene/WeatherSurfaceUniformProvider';
import { nativeGarden } from '../scene/webgpu/nativeGarden';
import type { SnowMaterialOptions } from '../snow/SnowOverlay';
import { snowPresets } from '../snow/snowPresets';
import type { Stack } from '../types/Stack';
import { useGameState } from '../useGameState';
import { getRaisedBedFootprintSegments } from '../utils/raisedBedBlocks';
import { useGameGLTF } from '../utils/useGameGLTF';
import { useWaterBlockMaterial } from './BlockWater';
import {
    birdHouseRidgeColor,
    birdHouseRidgeRoughness,
    birdHouseRoofColor,
    birdHouseRoofRoughness,
} from './birdHousePalette';
import { cactusBloomBreathingRole, getCactusVariantConfig } from './Cactus';
import { catPillowFabricMaterial, catPillowSeamMaterial } from './CatPillow';
import type { MeshInstanceChunk } from './chunkedMeshGeometry';
import { dryGroundBaseColor } from './dryGroundPalette';
import { EntityBlockPresenceGate } from './EntityBlockPresenceGate';
import {
    type EntityBlockInstance,
    EntityInstancesBlock,
    type EntityInstancesBlockBaseProps,
    EntityInstancesGeometry,
    useEntityBlockInstances,
} from './EntityInstancesBlock';
import {
    hasIndexedEntityBlocks,
    useEntityBlockInstanceIndex,
} from './entityBlockInstanceIndex';
import { fenceExtensionName, fenceVariantNames } from './Fence';
import type { FenceConnectionShape } from './fenceConnections';
import { useMeshedWaterGeometry } from './GreedyBlockMesh';
import { GardenFlowerModel } from './helpers/GardenFlowerModel';
import { giftBoxPalettes, giftBoxRibbonRoughness } from './helpers/GiftBox';
import {
    gardenBoxLidHingePosition,
    gardenBoxOpenLidRotation,
    gardenBoxRootQuarterTurns,
} from './helpers/gardenBoxLidTransform';
import {
    type GroundPatchSurface,
    groundSurfaceColors,
    useGroundPatchMaterial,
} from './helpers/groundPatchMaterial';
import { HoverOutline } from './helpers/HoverOutline';
import { resolveEntityNeighbors } from './helpers/useEntityNeighbors';
import { resolveFenceConnectionState } from './helpers/useFenceConnectionState';
import { litWaterSurfaceMaterialProps } from './helpers/WaterSurfaceMaterial';
import { bridgeWeatherCreases } from './helpers/weatherCreaseBridges';
import { transformNode } from './instanceNodeTransform';
import {
    polishedStoneFenceExtensionName,
    polishedStoneFenceVariantNames,
} from './PolishedStoneFence';
import { createPlacementDropAnimationRenderIdsSelector } from './placementAnimationChunks';
import {
    potGlazeColors,
    potGlazeRoughness,
    potSoilColor,
    potSoilRoughness,
} from './potPalette';
import { RaisedBedFieldVisualBatches } from './raisedBed/RaisedBedFieldVisualBatches';
import { RaisedBedHarvestBaskets } from './raisedBed/RaisedBedHarvestBasket';
import { RaisedBedInsectProtectionMeshes } from './raisedBed/RaisedBedInsectProtectionMeshes';
import { RaisedBedSegmentNumberPlate } from './raisedBed/RaisedBedNumberPlate';
import { RaisedBedSegmentHighlight } from './raisedBed/RaisedBedSegmentHighlight';
import {
    getRaisedBedSoilWetPatches,
    resolveRaisedBedWateringVisualRewards,
} from './raisedBed/raisedBedSoilWetPatches';
import {
    waterSideInstancesEqual,
    waterSideNeighbors,
    waterTopInstancesEqual,
} from './retainedWaterChunks';
import { stoneFenceExtensionNames, stoneFenceVariantNames } from './StoneFence';
import { useRetainedMeshChunks } from './useRetainedMeshChunks';
import { wateringCanParts, wateringCanScale } from './WateringCan';
import {
    whiteFenceExtensionName,
    whiteFencePoleName,
    whiteFenceVariantNames,
} from './WhiteFence';
import {
    getWaterBlockColumnSurfaceY,
    getWaterBlockDepthSamples,
    type WaterBlockDepthSamples,
} from './waterBlockDepth';
import {
    createWaterNeighborLookup,
    resolveWaterFoamCorners,
    resolveWaterFoamEdges,
    resolveWaterRimExposure,
} from './waterBlockFoam';
import { prepareMergedWaterSideGeometry } from './waterBlockGeometry';
import {
    getWaterBlockCenterY,
    getWaterBlockVisualHeight,
} from './waterBlockHeight';
import {
    getWaterBlockStyle,
    type WaterBlockStyle,
    waterBlockNames,
    waterBlockStyles,
} from './waterBlockNames';
import { isWaterBlockTopSurfaceVisible } from './waterBlockSurface';
import {
    prepareWaterTopChunkGeometry,
    type WaterTopChunkInstance,
    waterLipsShowThrough,
} from './waterChunkGeometry';
import { smoothWaterTopDepthSamples } from './waterDepthSmoothing';
import {
    useWaterfallExtrasMaterial,
    useWaterfallSnowLies,
    WaterfallExtras,
} from './waterfall/WaterfallExtras';
import type { WaterfallFloors } from './waterfall/waterfallFloorProfile';
import {
    resolveWaterfallColumns,
    stillWaterfallFloors,
    type WaterfallColumn,
    waterfallColumnKeyOf,
    waterfallFloors,
} from './waterfall/waterfallPlacements';
import {
    resolveWaterShoreDepthSamples,
    resolveWaterShoreDepths,
} from './waterShoreDepth';
import { defaultGameWoodColor, gameWoodRoughness } from './woodPalette';

type CommonWeatherProps = Pick<
    EntityInstancesBlockBaseProps,
    'renderSnow' | 'snowOverlayMinCoverage' | 'batchStaticMaterial'
>;

type AssetBlockMaterialProps =
    | {
          groundPatch?: GroundPatchSurface;
          material: (gltf: GLTFResult) => Material | Material[];
          materialNode?: never;
      }
    | {
          groundPatch?: never;
          material?: never;
          materialNode: ReactNode;
      };
type AssetBlockProps = Omit<EntityInstancesBlockBaseProps, 'geometry'> &
    AssetBlockMaterialProps & {
        assetName: GameAssetName;
        geometry: (gltf: GLTFResult) => BufferGeometry;
    };

type LoadedAssetBlockMaterialProps = Omit<
    EntityInstancesBlockBaseProps,
    'geometry'
> & {
    geometry: BufferGeometry;
    gltf: GLTFResult;
    groundPatch?: GroundPatchSurface;
    material: (gltf: GLTFResult) => Material | Material[];
};
type WaterBlockInstance = EntityBlockInstance & {
    depth: number;
    depthSamples: WaterBlockDepthSamples;
    /** Where each side's water falls to; the surface where it does not. */
    fallFloors: WaterfallFloors;
    rimCorners: Vector4;
    rimEdges: Vector4;
    shoreDepthSamples?: WaterBlockDepthSamples;
    style: WaterBlockStyle;
    surfaceY: number;
    /** The column's landing foam and run-outs, on its top block only. */
    waterfall?: WaterfallColumn;
    waterHeight: number;
};
type StyledWaterTopChunkInstance = WaterTopChunkInstance & {
    style: WaterBlockStyle;
};

const emptyWaterDepthSamples: WaterBlockDepthSamples = [0, 0, 0, 0];

const terrainVariationAssetParts = [
    {
        assetName: 'BlockStone',
        blockName: 'Block_Stone',
        nodeNames: ['Block_Stone_Large', 'Block_Stone_Mid', 'Block_Stone_Dark'],
        weatherSurface: true,
    },
    {
        assetName: 'BlockStoneAngle',
        blockName: 'Block_Stone_Angle',
        nodeNames: [
            'Block_Stone_Angle_Large',
            'Block_Stone_Angle_Mid',
            'Block_Stone_Angle_Dark',
        ],
        weatherSurface: false,
    },
    {
        assetName: 'BlockGravel',
        blockName: 'Block_Gravel',
        nodeNames: [
            'Block_Gravel_Base',
            'Block_Gravel_Pieces_Light',
            'Block_Gravel_Pieces_Dark',
        ],
        weatherSurface: true,
    },
    {
        assetName: 'BlockGravelAngle',
        blockName: 'Block_Gravel_Angle',
        nodeNames: [
            'Block_Gravel_Angle_Base',
            'Block_Gravel_Angle_Pieces_Light',
            'Block_Gravel_Angle_Pieces_Dark',
        ],
        weatherSurface: false,
    },
    {
        assetName: 'BlockStoneStairs',
        blockName: 'Block_Stone_Stairs',
        nodeNames: [
            'Block_Stone_Stairs_Large',
            'Block_Stone_Stairs_Mid',
            'Block_Stone_Stairs_Dark',
        ],
        weatherSurface: false,
    },
    {
        assetName: 'BlockStoneStairsCorner',
        blockName: 'Block_Stone_Stairs_Corner',
        nodeNames: [
            'Block_Stone_Stairs_Corner_Large',
            'Block_Stone_Stairs_Corner_Mid',
            'Block_Stone_Stairs_Corner_Dark',
        ],
        weatherSurface: false,
    },
    {
        assetName: 'BlockStoneStairsCorner',
        blockName: 'Block_Stone_Stairs_Half',
        nodeNames: [
            'Block_Stone_Stairs_Corner_Large',
            'Block_Stone_Stairs_Corner_Mid',
            'Block_Stone_Stairs_Corner_Dark',
        ],
        weatherSurface: false,
    },
    {
        assetName: 'BlockPolishedStone',
        blockName: 'Block_Polished_Stone',
        nodeNames: ['Block_Polished_Stone'],
        weatherSurface: true,
    },
    {
        assetName: 'BlockPolishedStoneAngle',
        blockName: 'Block_Polished_Stone_Angle',
        nodeNames: ['Block_Polished_Stone_Angle'],
        weatherSurface: false,
    },
    {
        assetName: 'BlockPolishedStoneStairs',
        blockName: 'Block_Polished_Stone_Stairs',
        nodeNames: ['Block_Polished_Stone_Stairs'],
        weatherSurface: false,
    },
    {
        assetName: 'BlockPolishedStoneStairsCorner',
        blockName: 'Block_Polished_Stone_Stairs_Corner',
        nodeNames: ['Block_Polished_Stone_Stairs_Corner'],
        weatherSurface: false,
    },
] as const satisfies readonly {
    assetName: GameAssetName;
    blockName: string;
    nodeNames: readonly (keyof GLTFResult['nodes'])[];
    weatherSurface: boolean;
}[];

const gardenBoxTooltipDurationMs = 3600;
const gardenBoxTooltipYOffset = 1.25;

const potBlockNames = [
    'PotLowBowl',
    'PotRoundedBowl',
    'PotBulbousNeck',
    'PotTallTapered',
    'PotHourglass',
    'PotStraightShortTub',
    'PotNarrowFootBowl',
    'PotSquatRidged',
    'PotTallSlenderCone',
    'PotWideLippedCup',
] as const;

const cactusBlockNames = [
    'CactusBarrel',
    'CactusColumnCluster',
    'CactusPricklyPear',
] as const;

const deadTreeBlockNames = ['DeadTreeTall', 'DeadTreeStump'] as const;
const catPillowBlockNames = ['CatPillow', 'Cat_Pillow'];

// Colours come from helpers/GiftBox.tsx, as in the GiftBox* entities.
const giftBoxBlockNames = Object.keys(giftBoxPalettes);

export const additionalInstancedBlockNames = [
    'Block_Ground',
    'Block_Ground_Angle',
    'Block_Ground_Corner',
    'Block_Ground_Reverse_Corner',
    'Block_Dry_Ground',
    'Block_Dry_Ground_Angle',
    'Block_Dry_Ground_Corner',
    'Block_Dry_Ground_Reverse_Corner',
    'Block_Swamp_Ground',
    'Block_Swamp_Ground_Angle',
    'Block_Stone',
    'Block_Stone_Angle',
    'Block_Gravel',
    'Block_Gravel_Angle',
    'Block_Polished_Stone',
    'Block_Polished_Stone_Angle',
    'Block_Polished_Stone_Stairs',
    'Block_Polished_Stone_Stairs_Corner',
    'Block_Stone_Stairs',
    'Block_Stone_Stairs_Corner',
    'Block_Stone_Stairs_Half',
    ...waterBlockNames,
    'Raised_Bed',
    'Shade',
    'Fence',
    'WhiteFence',
    'StoneFence',
    'PolishedStoneFence',
    'GardenBox',
    'Stool',
    'Bucket',
    'WateringCan',
    'WaterWell',
    'BirdHouse',
    'CatPillow',
    'Cat_Pillow',
    'Composter',
    // Snowman stays out: Snowman.tsx draws its face and buttons and owns its
    // colours, so placed and picked-up snowmen look the same.
    ...potBlockNames,
    ...cactusBlockNames,
    ...deadTreeBlockNames,
    ...giftBoxBlockNames,
];

function LoadedAssetBlock({ assetName, geometry, ...props }: AssetBlockProps) {
    const gltf = useGameGLTF(assetName);
    const resolvedGeometry = geometry(gltf);

    if (props.material) {
        const { groundPatch, material, ...blockProps } = props;

        return (
            <LoadedAssetBlockMaterial
                {...blockProps}
                geometry={resolvedGeometry}
                gltf={gltf}
                groundPatch={groundPatch}
                material={material}
            />
        );
    }

    return (
        <EntityInstancesBlock
            {...props}
            geometry={resolvedGeometry}
            materialNode={props.materialNode}
        />
    );
}

function LoadedAssetBlockMaterial({
    geometry,
    gltf,
    groundPatch,
    material,
    ...props
}: LoadedAssetBlockMaterialProps) {
    const patchedMaterial = useGroundPatchMaterial(material(gltf), groundPatch);

    return (
        <EntityInstancesBlock
            {...props}
            geometry={geometry}
            material={patchedMaterial}
        />
    );
}

function AssetBlock(props: AssetBlockProps) {
    const instanceIndex = useEntityBlockInstanceIndex(props.stacks);
    const hasInstances = hasIndexedEntityBlocks(instanceIndex, props.name);

    if (!hasInstances) {
        return null;
    }

    return (
        <GardenInitialAssetBoundary blockName={props.name}>
            <LoadedAssetBlock {...props} />
        </GardenInitialAssetBoundary>
    );
}

function mapInstanceRotation(
    instance: EntityBlockInstance,
    rotation: number,
): EntityBlockInstance {
    return { ...instance, rotation };
}

const planksMaterialName = 'Material.Planks';
const dirtMaterialName = 'Material.Dirt';
const metalMaterialName = 'Material.Metal';

function InstancedWaterSurfaceMaterial() {
    return <meshStandardMaterial {...litWaterSurfaceMaterialProps} />;
}

function BlockGroundInstances({
    stacks,
    ...commonSnowProps
}: { stacks: Stack[] | undefined } & CommonWeatherProps) {
    const { nodes } = useGameGLTF('BlockGround');
    const groundMaterial11 = useGroundPatchMaterial(
        nodes.Block_Ground_1.material,
        'dirt',
    );
    const groundMaterial21 = useGroundPatchMaterial(
        nodes.Block_Ground_2.material,
        'dirt',
    );
    const groundInstances = useEntityBlockInstances({
        name: 'Block_Ground',
        stacks,
        yOffset: 1,
    });
    const oddVariantInstances = groundInstances?.filter(
        (instance) => (instance.block.variant ?? 1) % 2 !== 0,
    );
    const evenVariantInstances = groundInstances?.filter(
        (instance) => (instance.block.variant ?? 1) % 2 === 0,
    );

    return (
        <>
            <EntityInstancesGeometry
                instanceKey="Block_Ground_1"
                instances={oddVariantInstances}
                staticOpaqueCacheGroup="base-terrain"
                geometry={nodes.Block_Ground_1.geometry}
                material={groundMaterial11}
                renderRainWetOverlay
                weatherSurface="base-ground"
                snow={{
                    maxThickness: 0.22,
                    slopeExponent: 3.2,
                    noiseScale: 1.7,
                }}
                renderStableChunksAsMergedGeometry
                {...commonSnowProps}
            />
            <EntityInstancesGeometry
                instanceKey="Block_Ground_2"
                instances={evenVariantInstances}
                staticOpaqueCacheGroup="base-terrain"
                geometry={nodes.Block_Ground_2.geometry}
                material={groundMaterial21}
                renderRainWetOverlay
                weatherSurface="base-ground"
                snow={{
                    maxThickness: 0.22,
                    slopeExponent: 3.2,
                    noiseScale: 1.7,
                }}
                renderStableChunksAsMergedGeometry
                {...commonSnowProps}
            />
        </>
    );
}

function TerrainVariationInstances({
    stacks,
    ...commonSnowProps
}: { stacks: Stack[] | undefined } & CommonWeatherProps) {
    // Same as BlockDryGround.tsx and BlockSwampGround.tsx; the ground patch
    // presets own these colours and roughness too.
    const dryGroundMaterial = useMemo(
        () =>
            new MeshStandardMaterial({
                color: dryGroundBaseColor,
                metalness: 0,
                roughness: 0.8,
            }),
        [],
    );
    const swampGroundMaterial = useMemo(
        () =>
            new MeshStandardMaterial({
                color: groundSurfaceColors.swampDirt,
                metalness: 0,
                roughness: 0.8,
            }),
        [],
    );

    return (
        <>
            <AssetBlock
                assetName="BlockSand"
                stacks={stacks}
                name="Block_Dry_Ground"
                staticOpaqueCacheGroup="base-terrain"
                groundPatch="dryDirt"
                renderRainWetOverlay
                weatherSurface="base-ground"
                yOffset={0.2}
                geometry={(gltf) => gltf.nodes.Block_Sand_1.geometry}
                material={() => dryGroundMaterial}
                snow={snowPresets.sand}
                snowLift={0.003}
                renderStableChunksAsMergedGeometry
                {...commonSnowProps}
            />
            <AssetBlock
                assetName="BlockSandAngle"
                stacks={stacks}
                name="Block_Dry_Ground_Angle"
                staticOpaqueCacheGroup="base-terrain"
                groundPatch="dryDirt"
                renderRainWetOverlay
                weatherSurface="base-ground"
                yOffset={0.2}
                geometry={(gltf) =>
                    bridgeWeatherCreases(gltf.nodes.Block_Sand_Angle_1.geometry)
                }
                material={() => dryGroundMaterial}
                snow={snowPresets.sand}
                snowLift={0.003}
                renderStableChunksAsMergedGeometry
                {...commonSnowProps}
            />
            <AssetBlock
                assetName="BlockTerrainCorner"
                stacks={stacks}
                name="Block_Dry_Ground_Corner"
                staticOpaqueCacheGroup="base-terrain"
                groundPatch="dryDirt"
                renderRainWetOverlay
                weatherSurface="base-ground"
                yOffset={0.2}
                geometry={(gltf) =>
                    bridgeWeatherCreases(
                        gltf.nodes.Block_Sand_Corner_1.geometry,
                    )
                }
                material={() => dryGroundMaterial}
                snow={snowPresets.sand}
                snowLift={0.003}
                renderStableChunksAsMergedGeometry
                {...commonSnowProps}
            />
            <AssetBlock
                assetName="BlockTerrainReverseCorner"
                stacks={stacks}
                name="Block_Dry_Ground_Reverse_Corner"
                staticOpaqueCacheGroup="base-terrain"
                groundPatch="dryDirt"
                renderRainWetOverlay
                weatherSurface="base-ground"
                yOffset={0.2}
                geometry={(gltf) =>
                    bridgeWeatherCreases(
                        gltf.nodes.Block_Sand_Reverse_Corner_1.geometry,
                    )
                }
                material={() => dryGroundMaterial}
                snow={snowPresets.sand}
                snowLift={0.003}
                renderStableChunksAsMergedGeometry
                {...commonSnowProps}
            />
            <AssetBlock
                assetName="BlockSand"
                stacks={stacks}
                name="Block_Swamp_Ground"
                staticOpaqueCacheGroup="base-terrain"
                groundPatch="swampDirt"
                renderRainWetOverlay
                weatherSurface="base-ground"
                yOffset={0.2}
                geometry={(gltf) => gltf.nodes.Block_Sand_1.geometry}
                material={() => swampGroundMaterial}
                snow={snowPresets.sand}
                snowLift={0.003}
                renderStableChunksAsMergedGeometry
                {...commonSnowProps}
            />
            <AssetBlock
                assetName="BlockSandAngle"
                stacks={stacks}
                name="Block_Swamp_Ground_Angle"
                staticOpaqueCacheGroup="base-terrain"
                groundPatch="swampDirt"
                renderRainWetOverlay
                weatherSurface="base-ground"
                yOffset={0.2}
                geometry={(gltf) =>
                    bridgeWeatherCreases(gltf.nodes.Block_Sand_Angle_1.geometry)
                }
                material={() => swampGroundMaterial}
                snow={snowPresets.sand}
                snowLift={0.003}
                renderStableChunksAsMergedGeometry
                {...commonSnowProps}
            />
            {terrainVariationAssetParts.flatMap((part) =>
                part.nodeNames.map((nodeName) => (
                    <AssetBlock
                        key={`${part.blockName}:${nodeName}`}
                        assetName={part.assetName}
                        stacks={stacks}
                        name={part.blockName}
                        staticOpaqueCacheGroup="base-terrain"
                        renderRainWetOverlay
                        weatherSurface={
                            part.weatherSurface ? 'base-ground' : undefined
                        }
                        geometry={(gltf) => gltf.nodes[nodeName].geometry}
                        material={(gltf) => gltf.nodes[nodeName].material}
                        snow={snowPresets.stone}
                        snowLift={0.002}
                        renderStableChunksAsMergedGeometry
                        {...commonSnowProps}
                    />
                )),
            )}
        </>
    );
}

function WaterBlockInstances({
    renderSnow,
    snowOverlayMinCoverage,
    stacks,
    tier,
}: {
    stacks: Stack[] | undefined;
    tier?: GameQualityProfileTier;
} & Pick<CommonWeatherProps, 'renderSnow' | 'snowOverlayMinCoverage'>) {
    const { data: blockData } = useBlockData();
    const waterfallSnow = useWaterfallSnowLies({
        renderSnow,
        snowOverlayMinCoverage,
    });
    const baseWaterInstances = useEntityBlockInstances({
        names: waterBlockNames,
        stacks,
    });
    const selectLandings = useMemo(
        () =>
            createPlacementDropAnimationRenderIdsSelector(
                baseWaterInstances?.map(({ block }) => block.id) ?? [],
            ),
        [baseWaterInstances],
    );
    const landings = useGameState(selectLandings);
    const markLanded = useGameState(
        (state) => state.markBlockPlacementDropVisualComplete,
    );
    // Water does not bounce, so it has landed at once. A landing left open
    // holds back shadows and keeps High at its interactive frame rate.
    useEffect(() => {
        for (const renderId of landings.values()) markLanded(renderId);
    }, [landings, markLanded]);
    const hasWater = Boolean(baseWaterInstances?.length);
    const neighbors = useMemo(
        () =>
            hasWater && stacks
                ? createWaterNeighborLookup(stacks, blockData)
                : undefined,
        [hasWater, stacks, blockData],
    );
    const waterfallColumns = useMemo(() => {
        const columns = new Map<string, WaterfallColumn>();
        for (const column of resolveWaterfallColumns({
            blockData,
            stacks,
            neighbors,
        })) {
            columns.set(
                waterfallColumnKeyOf(column.x, column.z, column.surfaceY),
                column,
            );
        }
        return columns;
    }, [blockData, stacks, neighbors]);
    const waterInstances = useMemo(
        () =>
            baseWaterInstances?.map((instance): WaterBlockInstance => {
                const waterHeight = getWaterBlockVisualHeight({
                    block: instance.block,
                    blockData,
                    stack: instance.stack,
                });
                const previewYOffset =
                    instance.position[1] - instance.stackHeight;

                const depthSamples = getWaterBlockDepthSamples({
                    block: instance.block,
                    blockData,
                    stack: instance.stack,
                });
                const rim = resolveWaterRimExposure({
                    block: instance.block,
                    blockData,
                    stack: instance.stack,
                    neighbors,
                });
                const surfaceY = getWaterBlockColumnSurfaceY({
                    block: instance.block,
                    blockData,
                    stack: instance.stack,
                });
                // A block being dragged leaves its column; it shows plain
                // water until it lands.
                const dragged =
                    previewYOffset !== 0 ||
                    instance.position[0] !== instance.stack.position.x ||
                    instance.position[2] !== instance.stack.position.z;
                const waterfall = dragged
                    ? undefined
                    : waterfallColumns.get(
                          waterfallColumnKeyOf(
                              instance.stack.position.x,
                              instance.stack.position.z,
                              surfaceY,
                          ),
                      );

                return {
                    ...instance,
                    depth: Math.max(...depthSamples),
                    depthSamples,
                    fallFloors: waterfall
                        ? waterfallFloors(waterfall)
                        : stillWaterfallFloors(surfaceY),
                    rimCorners: rim.corners,
                    rimEdges: rim.edges,
                    style:
                        getWaterBlockStyle(instance.block.name) ?? 'standard',
                    surfaceY,
                    waterfall:
                        waterfall &&
                        isWaterBlockTopSurfaceVisible({
                            block: instance.block,
                            stack: instance.stack,
                        })
                            ? waterfall
                            : undefined,
                    position: [
                        instance.position[0],
                        getWaterBlockCenterY({
                            block: instance.block,
                            blockData,
                            stack: instance.stack,
                        }) + previewYOffset,
                        instance.position[2],
                    ],
                    waterHeight,
                };
            }),
        [baseWaterInstances, blockData, neighbors, waterfallColumns],
    );
    const topSurfaceInstances = useMemo(() => {
        const topInstances =
            waterInstances
                ?.filter(isWaterBlockTopSurfaceVisible)
                .map((instance): StyledWaterTopChunkInstance => {
                    const foamEdges = resolveWaterFoamEdges({
                        block: instance.block,
                        blockData,
                        stack: instance.stack,
                        neighbors,
                    });
                    const foamCorners = resolveWaterFoamCorners({
                        block: instance.block,
                        blockData,
                        stack: instance.stack,
                        neighbors,
                    });

                    return {
                        foamCorners,
                        foamEdges,
                        depthSamples: instance.depthSamples,
                        position: instance.position,
                        rimCorners: instance.rimCorners,
                        rimEdges: instance.rimEdges,
                        rotation: 0,
                        shoreDepth: 0,
                        style: instance.style,
                        surfaceY: instance.surfaceY,
                        waterHeight: instance.waterHeight,
                    };
                }) ?? [];
        const shoreDepths = resolveWaterShoreDepths(topInstances);
        const smoothedTopInstances = smoothWaterTopDepthSamples(
            topInstances.map((instance, index) => ({
                ...instance,
                shoreDepth: shoreDepths[index] ?? 0,
            })),
        );
        const shoreDepthSamples =
            resolveWaterShoreDepthSamples(smoothedTopInstances);

        return smoothedTopInstances.map((instance, index) => ({
            ...instance,
            shoreDepthSamples:
                shoreDepthSamples[index] ?? emptyWaterDepthSamples,
        }));
    }, [blockData, neighbors, waterInstances]);
    const sideSurfaceInstances = useMemo(() => {
        const samplesByColumn = new Map<string, WaterTopChunkInstance>();

        for (const instance of topSurfaceInstances) {
            samplesByColumn.set(waterColumnSampleKey(instance), instance);
        }

        return (
            waterInstances?.map((instance): WaterBlockInstance => {
                const sampledSurface = samplesByColumn.get(
                    waterColumnSampleKey(instance),
                );

                return sampledSurface
                    ? {
                          ...instance,
                          depthSamples: sampledSurface.depthSamples,
                          shoreDepthSamples: sampledSurface.shoreDepthSamples,
                      }
                    : instance;
            }) ?? []
        );
    }, [topSurfaceInstances, waterInstances]);

    if (!waterInstances?.length) {
        return null;
    }

    return (
        <>
            {waterBlockStyles.map((style) => (
                <WaterBlockStyleInstances
                    key={style}
                    allSideInstances={sideSurfaceInstances}
                    sideInstances={sideSurfaceInstances}
                    style={style}
                    topInstances={topSurfaceInstances}
                    waterfallSimple={tier === 'low'}
                    waterfallSnow={waterfallSnow}
                />
            ))}
        </>
    );
}

function WaterBlockStyleInstances({
    allSideInstances,
    sideInstances,
    style,
    topInstances,
    waterfallSimple,
    waterfallSnow,
}: {
    allSideInstances: WaterBlockInstance[];
    sideInstances: WaterBlockInstance[];
    style: WaterBlockStyle;
    topInstances: StyledWaterTopChunkInstance[];
    waterfallSimple: boolean;
    /** Whether snow lies on the grass around the falls. */
    waterfallSnow: boolean;
}) {
    const styledTopInstances = useMemo(
        () => topInstances.filter((instance) => instance.style === style),
        [style, topInstances],
    );
    const styledSideInstances = useMemo(
        () => sideInstances.filter((instance) => instance.style === style),
        [sideInstances, style],
    );

    return (
        <>
            {styledTopInstances.length > 0 ? (
                <WaterBlockTopChunks
                    instances={styledTopInstances}
                    style={style}
                    waterfallSimple={waterfallSimple}
                />
            ) : null}
            {styledSideInstances.length > 0 ? (
                <WaterBlockMergedSides
                    allInstances={allSideInstances}
                    instances={styledSideInstances}
                    style={style}
                    waterfallSimple={waterfallSimple}
                    waterfallSnow={waterfallSnow}
                />
            ) : null}
        </>
    );
}

function waterColumnSampleKey({
    position,
    surfaceY,
}: Pick<WaterTopChunkInstance, 'position' | 'surfaceY'>) {
    return `${position[0]}|${position[2]}|${surfaceY.toFixed(6)}`;
}

const mergedWaterSideFoamEdges = new Vector4(0, 0, 0, 0);
const mergedWaterTopFoamEdges = new Vector4(0, 0, 0, 0);
const mergedWaterTopFoamCorners = new Vector4(0, 0, 0, 0);

function WaterBlockTopChunks({
    instances,
    style,
    waterfallSimple,
}: {
    instances: StyledWaterTopChunkInstance[];
    style: WaterBlockStyle;
    waterfallSimple: boolean;
}) {
    const chunks = useRetainedMeshChunks(instances, waterTopInstancesEqual);
    const lipsShowThrough = useMemo(
        () => chunks.some((chunk) => waterLipsShowThrough(chunk.instances)),
        [chunks],
    );
    const material = useWaterBlockMaterial(
        mergedWaterTopFoamEdges,
        false,
        mergedWaterTopFoamCorners,
        {
            lipsShowThrough,
            style,
            useFoamAttributes: true,
            useWaterDepthAttribute: true,
            useShoreDepthAttribute: true,
            useLocalPositionAttribute: true,
            waterfall: 'lip',
            waterfallSimple,
        },
    );

    return chunks.map((chunk) => (
        <WaterBlockTopChunk
            key={`Block_Water_Top:${style}:${chunk.key}`}
            chunk={chunk}
            material={material}
        />
    ));
}

function WaterBlockTopChunk({
    chunk,
    material,
}: {
    chunk: MeshInstanceChunk<StyledWaterTopChunkInstance>;
    material: ReturnType<typeof useWaterBlockMaterial>;
}) {
    const plan = useMemo(
        () => prepareWaterTopChunkGeometry(chunk.instances),
        [chunk.instances],
    );
    const geometry = useMeshedWaterGeometry(chunk.key, plan);

    if ((geometry.getIndex()?.count ?? 0) === 0) {
        return null;
    }

    return (
        <mesh
            castShadow={false}
            receiveShadow
            geometry={geometry}
            material={material}
            name={`WaterTopChunk:${chunk.key}:count:${chunk.instances.length}`}
            renderOrder={1}
            raycast={() => null}
        />
    );
}

function WaterBlockMergedSides({
    allInstances,
    instances,
    style,
    waterfallSimple,
    waterfallSnow,
}: {
    allInstances: WaterBlockInstance[];
    instances: WaterBlockInstance[];
    style: WaterBlockStyle;
    waterfallSimple: boolean;
    waterfallSnow: boolean;
}) {
    const material = useWaterBlockMaterial(
        mergedWaterSideFoamEdges,
        false,
        undefined,
        {
            style,
            useWaterDepthAttribute: true,
            useShoreDepthAttribute: true,
            waterfall: 'sides',
            waterfallSimple,
        },
    );
    const extrasMaterial = useWaterfallExtrasMaterial(
        style,
        waterfallSimple,
        waterfallSnow,
    );
    const chunks = useRetainedMeshChunks(instances, waterSideInstancesEqual);

    return chunks.map((chunk) => (
        <WaterBlockMergedSideChunk
            key={`Block_Water_Sides:${style}:${chunk.key}`}
            allInstances={allInstances}
            chunk={chunk}
            extrasMaterial={extrasMaterial}
            material={material}
        />
    ));
}

function WaterBlockMergedSideChunk({
    allInstances,
    chunk,
    extrasMaterial,
    material,
}: {
    allInstances: WaterBlockInstance[];
    chunk: MeshInstanceChunk<WaterBlockInstance>;
    extrasMaterial: ReturnType<typeof useWaterBlockMaterial>;
    material: ReturnType<typeof useWaterBlockMaterial>;
}) {
    const waterfallColumns = useMemo(
        () =>
            chunk.instances.flatMap((instance) =>
                instance.waterfall ? [instance.waterfall] : [],
            ),
        [chunk.instances],
    );
    const previousNeighbors = useRef<WaterBlockInstance[]>([]);
    const neighbors = waterSideNeighbors(chunk.instances, allInstances);
    if (
        neighbors.length !== previousNeighbors.current.length ||
        !neighbors.every((neighbor, index) =>
            waterSideInstancesEqual(neighbor, previousNeighbors.current[index]),
        )
    ) {
        previousNeighbors.current = neighbors;
    }
    const retainedNeighbors = previousNeighbors.current;
    const plan = useMemo(
        () =>
            prepareMergedWaterSideGeometry(chunk.instances, retainedNeighbors),
        [chunk.instances, retainedNeighbors],
    );
    const geometry = useMeshedWaterGeometry(chunk.key, plan);
    const hasSideFaces = (geometry.getIndex()?.count ?? 0) > 0;

    if (!hasSideFaces && !waterfallColumns.length) {
        return null;
    }

    return (
        <>
            {hasSideFaces && (
                <mesh
                    castShadow={false}
                    receiveShadow={false}
                    geometry={geometry}
                    material={material}
                    name={`WaterSideChunk:${chunk.key}:count:${chunk.instances.length}`}
                    renderOrder={1}
                    raycast={() => null}
                />
            )}
            {waterfallColumns.length > 0 ? (
                <WaterfallExtras
                    columns={waterfallColumns}
                    material={extrasMaterial}
                    name={`WaterfallChunk:${chunk.key}:count:${waterfallColumns.length}`}
                />
            ) : null}
        </>
    );
}

type RaisedBedShapeKey =
    | 'Raised_Bed_O'
    | 'Raised_Bed_L'
    | 'Raised_Bed_I'
    | 'Raised_Bed_U';

type RaisedBedResolvedInstance = EntityBlockInstance & {
    anchorPosition: EntityBlockInstance['position'];
    blockIndex: number;
    blockOffset: number;
    shape: RaisedBedShapeKey;
};

export function resolveRaisedBedInstances(
    instance: EntityBlockInstance,
): RaisedBedResolvedInstance[] {
    return getRaisedBedFootprintSegments(instance.block.rotation).map(
        (segment) => ({
            ...instance,
            anchorPosition: instance.position,
            blockIndex: segment.blockIndex,
            blockOffset: segment.blockOffset,
            id: `${instance.id}:segment:${segment.blockIndex.toString()}`,
            position: [
                instance.position[0] + segment.offset.x,
                instance.position[1],
                instance.position[2] + segment.offset.z,
            ],
            rotation: segment.shapeRotation,
            shape: 'Raised_Bed_U',
        }),
    );
}

function RaisedBedInstances({
    stacks,
    ...commonSnowProps
}: { stacks: Stack[] | undefined } & CommonWeatherProps) {
    const { nodes, materials } = useGameGLTF('RaisedBed');
    const { renderOnlyBedNumbers } = useGameSceneDetails();
    const { data: currentGarden } = useCurrentGarden();
    const { data: operations } = useOperations();
    const currentTime = useSnapshotTime();
    const raisedBedInstances = useEntityBlockInstances({
        name: 'Raised_Bed',
        stacks,
        yOffset: 1,
    });
    const instances = useMemo(
        () => raisedBedInstances?.flatMap(resolveRaisedBedInstances),
        [raisedBedInstances],
    );
    const raisedBedFieldVisualBlocks = useMemo(
        () =>
            instances?.map((instance) => ({
                blockId: instance.block.id,
                blockIndex: instance.blockIndex,
                chunkPosition: instance.anchorPosition,
                position: instance.position,
            })) ?? [],
        [instances],
    );
    const raisedBedContextByBlockId = useMemo(() => {
        const context = new Map<
            string,
            {
                raisedBed: NonNullable<
                    typeof currentGarden
                >['raisedBeds'][number];
            }
        >();

        if (!currentGarden) {
            return context;
        }

        for (const raisedBed of currentGarden.raisedBeds) {
            if (raisedBed.blockId) {
                context.set(raisedBed.blockId, { raisedBed });
            }
        }

        return context;
    }, [currentGarden]);
    const raisedBedInsectProtectionMeshBlocks = useMemo(
        () =>
            instances?.flatMap((instance) => {
                const context = raisedBedContextByBlockId.get(
                    instance.block.id,
                );
                if (!context) {
                    return [];
                }

                return [
                    {
                        blockIndex: instance.blockIndex,
                        blockOffset: instance.blockOffset,
                        position: instance.position,
                        raisedBedId: context.raisedBed.id,
                    },
                ];
            }) ?? [],
        [instances, raisedBedContextByBlockId],
    );
    const wateringRewardsByRaisedBedId = useMemo(() => {
        const rewards = new Map<
            number,
            ReturnType<typeof resolveRaisedBedWateringVisualRewards>
        >();

        if (!currentGarden) {
            return rewards;
        }

        for (const raisedBed of currentGarden.raisedBeds) {
            rewards.set(
                raisedBed.id,
                resolveRaisedBedWateringVisualRewards({
                    operations,
                    raisedBed,
                }),
            );
        }

        return rewards;
    }, [currentGarden, operations]);
    const soilWetPatches = useMemo(
        () =>
            instances?.flatMap((instance) => {
                const context = raisedBedContextByBlockId.get(
                    instance.block.id,
                );

                if (!context) {
                    return [];
                }

                return getRaisedBedSoilWetPatches({
                    blockIndex: instance.blockIndex,
                    blockOffset: instance.blockOffset,
                    blockPosition: instance.position,
                    currentTime,
                    raisedBed: context.raisedBed,
                    visualRewards:
                        wateringRewardsByRaisedBedId.get(
                            context.raisedBed.id,
                        ) ?? [],
                });
            }) ?? [],
        [
            currentTime,
            instances,
            raisedBedContextByBlockId,
            wateringRewardsByRaisedBedId,
        ],
    );
    const frost = useActiveFrostSurfaceUniforms();
    const webgpu = useThree((state) => isWebGpuRenderer(state.renderer));
    const soilMaterial = useGroundPatchMaterial(
        materials[dirtMaterialName],
        'raisedBedSoil',
        { frost, wetPatches: soilWetPatches },
    );
    const nativeSoil = useMemo(
        () =>
            webgpu
                ? nativeGarden().createNativeGroundPatchMaterial(soilMaterial)
                : undefined,
        [soilMaterial, webgpu],
    );
    useEffect(() => () => nativeSoil?.dispose(), [nativeSoil]);
    const raisedBedSoilMaterial = nativeSoil ?? soilMaterial;

    if (!instances?.length) {
        return null;
    }

    return (
        <>
            {raisedBedShapeKeys.map((shape) => {
                const shapeInstances = instances.filter(
                    (instance) => instance.shape === shape,
                );
                const shape1 = `${shape}_1` as keyof GLTFResult['nodes'];
                const shape2 = `${shape}_2` as keyof GLTFResult['nodes'];
                const shape1Material =
                    shape1 === 'Raised_Bed_O_1'
                        ? materials[planksMaterialName]
                        : raisedBedSoilMaterial;
                const shape2Material =
                    shape2 === 'Raised_Bed_O_2'
                        ? raisedBedSoilMaterial
                        : materials[planksMaterialName];

                return (
                    <GardenInitialAssetBoundary key={shape}>
                        <EntityInstancesGeometry
                            instanceKey={shape1}
                            instances={shapeInstances}
                            geometry={nodes[shape1].geometry}
                            material={shape1Material}
                            staticOpaqueCacheGroup={
                                shape1 === 'Raised_Bed_O_1'
                                    ? 'static-props'
                                    : undefined
                            }
                            renderRainWetOverlay
                            snow={{
                                maxThickness: 0.16,
                                slopeExponent: 2.8,
                                noiseScale: 3,
                                coverageMultiplier: 0.9,
                            }}
                            {...commonSnowProps}
                        />
                        <EntityInstancesGeometry
                            instanceKey={shape2}
                            instances={shapeInstances}
                            geometry={nodes[shape2].geometry}
                            material={shape2Material}
                            staticOpaqueCacheGroup={
                                shape2 === 'Raised_Bed_O_2'
                                    ? undefined
                                    : 'static-props'
                            }
                            renderRainWetOverlay
                            snow={{
                                maxThickness: 0.16,
                                slopeExponent: 2.8,
                                noiseScale: 3,
                                coverageMultiplier: 0.9,
                            }}
                            {...commonSnowProps}
                        />
                    </GardenInitialAssetBoundary>
                );
            })}
            {instances.map((instance) => (
                <group
                    key={`Raised_Bed-fields-${instance.id}`}
                    position={instance.position}
                >
                    <RaisedBedSegmentHighlight
                        raisedBed={
                            raisedBedContextByBlockId.get(instance.block.id)
                                ?.raisedBed
                        }
                        blockIndex={instance.blockIndex}
                        blockOffset={instance.blockOffset}
                    />
                </group>
            ))}
            <RaisedBedFieldVisualBatches
                currentGarden={currentGarden}
                blocks={raisedBedFieldVisualBlocks}
            />
            <RaisedBedInsectProtectionMeshes
                currentGarden={currentGarden}
                blocks={raisedBedInsectProtectionMeshBlocks}
            />
            <RaisedBedHarvestBaskets />
            {instances.map((instance) => (
                <group
                    key={`Raised_Bed-number-plate-${instance.id}`}
                    position={instance.position}
                    rotation={[0, instance.rotation * (Math.PI / 2), 0]}
                >
                    <RaisedBedSegmentNumberPlate
                        physicalId={
                            raisedBedContextByBlockId.get(instance.block.id)
                                ?.raisedBed.physicalId ??
                            renderOnlyBedNumbers?.get(instance.block.id)
                        }
                        placement={
                            renderOnlyBedNumbers ? 'short-end' : 'lower-right'
                        }
                        shapeRotation={instance.rotation}
                    />
                </group>
            ))}
            <RaisedBedHoverOutlines instances={instances} nodes={nodes} />
        </>
    );
}

const raisedBedShapeKeys = [
    'Raised_Bed_O',
    'Raised_Bed_L',
    'Raised_Bed_I',
    'Raised_Bed_U',
] satisfies RaisedBedShapeKey[];

const raisedBedShapeParts = {
    Raised_Bed_O: ['Raised_Bed_O_1', 'Raised_Bed_O_2'],
    Raised_Bed_L: ['Raised_Bed_L_1', 'Raised_Bed_L_2'],
    Raised_Bed_I: ['Raised_Bed_I_1', 'Raised_Bed_I_2'],
    Raised_Bed_U: ['Raised_Bed_U_1', 'Raised_Bed_U_2'],
} satisfies Record<
    RaisedBedShapeKey,
    [keyof GLTFResult['nodes'], keyof GLTFResult['nodes']]
>;

function RaisedBedHoverOutlines({
    instances,
    nodes,
}: {
    instances: RaisedBedResolvedInstance[];
    nodes: GLTFResult['nodes'];
}) {
    const hoveredBlock = useHoveredBlockStore((state) => state.hoveredBlock);
    const hasActiveDragPreview = useGameState((state) =>
        Boolean(state.activeDragPreview),
    );

    if (hasActiveDragPreview || hoveredBlock?.name !== 'Raised_Bed') {
        return null;
    }

    return instances.map((instance) => {
        if (instance.block.id !== hoveredBlock.id) {
            return null;
        }

        const [shape1, shape2] = raisedBedShapeParts[instance.shape];

        return (
            <HoverOutline
                key={`Raised_Bed-hover-${instance.id}`}
                hovered
                instanceId={instance.id}
                maskContentKey={instance.id}
            >
                <group
                    position={instance.position}
                    rotation={[0, instance.rotation * (Math.PI / 2), 0]}
                >
                    <mesh
                        geometry={nodes[shape1].geometry}
                        raycast={() => null}
                    >
                        <meshBasicMaterial visible={false} />
                    </mesh>
                    <mesh
                        geometry={nodes[shape2].geometry}
                        raycast={() => null}
                    >
                        <meshBasicMaterial visible={false} />
                    </mesh>
                </group>
            </HoverOutline>
        );
    });
}

type ShadeKey =
    | 'Shade_Solo'
    | 'Shade_Single_Left'
    | 'Shade_Single_Right'
    | 'Shade_N'
    | 'Shade_E'
    | 'Shade_W'
    | 'Shade_S'
    | 'Shade_Middle';

function resolveShadePieces(
    instance: EntityBlockInstance,
    stacks: Stack[] | undefined,
) {
    const neighbors = resolveEntityNeighbors(
        stacks,
        instance.stack,
        instance.block,
    );
    let realizedRotation = instance.rotation % 2;
    const pieces = new Set<ShadeKey>();

    if (neighbors.total === 1) {
        if (neighbors.n) {
            pieces.add('Shade_Single_Left');
            if (realizedRotation % 2 === 0) {
                pieces.add('Shade_S');
            } else {
                pieces.add('Shade_Single_Right');
                pieces.add('Shade_W');
                pieces.add('Shade_Middle');
            }
        } else if (neighbors.e) {
            pieces.add('Shade_Single_Left');
            if (realizedRotation % 2 === 1) {
                pieces.add('Shade_S');
            } else {
                pieces.add('Shade_Single_Right');
                pieces.add('Shade_E');
                pieces.add('Shade_Middle');
            }
        } else if (neighbors.s) {
            pieces.add('Shade_Single_Right');
            if (realizedRotation % 2 === 0) {
                pieces.add('Shade_N');
            } else {
                pieces.add('Shade_Single_Left');
                pieces.add('Shade_E');
                pieces.add('Shade_Middle');
            }
        } else if (neighbors.w) {
            pieces.add('Shade_Single_Right');
            if (realizedRotation % 2 === 1) {
                pieces.add('Shade_N');
            } else {
                pieces.add('Shade_Single_Left');
                pieces.add('Shade_W');
                pieces.add('Shade_Middle');
            }
        }
    } else if (neighbors.total >= 2) {
        let sides = 0;

        if (neighbors.n) {
            pieces.add('Shade_S');
            sides++;
        }
        if (neighbors.w) {
            pieces.add('Shade_W');
            sides++;
        }
        if (neighbors.e) {
            pieces.add('Shade_E');
            sides++;
        }
        if (neighbors.s) {
            pieces.add('Shade_N');
            sides++;
        }

        if (sides >= 3) {
            pieces.add('Shade_Middle');
        } else if (
            sides === 2 &&
            ((pieces.has('Shade_S') && pieces.has('Shade_E')) ||
                (pieces.has('Shade_N') && pieces.has('Shade_W')) ||
                (pieces.has('Shade_N') && pieces.has('Shade_E')) ||
                (pieces.has('Shade_S') && pieces.has('Shade_W')))
        ) {
            pieces.add('Shade_Middle');
        }

        realizedRotation = 0;
    }

    if (pieces.size === 0) {
        pieces.add('Shade_Solo');
    }

    return { pieces, rotation: realizedRotation };
}

function ShadeInstances({
    stacks,
    ...commonSnowProps
}: { stacks: Stack[] | undefined } & CommonWeatherProps) {
    const { nodes, materials } = useGameGLTF('Shade');
    const instances = useEntityBlockInstances({
        name: 'Shade',
        stacks,
        yOffset: 1,
    });
    const resolved = instances?.map((instance) => ({
        instance,
        shade: resolveShadePieces(instance, stacks),
    }));

    if (!resolved?.length) {
        return null;
    }

    return (
        <>
            {shadeKeys.map((key) => (
                <EntityInstancesGeometry
                    key={key}
                    instanceKey={key}
                    instances={resolved
                        .filter(({ shade }) => shade.pieces.has(key))
                        .map(({ instance, shade }) =>
                            mapInstanceRotation(instance, shade.rotation),
                        )}
                    geometry={nodes[key].geometry}
                    material={materials[planksMaterialName]}
                    snow={{
                        maxThickness: 0.03,
                        slopeExponent: 2.2,
                        noiseScale: 4,
                        coverageMultiplier: 0.35,
                    }}
                    {...commonSnowProps}
                />
            ))}
        </>
    );
}

const shadeKeys = [
    'Shade_Solo',
    'Shade_Single_Left',
    'Shade_Single_Right',
    'Shade_N',
    'Shade_E',
    'Shade_W',
    'Shade_S',
    'Shade_Middle',
] satisfies ShadeKey[];

type FenceKey = (typeof fenceVariantNames)[keyof typeof fenceVariantNames];
type WhiteFenceKey =
    | (typeof whiteFenceVariantNames)[keyof typeof whiteFenceVariantNames]
    | typeof whiteFencePoleName;
type PolishedStoneFenceKey =
    (typeof polishedStoneFenceVariantNames)[keyof typeof polishedStoneFenceVariantNames];

function resolveConnectedFenceInstance(
    instance: EntityBlockInstance,
    stacks: Stack[] | undefined,
) {
    const state = resolveFenceConnectionState(
        stacks,
        instance.stack,
        instance.block,
        instance.rotation,
    );

    return {
        extensionInstances: state.extensionRotations.map(
            (extensionRotation) => ({
                ...mapInstanceRotation(instance, extensionRotation),
                id: `${instance.id}:fence-extension:${extensionRotation}`,
            }),
        ),
        hasAdjacentFence: state.hasAdjacentFence,
        instance: mapInstanceRotation(instance, state.connection.rotation),
        shape: state.connection.shape,
    };
}

function FenceInstances({
    stacks,
    ...commonSnowProps
}: { stacks: Stack[] | undefined } & CommonWeatherProps) {
    const { nodes, materials } = useGameGLTF('Fence');
    const instances = useEntityBlockInstances({
        name: 'Fence',
        stacks,
        yOffset: 1,
    });
    const resolved = instances?.map((instance) =>
        resolveConnectedFenceInstance(instance, stacks),
    );

    if (!resolved?.length) {
        return null;
    }

    return (
        <>
            {fenceKeys.map((key) => (
                <EntityInstancesGeometry
                    key={key}
                    instanceKey={key}
                    instances={resolved
                        .filter(({ shape }) => fenceVariantNames[shape] === key)
                        .map(({ instance }) => instance)}
                    geometry={nodes[key].geometry}
                    material={materials[planksMaterialName]}
                    staticOpaqueCacheGroup="static-props"
                    renderRainWetOverlay
                    snow={{
                        maxThickness: 0.09,
                        slopeExponent: 2.9,
                        noiseScale: 3.3,
                    }}
                    {...commonSnowProps}
                />
            ))}
            <EntityInstancesGeometry
                instanceKey={fenceExtensionName}
                instances={resolved.flatMap(
                    ({ extensionInstances }) => extensionInstances,
                )}
                geometry={nodes[fenceExtensionName].geometry}
                material={materials[planksMaterialName]}
                staticOpaqueCacheGroup="static-props"
                renderRainWetOverlay
                snow={{
                    maxThickness: 0.09,
                    slopeExponent: 2.9,
                    noiseScale: 3.3,
                }}
                {...commonSnowProps}
            />
        </>
    );
}

const fenceKeys = [
    fenceVariantNames.Solo,
    fenceVariantNames.Single,
    fenceVariantNames.Middle,
    fenceVariantNames.Corner,
    fenceVariantNames.T,
    fenceVariantNames.Cross,
] satisfies FenceKey[];

function LoadedWhiteFenceInstances({
    stacks,
    ...commonSnowProps
}: { stacks: Stack[] | undefined } & CommonWeatherProps) {
    const { nodes, materials } = useGameGLTF('WhiteFence');
    const instances = useEntityBlockInstances({
        name: 'WhiteFence',
        stacks,
        yOffset: 1,
    });
    const resolved = instances?.map((instance) =>
        resolveConnectedFenceInstance(instance, stacks),
    );

    if (!resolved?.length) {
        return null;
    }

    return (
        <>
            {whiteFenceKeys.map((key) => (
                <EntityInstancesGeometry
                    key={key}
                    instanceKey={key}
                    instances={resolved
                        .filter(({ hasAdjacentFence, shape }) => {
                            const variant =
                                shape === 'Solo' && hasAdjacentFence
                                    ? whiteFencePoleName
                                    : whiteFenceVariantNames[shape];
                            return variant === key;
                        })
                        .map(({ instance }) => instance)}
                    geometry={nodes[key].geometry}
                    material={materials['Material.WhitePaint']}
                    staticOpaqueCacheGroup="static-props"
                    renderRainWetOverlay
                    snow={{
                        maxThickness: 0.035,
                        slopeExponent: 2.9,
                        noiseScale: 3.3,
                    }}
                    {...commonSnowProps}
                />
            ))}
            <EntityInstancesGeometry
                instanceKey={whiteFenceExtensionName}
                instances={resolved.flatMap(
                    ({ extensionInstances }) => extensionInstances,
                )}
                geometry={nodes[whiteFenceExtensionName].geometry}
                material={materials['Material.WhitePaint']}
                staticOpaqueCacheGroup="static-props"
                renderRainWetOverlay
                snow={{
                    maxThickness: 0.035,
                    slopeExponent: 2.9,
                    noiseScale: 3.3,
                }}
                {...commonSnowProps}
            />
        </>
    );
}

function WhiteFenceInstances({
    stacks,
    ...commonSnowProps
}: { stacks: Stack[] | undefined } & CommonWeatherProps) {
    const instanceIndex = useEntityBlockInstanceIndex(stacks);
    const hasInstances = hasIndexedEntityBlocks(instanceIndex, 'WhiteFence');

    if (!hasInstances) {
        return null;
    }

    return (
        <GardenInitialAssetBoundary blockName="WhiteFence">
            <LoadedWhiteFenceInstances stacks={stacks} {...commonSnowProps} />
        </GardenInitialAssetBoundary>
    );
}

const whiteFenceKeys = [
    whiteFenceVariantNames.Solo,
    whiteFenceVariantNames.Single,
    whiteFenceVariantNames.Middle,
    whiteFenceVariantNames.Corner,
    whiteFenceVariantNames.T,
    whiteFenceVariantNames.Cross,
    whiteFencePoleName,
] satisfies WhiteFenceKey[];

function LoadedStoneFenceInstances({
    stacks,
    ...commonSnowProps
}: { stacks: Stack[] | undefined } & CommonWeatherProps) {
    const { nodes } = useGameGLTF('StoneFence');
    const instances = useEntityBlockInstances({
        name: 'StoneFence',
        stacks,
        yOffset: 1,
    });
    const resolved = instances?.map((instance) =>
        resolveConnectedFenceInstance(instance, stacks),
    );

    if (!resolved?.length) {
        return null;
    }

    return (
        <>
            {stoneFenceShapes.flatMap((shape) =>
                stoneFenceVariantNames[shape].map((key) => (
                    <EntityInstancesGeometry
                        key={key}
                        instanceKey={key}
                        instances={resolved
                            .filter((item) => item.shape === shape)
                            .map(({ instance }) => instance)}
                        geometry={nodes[key].geometry}
                        material={nodes[key].material}
                        staticOpaqueCacheGroup="static-props"
                        renderRainWetOverlay
                        snow={{
                            maxThickness: 0.05,
                            slopeExponent: 2.9,
                            noiseScale: 3.3,
                        }}
                        {...commonSnowProps}
                    />
                )),
            )}
            {stoneFenceExtensionNames.map((key) => (
                <EntityInstancesGeometry
                    key={key}
                    instanceKey={key}
                    instances={resolved.flatMap(
                        ({ extensionInstances }) => extensionInstances,
                    )}
                    geometry={nodes[key].geometry}
                    material={nodes[key].material}
                    staticOpaqueCacheGroup="static-props"
                    renderRainWetOverlay
                    snow={{
                        maxThickness: 0.05,
                        slopeExponent: 2.9,
                        noiseScale: 3.3,
                    }}
                    {...commonSnowProps}
                />
            ))}
        </>
    );
}

function StoneFenceInstances({
    stacks,
    ...commonSnowProps
}: { stacks: Stack[] | undefined } & CommonWeatherProps) {
    const instanceIndex = useEntityBlockInstanceIndex(stacks);
    const hasInstances = hasIndexedEntityBlocks(instanceIndex, 'StoneFence');

    if (!hasInstances) {
        return null;
    }

    return (
        <GardenInitialAssetBoundary blockName="StoneFence">
            <LoadedStoneFenceInstances stacks={stacks} {...commonSnowProps} />
        </GardenInitialAssetBoundary>
    );
}

const stoneFenceShapes = [
    'Solo',
    'Single',
    'Middle',
    'Corner',
    'T',
    'Cross',
] satisfies FenceConnectionShape[];

function LoadedPolishedStoneFenceInstances({
    stacks,
    ...commonSnowProps
}: { stacks: Stack[] | undefined } & CommonWeatherProps) {
    const { nodes, materials } = useGameGLTF('PolishedStoneFence');
    const instances = useEntityBlockInstances({
        name: 'PolishedStoneFence',
        stacks,
        yOffset: 1,
    });
    const resolved = instances?.map((instance) =>
        resolveConnectedFenceInstance(instance, stacks),
    );

    if (!resolved?.length) {
        return null;
    }

    return (
        <>
            {polishedStoneFenceKeys.map((key) => (
                <EntityInstancesGeometry
                    key={key}
                    instanceKey={key}
                    instances={resolved
                        .filter(
                            ({ shape }) =>
                                polishedStoneFenceVariantNames[shape] === key,
                        )
                        .map(({ instance }) => instance)}
                    geometry={nodes[key].geometry}
                    material={materials['Material.PolishedStoneFence.Surface']}
                    staticOpaqueCacheGroup="static-props"
                    renderRainWetOverlay
                    snow={{
                        maxThickness: 0.035,
                        slopeExponent: 2.9,
                        noiseScale: 3.3,
                    }}
                    {...commonSnowProps}
                />
            ))}
            <EntityInstancesGeometry
                instanceKey={polishedStoneFenceExtensionName}
                instances={resolved.flatMap(
                    ({ extensionInstances }) => extensionInstances,
                )}
                geometry={nodes[polishedStoneFenceExtensionName].geometry}
                material={materials['Material.PolishedStoneFence.Surface']}
                staticOpaqueCacheGroup="static-props"
                renderRainWetOverlay
                snow={{
                    maxThickness: 0.035,
                    slopeExponent: 2.9,
                    noiseScale: 3.3,
                }}
                {...commonSnowProps}
            />
        </>
    );
}

function PolishedStoneFenceInstances({
    stacks,
    ...commonSnowProps
}: { stacks: Stack[] | undefined } & CommonWeatherProps) {
    const instanceIndex = useEntityBlockInstanceIndex(stacks);
    const hasInstances = hasIndexedEntityBlocks(
        instanceIndex,
        'PolishedStoneFence',
    );

    if (!hasInstances) {
        return null;
    }

    return (
        <GardenInitialAssetBoundary blockName="PolishedStoneFence">
            <LoadedPolishedStoneFenceInstances
                stacks={stacks}
                {...commonSnowProps}
            />
        </GardenInitialAssetBoundary>
    );
}

const polishedStoneFenceKeys = [
    polishedStoneFenceVariantNames.Solo,
    polishedStoneFenceVariantNames.Single,
    polishedStoneFenceVariantNames.Middle,
    polishedStoneFenceVariantNames.Corner,
    polishedStoneFenceVariantNames.T,
    polishedStoneFenceVariantNames.Cross,
] satisfies PolishedStoneFenceKey[];

function GardenBoxInstances({
    stacks,
    ...commonSnowProps
}: { stacks: Stack[] | undefined } & CommonWeatherProps) {
    const { nodes, materials } = useGameGLTF('GardenBox');
    const instances = useEntityBlockInstances({
        name: 'GardenBox',
        stacks,
    })?.map((instance) =>
        mapInstanceRotation(
            instance,
            instance.rotation + gardenBoxRootQuarterTurns,
        ),
    );
    const hoveredGardenBoxBlockId = useGameState(
        (state) => state.activeDragPreview?.hoveredGardenBoxBlockId ?? null,
    );
    const openGardenBoxBlockId = useGameState(
        (state) => state.openGardenBoxBlockId,
    );
    const bodyInstances = instances ?? [];
    const openLidInstances = bodyInstances.filter(
        (instance) =>
            hoveredGardenBoxBlockId === instance.block.id ||
            openGardenBoxBlockId === instance.block.id,
    );
    const closedLidInstances = bodyInstances.filter(
        (instance) =>
            hoveredGardenBoxBlockId !== instance.block.id &&
            openGardenBoxBlockId !== instance.block.id,
    );

    if (bodyInstances.length === 0) {
        return null;
    }

    return (
        <>
            <EntityInstancesGeometry
                instanceKey="GardenBox_Body_Planks"
                instances={bodyInstances}
                geometry={nodes.GardenBox_Body_Planks.geometry}
                material={materials[planksMaterialName]}
                staticOpaqueCacheGroup="static-props"
                renderRainWetOverlay
                snow={snowPresets.giftBox}
                {...commonSnowProps}
            />
            <EntityInstancesGeometry
                instanceKey="GardenBox_Lid_HingeOrigin-closed"
                instances={closedLidInstances}
                geometry={nodes.GardenBox_Lid_HingeOrigin.geometry}
                material={materials[planksMaterialName]}
                localPosition={gardenBoxLidHingePosition}
                castShadow={false}
                renderRainWetOverlay
                snow={snowPresets.giftBox}
                {...commonSnowProps}
            />
            <EntityInstancesGeometry
                instanceKey="GardenBox_Lid_HingeOrigin-open"
                instances={openLidInstances}
                geometry={nodes.GardenBox_Lid_HingeOrigin.geometry}
                material={materials[planksMaterialName]}
                localPosition={gardenBoxLidHingePosition}
                localRotation={gardenBoxOpenLidRotation}
                castShadow={false}
                renderRainWetOverlay
                snow={snowPresets.giftBox}
                {...commonSnowProps}
            />
            <GardenBoxHoverOutlines
                instances={bodyInstances}
                nodes={nodes}
                openGardenBoxBlockId={openGardenBoxBlockId}
                hoveredGardenBoxBlockId={hoveredGardenBoxBlockId}
            />
            <GardenBoxTooltip instances={bodyInstances} />
        </>
    );
}

function GardenBoxTooltip({ instances }: { instances: EntityBlockInstance[] }) {
    const tooltip = useGameState((state) => state.gardenBoxTooltip);
    const clearGardenBoxTooltip = useGameState(
        (state) => state.clearGardenBoxTooltip,
    );
    const tooltipSequence = tooltip?.sequence;

    useEffect(() => {
        if (tooltipSequence === undefined) {
            return;
        }

        const timeout = window.setTimeout(
            clearGardenBoxTooltip,
            gardenBoxTooltipDurationMs,
        );

        return () => window.clearTimeout(timeout);
    }, [clearGardenBoxTooltip, tooltipSequence]);

    if (!tooltip) {
        return null;
    }

    const tooltipInstance = instances.find(
        (instance) => instance.block.id === tooltip.blockId,
    );

    if (!tooltipInstance) {
        return null;
    }

    const position: [number, number, number] = [
        tooltipInstance.position[0],
        tooltipInstance.position[1] + gardenBoxTooltipYOffset,
        tooltipInstance.position[2],
    ];

    return (
        <SceneHtml
            center
            position={position}
            style={{ pointerEvents: 'none' }}
            zIndexRange={[60, 0]}
        >
            <div
                aria-live="polite"
                className="relative max-w-[min(14rem,70vw)] rounded-md border border-red-200 bg-white/95 px-2.5 py-1.5 text-center text-[11px] font-semibold leading-snug text-red-800 shadow-md backdrop-blur-sm dark:border-red-800/80 dark:bg-neutral-950/95 dark:text-red-100"
                role="status"
            >
                {tooltip.message}
                <span className="absolute top-full left-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rotate-45 border-r border-b border-red-200 bg-white/95 dark:border-red-800/80 dark:bg-neutral-950/95" />
            </div>
        </SceneHtml>
    );
}

function GardenBoxHoverOutlines({
    hoveredGardenBoxBlockId,
    instances,
    nodes,
    openGardenBoxBlockId,
}: {
    hoveredGardenBoxBlockId: string | null;
    instances: EntityBlockInstance[];
    nodes: GLTFResult['nodes'];
    openGardenBoxBlockId: string | null;
}) {
    const hoveredBlock = useHoveredBlockStore((state) => state.hoveredBlock);
    const hasActiveDragPreview = useGameState((state) =>
        Boolean(state.activeDragPreview),
    );
    const isLocalSandbox = useGameState(
        (state) => state.localSandboxStorageKey !== null,
    );
    const { data: garden } = useCurrentGarden();

    if (isLocalSandbox || garden?.isSandbox) {
        return null;
    }

    return instances.map((instance) => {
        const lidOpen =
            hoveredGardenBoxBlockId === instance.block.id ||
            openGardenBoxBlockId === instance.block.id;
        const hovered =
            (!hasActiveDragPreview && hoveredBlock === instance.block) ||
            lidOpen;

        if (!hovered) {
            return null;
        }

        return (
            <HoverOutline
                key={`GardenBox-hover-${instance.id}`}
                hovered
                instanceId={instance.id}
                maskContentKey={instance.id}
                thickness={7}
                color="#f8fafc"
            >
                <group
                    position={instance.position}
                    rotation={[0, instance.rotation * (Math.PI / 2), 0]}
                >
                    <mesh
                        geometry={nodes.GardenBox_Body_Planks.geometry}
                        raycast={() => null}
                    >
                        <meshBasicMaterial visible={false} />
                    </mesh>
                    <mesh
                        geometry={nodes.GardenBox_Lid_HingeOrigin.geometry}
                        position={gardenBoxLidHingePosition}
                        rotation={
                            lidOpen ? gardenBoxOpenLidRotation : undefined
                        }
                        raycast={() => null}
                    >
                        <meshBasicMaterial visible={false} />
                    </mesh>
                </group>
            </HoverOutline>
        );
    });
}

function PotInstances({
    stacks,
    ...commonSnowProps
}: { stacks: Stack[] | undefined } & CommonWeatherProps) {
    const instanceIndex = useEntityBlockInstanceIndex(stacks);

    return (
        <>
            {potConfigs
                .filter((config) =>
                    hasIndexedEntityBlocks(instanceIndex, config.name),
                )
                .map((config) => (
                    <GardenInitialAssetBoundary
                        key={config.name}
                        blockName={config.name}
                    >
                        <LoadedPotVariant
                            config={config}
                            stacks={stacks}
                            {...commonSnowProps}
                        />
                    </GardenInitialAssetBoundary>
                ))}
        </>
    );
}

const potConfigs = [
    {
        name: 'PotLowBowl',
        assetName: 'PotLowBowl',
        potNode: 'PotVariant_01_Low_Bowl',
        soilNode: 'PotVariant_Soil_01',
    },
    {
        name: 'PotRoundedBowl',
        assetName: 'PotRoundedBowl',
        potNode: 'PotVariant_02_Rounded_Bowl',
        soilNode: 'PotVariant_Soil_02',
    },
    {
        name: 'PotBulbousNeck',
        assetName: 'PotBulbousNeck',
        potNode: 'PotVariant_03_Bulbous_Neck',
        soilNode: 'PotVariant_Soil_03',
    },
    {
        name: 'PotTallTapered',
        assetName: 'PotTallTapered',
        potNode: 'PotVariant_04_Tall_Tapered',
        soilNode: 'PotVariant_Soil_04',
    },
    {
        name: 'PotHourglass',
        assetName: 'PotHourglass',
        potNode: 'PotVariant_05_Hourglass',
        soilNode: 'PotVariant_Soil_05',
    },
    {
        name: 'PotStraightShortTub',
        assetName: 'PotStraightShortTub',
        potNode: 'PotVariant_06_Straight_Short_Tub',
        soilNode: 'PotVariant_Soil_06',
    },
    {
        name: 'PotNarrowFootBowl',
        assetName: 'PotNarrowFootBowl',
        potNode: 'PotVariant_07_Narrow_Foot_Bowl',
        soilNode: 'PotVariant_Soil_07',
    },
    {
        name: 'PotSquatRidged',
        assetName: 'PotSquatRidged',
        potNode: 'PotVariant_08_Squat_Ridged_Pot',
        soilNode: 'PotVariant_Soil_08',
    },
    {
        name: 'PotTallSlenderCone',
        assetName: 'PotTallSlenderCone',
        potNode: 'PotVariant_09_Tall_Slender_Cone',
        soilNode: 'PotVariant_Soil_09',
    },
    {
        name: 'PotWideLippedCup',
        assetName: 'PotWideLippedCup',
        potNode: 'PotVariant_10_Wide_Lipped_Cup',
        soilNode: 'PotVariant_Soil_10',
    },
] satisfies {
    name: (typeof potBlockNames)[number];
    assetName: GameAssetName;
    potNode: keyof GLTFResult['nodes'];
    soilNode: keyof GLTFResult['nodes'];
}[];

function LoadedPotVariant({
    config,
    stacks,
    ...commonSnowProps
}: {
    config: (typeof potConfigs)[number];
    stacks: Stack[] | undefined;
} & CommonWeatherProps) {
    const { nodes } = useGameGLTF(config.assetName);

    return (
        <>
            <EntityInstancesBlock
                stacks={stacks}
                name={config.name}
                geometry={nodes[config.potNode].geometry}
                materialNode={
                    <meshStandardMaterial
                        color={potGlazeColors[config.name]}
                        roughness={potGlazeRoughness}
                        metalness={0}
                    />
                }
                renderRainWetOverlay
                snow={{
                    maxThickness: 0.035,
                    slopeExponent: 3.1,
                    noiseScale: 4,
                    coverageMultiplier: 0.45,
                }}
                {...commonSnowProps}
            />
            <EntityInstancesBlock
                stacks={stacks}
                name={config.name}
                geometry={nodes[config.soilNode].geometry}
                materialNode={
                    <meshStandardMaterial
                        color={potSoilColor}
                        roughness={potSoilRoughness}
                        metalness={0}
                    />
                }
                renderRainWetOverlay
                snow={{
                    maxThickness: 0.025,
                    slopeExponent: 2.2,
                    noiseScale: 3,
                    coverageMultiplier: 0.3,
                }}
                {...commonSnowProps}
            />
        </>
    );
}

function CactusInstances({
    stacks,
    ...commonSnowProps
}: { stacks: Stack[] | undefined } & CommonWeatherProps) {
    return (
        <>
            {cactusBlockNames.map((name) => (
                <CactusVariantInstances
                    key={name}
                    name={name}
                    stacks={stacks}
                    {...commonSnowProps}
                />
            ))}
        </>
    );
}

function CactusVariantInstances({
    name,
    stacks,
    ...commonSnowProps
}: {
    name: (typeof cactusBlockNames)[number];
    stacks: Stack[] | undefined;
} & CommonWeatherProps) {
    const config = getCactusVariantConfig(name);
    const instances = useEntityBlockInstances({
        name,
        stacks,
        yOffset: -(config?.groundSink ?? 0),
    });

    if (!config || !instances?.length) {
        return null;
    }

    return (
        <GardenInitialAssetBoundary blockName={name}>
            <LoadedCactusVariant
                config={config}
                instances={instances}
                name={name}
                {...commonSnowProps}
            />
        </GardenInitialAssetBoundary>
    );
}

function LoadedCactusVariant({
    config,
    instances,
    name,
    ...commonSnowProps
}: {
    config: NonNullable<ReturnType<typeof getCactusVariantConfig>>;
    instances: EntityBlockInstance[];
    name: string;
} & CommonWeatherProps) {
    const { nodes } = useGameGLTF(config.assetName);
    const scaledInstances = instances.map((instance) => ({
        ...instance,
        position: instance.position,
    }));

    return (
        <>
            <EntityInstancesGeometry
                instanceKey={`${name}-body`}
                instances={scaledInstances}
                geometry={nodes[config.bodyNode].geometry}
                scale={config.scale}
                // Model materials, as Cactus.tsx uses them.
                material={nodes[config.bodyNode].material}
                renderRainWetOverlay
                snow={{
                    maxThickness: 0.04,
                    slopeExponent: 1.9,
                    noiseScale: 4.5,
                    coverageMultiplier: 0.55,
                }}
                {...commonSnowProps}
            />
            <EntityInstancesGeometry
                instanceKey={`${name}-spines`}
                instances={scaledInstances}
                geometry={nodes[config.spineNode].geometry}
                scale={config.scale}
                material={nodes[config.spineNode].material}
                {...commonSnowProps}
            />
            {instances.map((instance) => (
                <group
                    key={`${name}-flowers-${instance.id}`}
                    position={instance.position}
                    rotation={[0, instance.rotation * (Math.PI / 2), 0]}
                    scale={config.scale}
                >
                    {config.flowers.map((flower) => (
                        // Blooms are living parts: each breathes from its own
                        // base while the cactus body holds still.
                        <IdleBreathingGroup
                            key={`${config.assetName}-flower-${flower.id}`}
                            pivot={flower.position}
                            role={cactusBloomBreathingRole}
                        >
                            <GardenFlowerModel
                                bloomOnly
                                petalColor={flower.color}
                                position={flower.position}
                                rotation={flower.rotation}
                                scale={flower.scale}
                            />
                        </IdleBreathingGroup>
                    ))}
                </group>
            ))}
        </>
    );
}

const deadTreeConfigs = {
    DeadTreeTall: {
        assetName: 'DeadTreeTall',
        nodes: [
            'DeadTreeTall_Trunk',
            'DeadTreeTall_LeftBranch',
            'DeadTreeTall_LeftSubBranch',
            'DeadTreeTall_LeftTip',
            'DeadTreeTall_RightBranch',
            'DeadTreeTall_RightSubBranch',
            'DeadTreeTall_RightTip',
        ],
        scale: 0.92,
        groundSink: 0,
    },
    DeadTreeStump: {
        assetName: 'DeadTreeStump',
        nodes: [
            'DeadTreeStump_Trunk',
            'DeadTreeStump_BrokenTop',
            'DeadTreeStump_BrokenTop001',
            'DeadTreeStump_SideStub',
        ],
        scale: 0.95,
        groundSink: 0,
    },
} satisfies Record<
    (typeof deadTreeBlockNames)[number],
    {
        assetName: GameAssetName;
        nodes: (keyof GLTFResult['nodes'])[];
        scale: number;
        groundSink: number;
    }
>;

function DeadTreeInstances({
    stacks,
    ...commonSnowProps
}: { stacks: Stack[] | undefined } & CommonWeatherProps) {
    return (
        <>
            {deadTreeBlockNames.map((name) => (
                <EntityBlockPresenceGate
                    key={name}
                    names={[name]}
                    stacks={stacks}
                >
                    <LoadedDeadTreeVariant
                        name={name}
                        stacks={stacks}
                        {...commonSnowProps}
                    />
                </EntityBlockPresenceGate>
            ))}
        </>
    );
}

function LoadedDeadTreeVariant({
    name,
    stacks,
    ...commonSnowProps
}: {
    name: (typeof deadTreeBlockNames)[number];
    stacks: Stack[] | undefined;
} & CommonWeatherProps) {
    const config = deadTreeConfigs[name];
    const { nodes } = useGameGLTF(config.assetName);

    return (
        <>
            {config.nodes.map((nodeName) => {
                const node = nodes[nodeName];

                return (
                    <EntityInstancesBlock
                        key={`${name}-${nodeName}`}
                        stacks={stacks}
                        name={name}
                        geometry={node.geometry}
                        // The model material with its vertex colours, as DeadTree.tsx.
                        material={node.material}
                        yOffset={-config.groundSink}
                        renderRainWetOverlay
                        snow={{
                            maxThickness: 0.035,
                            slopeExponent: 1.8,
                            noiseScale: 4.2,
                            coverageMultiplier: 0.45,
                        }}
                        {...transformNode(node, config.scale)}
                        {...commonSnowProps}
                    />
                );
            })}
        </>
    );
}

function GiftBoxInstances({
    stacks,
    ...commonSnowProps
}: { stacks: Stack[] | undefined } & CommonWeatherProps) {
    const { nodes } = useGameGLTF('GiftBox');

    return (
        <>
            {Object.entries(giftBoxPalettes).map(([name, palette]) => (
                <GardenInitialAssetBoundary key={name}>
                    <EntityInstancesBlock
                        stacks={stacks}
                        name={name}
                        geometry={nodes.GiftBox_Box.geometry}
                        yOffset={0.25}
                        materialNode={
                            <meshStandardMaterial
                                color={palette.boxColor}
                                metalness={0}
                                roughness={palette.boxRoughness}
                            />
                        }
                        snow={snowPresets.giftBox}
                        {...commonSnowProps}
                    />
                    <EntityInstancesBlock
                        stacks={stacks}
                        name={name}
                        geometry={nodes.GiftBox_Strip.geometry}
                        yOffset={0.25}
                        materialNode={
                            <meshStandardMaterial
                                color={palette.ribbonColor}
                                metalness={0}
                                roughness={giftBoxRibbonRoughness}
                            />
                        }
                        snow={snowPresets.giftBox}
                        {...commonSnowProps}
                    />
                    <EntityInstancesBlock
                        stacks={stacks}
                        name={name}
                        geometry={nodes.GiftBox_Bow.geometry}
                        yOffset={0.25}
                        localPosition={[0, 0.25, 0]}
                        localRotation={[0, -Math.PI / 4, 0]}
                        materialNode={
                            <meshStandardMaterial
                                color={palette.ribbonColor}
                                metalness={0}
                                roughness={giftBoxRibbonRoughness}
                            />
                        }
                        snow={snowPresets.giftBox}
                        {...commonSnowProps}
                    />
                    <GiftBoxHoverOutlines
                        name={name}
                        nodes={nodes}
                        stacks={stacks}
                    />
                </GardenInitialAssetBoundary>
            ))}
        </>
    );
}

function GiftBoxHoverOutlines({
    name,
    nodes,
    stacks,
}: {
    name: string;
    nodes: GLTFResult['nodes'];
    stacks: Stack[] | undefined;
}) {
    const hoveredBlock = useHoveredBlockStore((state) => state.hoveredBlock);
    const hasActiveDragPreview = useGameState((state) =>
        Boolean(state.activeDragPreview),
    );
    const instances = useEntityBlockInstances({
        name,
        stacks,
        yOffset: 0.25,
    });

    return instances?.map((instance) => {
        if (hasActiveDragPreview || hoveredBlock !== instance.block) {
            return null;
        }

        return (
            <HoverOutline
                key={`GiftBox-hover-${instance.id}`}
                hovered
                instanceId={instance.id}
                maskContentKey={instance.id}
            >
                <group
                    position={instance.position}
                    rotation={[0, instance.rotation * (Math.PI / 2), 0]}
                >
                    <mesh
                        geometry={nodes.GiftBox_Box.geometry}
                        raycast={() => null}
                    >
                        <meshBasicMaterial visible={false} />
                    </mesh>
                    <mesh
                        geometry={nodes.GiftBox_Strip.geometry}
                        raycast={() => null}
                    >
                        <meshBasicMaterial visible={false} />
                    </mesh>
                    <mesh
                        geometry={nodes.GiftBox_Bow.geometry}
                        position={[0, 0.25, 0]}
                        rotation={[0, -Math.PI / 4, 0]}
                        raycast={() => null}
                    >
                        <meshBasicMaterial visible={false} />
                    </mesh>
                </group>
            </HoverOutline>
        );
    });
}

function CatPillowInstances({
    stacks,
    ...commonSnowProps
}: { stacks: Stack[] | undefined } & CommonWeatherProps) {
    const { nodes } = useGameGLTF('CatPillow');
    const cushion = transformNode(nodes.CatPillow_Cushion, 0.62);
    const seam = transformNode(nodes.CatPillow_Seam, 0.62);
    const instances = useEntityBlockInstances({
        names: catPillowBlockNames,
        stacks,
    });
    // The fabric and piping of CatPillow.tsx.
    const cushionMaterial = useMemo(
        () => <meshStandardMaterial {...catPillowFabricMaterial} />,
        [],
    );
    const seamMaterial = useMemo(
        () => <meshStandardMaterial {...catPillowSeamMaterial} />,
        [],
    );

    return (
        <>
            <EntityInstancesGeometry
                instanceKey="CatPillow_Cushion"
                instances={instances}
                geometry={nodes.CatPillow_Cushion.geometry}
                materialNode={cushionMaterial}
                staticOpaqueCacheGroup="static-props"
                renderRainWetOverlay
                snow={{
                    maxThickness: 0.045,
                    slopeExponent: 2.4,
                    noiseScale: 3.2,
                    coverageMultiplier: 0.5,
                }}
                {...cushion}
                {...commonSnowProps}
            />
            <EntityInstancesGeometry
                instanceKey="CatPillow_Seam"
                instances={instances}
                geometry={nodes.CatPillow_Seam.geometry}
                materialNode={seamMaterial}
                staticOpaqueCacheGroup="static-props"
                renderRainWetOverlay
                snow={{
                    maxThickness: 0.025,
                    slopeExponent: 2.4,
                    noiseScale: 3.2,
                    coverageMultiplier: 0.42,
                }}
                {...seam}
                {...commonSnowProps}
            />
        </>
    );
}

function BucketInstances({
    stacks,
    ...commonSnowProps
}: { stacks: Stack[] | undefined } & CommonWeatherProps) {
    return (
        <>
            <AssetBlock
                assetName="Bucket"
                stacks={stacks}
                name="Bucket"
                scale={[0.3, 0.25, 0.3]}
                geometry={(gltf) => gltf.nodes.Bucket_1.geometry}
                materialNode={<InstancedWaterSurfaceMaterial />}
                {...commonSnowProps}
            />
            <AssetBlock
                assetName="Bucket"
                stacks={stacks}
                name="Bucket"
                scale={[0.3, 0.25, 0.3]}
                geometry={(gltf) => gltf.nodes.Bucket_2.geometry}
                material={(gltf) => gltf.materials[metalMaterialName]}
                renderRainWetOverlay
                snow={{
                    maxThickness: 0.06,
                    slopeExponent: 3.5,
                    noiseScale: 3.5,
                    coverageMultiplier: 0.5,
                }}
                {...commonSnowProps}
            />
            <AssetBlock
                assetName="Bucket"
                stacks={stacks}
                name="Bucket"
                scale={[0.3, 0.25, 0.3]}
                geometry={(gltf) => gltf.nodes.Bucket_3.geometry}
                material={(gltf) => gltf.materials[planksMaterialName]}
                renderRainWetOverlay
                snow={{
                    maxThickness: 0.08,
                    slopeExponent: 2.8,
                    noiseScale: 3.2,
                }}
                {...commonSnowProps}
            />
            <AssetBlock
                assetName="Bucket"
                stacks={stacks}
                name="Bucket"
                scale={[1, 1, 1]}
                geometry={(gltf) => gltf.nodes['Bucket_-_Handle'].geometry}
                material={(gltf) => gltf.nodes['Bucket_-_Handle'].material}
                renderRainWetOverlay
                snow={{
                    maxThickness: 0.04,
                    slopeExponent: 4.5,
                    noiseScale: 5,
                    coverageMultiplier: 0.4,
                }}
                {...commonSnowProps}
            />
        </>
    );
}

function WateringCanInstances({
    stacks,
    ...commonSnowProps
}: { stacks: Stack[] | undefined } & CommonWeatherProps) {
    const { nodes } = useGameGLTF('WateringCan');

    return (
        <>
            {wateringCanParts.map(({ nodeName, material }) => (
                <EntityInstancesBlock
                    key={nodeName}
                    stacks={stacks}
                    name="WateringCan"
                    geometry={nodes[nodeName].geometry}
                    materialNode={<meshStandardMaterial {...material} />}
                    renderRainWetOverlay
                    snow={snowPresets.tool}
                    {...transformNode(nodes[nodeName], wateringCanScale)}
                    {...commonSnowProps}
                />
            ))}
            <EntityInstancesBlock
                stacks={stacks}
                name="WateringCan"
                geometry={nodes.WateringCan_Water.geometry}
                materialNode={<InstancedWaterSurfaceMaterial />}
                {...transformNode(nodes.WateringCan_Water, wateringCanScale)}
                {...commonSnowProps}
            />
        </>
    );
}

function WaterWellInstances({
    stacks,
    ...commonSnowProps
}: { stacks: Stack[] | undefined } & CommonWeatherProps) {
    const { nodes } = useGameGLTF('WaterWell');
    const groupScale = 0.78;

    return (
        <>
            {waterWellStoneNodeNames.map((nodeName) => (
                <EntityInstancesBlock
                    key={nodeName}
                    stacks={stacks}
                    name="WaterWell"
                    geometry={nodes[nodeName].geometry}
                    material={nodes[nodeName].material}
                    staticOpaqueCacheGroup="static-props"
                    renderRainWetOverlay
                    snow={snowPresets.stone}
                    {...transformNode(nodes[nodeName], groupScale)}
                    {...commonSnowProps}
                />
            ))}
            {waterWellWoodNodeNames.map((nodeName) => (
                <EntityInstancesBlock
                    key={nodeName}
                    stacks={stacks}
                    name="WaterWell"
                    geometry={nodes[nodeName].geometry}
                    material={nodes[nodeName].material}
                    staticOpaqueCacheGroup="static-props"
                    renderRainWetOverlay
                    snow={{
                        maxThickness: 0.08,
                        slopeExponent: 2.8,
                        noiseScale: 3.2,
                        coverageMultiplier: 0.72,
                    }}
                    {...transformNode(nodes[nodeName], groupScale)}
                    {...commonSnowProps}
                />
            ))}
            <EntityInstancesBlock
                stacks={stacks}
                name="WaterWell"
                geometry={nodes.WaterWell_Rope.geometry}
                material={nodes.WaterWell_Rope.material}
                staticOpaqueCacheGroup="static-props"
                renderRainWetOverlay
                {...transformNode(nodes.WaterWell_Rope, groupScale)}
                {...commonSnowProps}
            />
            <EntityInstancesBlock
                stacks={stacks}
                name="WaterWell"
                geometry={nodes.WaterWell_Water.geometry}
                materialNode={<InstancedWaterSurfaceMaterial />}
                castShadow={false}
                receiveShadow={false}
                {...transformNode(nodes.WaterWell_Water, groupScale)}
                {...commonSnowProps}
            />
        </>
    );
}

const waterWellStoneNodeNames = [
    'WaterWell_Stone_Mid',
    'WaterWell_Stone_Light',
    'WaterWell_Stone_Dark',
] satisfies (keyof GLTFResult['nodes'])[];
const waterWellWoodNodeNames = [
    'WaterWell_Wood_Frame',
] satisfies (keyof GLTFResult['nodes'])[];

function BirdHouseInstances({
    stacks,
    ...commonSnowProps
}: { stacks: Stack[] | undefined } & CommonWeatherProps) {
    const { nodes } = useGameGLTF('BirdHouse');
    const instances = useEntityBlockInstances({
        name: 'BirdHouse',
        stacks,
    })?.map((instance) => mapInstanceRotation(instance, instance.rotation + 2));
    const woodMaterial = useMemo(
        () => (
            <meshStandardMaterial
                color={defaultGameWoodColor}
                metalness={0}
                roughness={gameWoodRoughness}
                side={DoubleSide}
            />
        ),
        [],
    );
    // The cabin's doorway and frame and the roof's shingles are tints in
    // their vertex colours, as in BirdHouse.tsx.
    const cabinMaterial = useMemo(
        () => (
            <meshStandardMaterial
                color={defaultGameWoodColor}
                metalness={0}
                roughness={gameWoodRoughness}
                side={DoubleSide}
                vertexColors
            />
        ),
        [],
    );
    const roofMaterial = useMemo(
        () => (
            <meshStandardMaterial
                color={birdHouseRoofColor}
                metalness={0}
                roughness={birdHouseRoofRoughness}
                side={DoubleSide}
                vertexColors
            />
        ),
        [],
    );
    const ridgeMaterial = useMemo(
        () => (
            <meshStandardMaterial
                color={birdHouseRidgeColor}
                metalness={0}
                roughness={birdHouseRidgeRoughness}
                side={DoubleSide}
            />
        ),
        [],
    );

    return (
        <>
            {birdHouseWoodNodes.map((nodeName) => (
                <EntityInstancesGeometry
                    key={nodeName}
                    instanceKey={nodeName}
                    instances={instances}
                    geometry={nodes[nodeName].geometry}
                    materialNode={
                        nodeName === 'Birdhouse_Cabin_Walls'
                            ? cabinMaterial
                            : woodMaterial
                    }
                    staticOpaqueCacheGroup="static-props"
                    renderRainWetOverlay
                    snow={{
                        maxThickness:
                            nodeName === 'Birdhouse_Center_Post' ? 0.04 : 0.08,
                        slopeExponent:
                            nodeName === 'Birdhouse_Center_Post' ||
                            nodeName === 'Birdhouse_Perch'
                                ? 4
                                : 2.8,
                        noiseScale: nodeName === 'Birdhouse_Perch' ? 4 : 3,
                        coverageMultiplier:
                            nodeName === 'Birdhouse_Center_Post'
                                ? 0.35
                                : nodeName === 'Birdhouse_Perch'
                                  ? 0.3
                                  : 1,
                    }}
                    {...commonSnowProps}
                />
            ))}
            {birdHouseRoofNodes.map((nodeName) => (
                <EntityInstancesGeometry
                    key={nodeName}
                    instanceKey={nodeName}
                    instances={instances}
                    geometry={nodes[nodeName].geometry}
                    materialNode={
                        nodeName === 'Birdhouse_Ridge_Cap'
                            ? ridgeMaterial
                            : roofMaterial
                    }
                    staticOpaqueCacheGroup="static-props"
                    renderRainWetOverlay
                    snow={{
                        maxThickness:
                            nodeName === 'Birdhouse_Roof_Panels' ? 0.12 : 0.08,
                        slopeExponent:
                            nodeName === 'Birdhouse_Roof_Panels' ? 2.4 : 2.8,
                        noiseScale:
                            nodeName === 'Birdhouse_Roof_Panels' ? 2.8 : 3,
                    }}
                    {...commonSnowProps}
                />
            ))}
        </>
    );
}

const birdHouseWoodNodes = [
    'Birdhouse_Angled_Supports',
    'Birdhouse_Center_Post',
    'Birdhouse_Upper_Platform',
    'Birdhouse_Cabin_Walls',
    'Birdhouse_Perch',
] satisfies (keyof GLTFResult['nodes'])[];
const birdHouseRoofNodes = [
    'Birdhouse_Roof_Panels',
    'Birdhouse_Ridge_Cap',
] satisfies (keyof GLTFResult['nodes'])[];

/**
 * Snow on dirt ramps and corners: the flat dirt block's, so the slope, its
 * rim lip and the flat ground beside it lift their cover alike.
 */
const groundSlopeSnow = {
    maxThickness: 0.22,
    slopeExponent: 3.2,
    noiseScale: 1.7,
} satisfies SnowMaterialOptions;

/**
 * Dirt ramps draw the clean shared wedge, as dry and swamp ground ramps do,
 * with the flat dirt block's material. Their top is then the 0 to 0.4 slope
 * the terrain rim follows; the old lumpy wedge stood above it.
 */
function GroundAngleInstances({
    stacks,
    ...commonSnowProps
}: { stacks: Stack[] | undefined } & CommonWeatherProps) {
    const { nodes } = useGameGLTF('BlockGround');
    const material = nodes.Block_Ground_1.material;
    return (
        <AssetBlock
            assetName="BlockSandAngle"
            stacks={stacks}
            name="Block_Ground_Angle"
            staticOpaqueCacheGroup="base-terrain"
            groundPatch="dirt"
            renderRainWetOverlay
            weatherSurface="base-ground"
            yOffset={0.2}
            geometry={(gltf) =>
                bridgeWeatherCreases(gltf.nodes.Block_Sand_Angle_1.geometry)
            }
            material={() => material}
            snow={groundSlopeSnow}
            renderStableChunksAsMergedGeometry
            {...commonSnowProps}
        />
    );
}

function SimpleAdditionalInstances({
    stacks,
    ...commonSnowProps
}: { stacks: Stack[] | undefined } & CommonWeatherProps) {
    return (
        <>
            <EntityBlockPresenceGate
                names={['Block_Ground_Angle']}
                stacks={stacks}
            >
                <GardenInitialAssetBoundary>
                    <GroundAngleInstances
                        stacks={stacks}
                        {...commonSnowProps}
                    />
                </GardenInitialAssetBoundary>
            </EntityBlockPresenceGate>
            {/* The corner GLBs are centred like the sand corners: 0.2 up. */}
            <AssetBlock
                assetName="BlockTerrainCorner"
                stacks={stacks}
                name="Block_Ground_Corner"
                staticOpaqueCacheGroup="base-terrain"
                groundPatch="dirt"
                renderRainWetOverlay
                weatherSurface="base-ground"
                yOffset={0.2}
                geometry={(gltf) =>
                    bridgeWeatherCreases(
                        gltf.nodes.Block_Ground_Corner_1.geometry,
                    )
                }
                material={(gltf) => gltf.nodes.Block_Ground_Corner_1.material}
                snow={groundSlopeSnow}
                renderStableChunksAsMergedGeometry
                {...commonSnowProps}
            />
            <AssetBlock
                assetName="BlockTerrainReverseCorner"
                stacks={stacks}
                name="Block_Ground_Reverse_Corner"
                staticOpaqueCacheGroup="base-terrain"
                groundPatch="dirt"
                renderRainWetOverlay
                weatherSurface="base-ground"
                yOffset={0.2}
                geometry={(gltf) =>
                    bridgeWeatherCreases(
                        gltf.nodes.Block_Ground_Reverse_Corner_1.geometry,
                    )
                }
                material={(gltf) =>
                    gltf.nodes.Block_Ground_Reverse_Corner_1.material
                }
                snow={groundSlopeSnow}
                renderStableChunksAsMergedGeometry
                {...commonSnowProps}
            />
            <AssetBlock
                assetName="Composter"
                stacks={stacks}
                name="Composter"
                staticOpaqueCacheGroup="static-props"
                geometry={(gltf) => gltf.nodes.Composter_1.geometry}
                material={(gltf) => gltf.materials[dirtMaterialName]}
                snow={{
                    maxThickness: 0.18,
                    slopeExponent: 2.6,
                    noiseScale: 2.4,
                }}
                {...commonSnowProps}
            />
            <AssetBlock
                assetName="Composter"
                stacks={stacks}
                name="Composter"
                staticOpaqueCacheGroup="static-props"
                geometry={(gltf) => gltf.nodes.Composter_2.geometry}
                material={(gltf) => gltf.materials[planksMaterialName]}
                snow={{
                    maxThickness: 0.12,
                    slopeExponent: 2.8,
                    noiseScale: 3,
                }}
                {...commonSnowProps}
            />
            <AssetBlock
                assetName="Stool"
                stacks={stacks}
                name="Stool"
                staticOpaqueCacheGroup="static-props"
                yOffset={1}
                geometry={(gltf) => gltf.nodes.Stool.geometry}
                material={(gltf) => gltf.materials[planksMaterialName]}
                renderRainWetOverlay
                snow={{
                    maxThickness: 0.08,
                    slopeExponent: 2.9,
                    noiseScale: 3,
                }}
                {...commonSnowProps}
            />
        </>
    );
}

export function AdditionalEntityInstances({
    stacks,
    tier,
    ...commonSnowProps
}: {
    stacks: Stack[] | undefined;
    /** Quality tier; the low tier draws simpler waterfalls. */
    tier?: GameQualityProfileTier;
} & CommonWeatherProps) {
    return (
        <>
            <EntityBlockPresenceGate names={['Block_Ground']} stacks={stacks}>
                <BlockGroundInstances stacks={stacks} {...commonSnowProps} />
            </EntityBlockPresenceGate>
            <TerrainVariationInstances stacks={stacks} {...commonSnowProps} />
            <SimpleAdditionalInstances stacks={stacks} {...commonSnowProps} />
            <WaterBlockInstances
                stacks={stacks}
                tier={tier}
                renderSnow={commonSnowProps.renderSnow}
                snowOverlayMinCoverage={commonSnowProps.snowOverlayMinCoverage}
            />
            <EntityBlockPresenceGate names={['Raised_Bed']} stacks={stacks}>
                <RaisedBedInstances stacks={stacks} {...commonSnowProps} />
            </EntityBlockPresenceGate>
            <EntityBlockPresenceGate names={['Shade']} stacks={stacks}>
                <ShadeInstances stacks={stacks} {...commonSnowProps} />
            </EntityBlockPresenceGate>
            <EntityBlockPresenceGate names={['Fence']} stacks={stacks}>
                <FenceInstances stacks={stacks} {...commonSnowProps} />
            </EntityBlockPresenceGate>
            <WhiteFenceInstances stacks={stacks} {...commonSnowProps} />
            <StoneFenceInstances stacks={stacks} {...commonSnowProps} />
            <PolishedStoneFenceInstances stacks={stacks} {...commonSnowProps} />
            <EntityBlockPresenceGate names={['GardenBox']} stacks={stacks}>
                <GardenBoxInstances stacks={stacks} {...commonSnowProps} />
            </EntityBlockPresenceGate>
            <BucketInstances stacks={stacks} {...commonSnowProps} />
            <EntityBlockPresenceGate names={['WateringCan']} stacks={stacks}>
                <WateringCanInstances stacks={stacks} {...commonSnowProps} />
            </EntityBlockPresenceGate>
            <EntityBlockPresenceGate names={['WaterWell']} stacks={stacks}>
                <WaterWellInstances stacks={stacks} {...commonSnowProps} />
            </EntityBlockPresenceGate>
            <EntityBlockPresenceGate names={['BirdHouse']} stacks={stacks}>
                <BirdHouseInstances stacks={stacks} {...commonSnowProps} />
            </EntityBlockPresenceGate>
            <EntityBlockPresenceGate
                names={catPillowBlockNames}
                stacks={stacks}
            >
                <CatPillowInstances stacks={stacks} {...commonSnowProps} />
            </EntityBlockPresenceGate>
            <PotInstances stacks={stacks} {...commonSnowProps} />
            <CactusInstances stacks={stacks} {...commonSnowProps} />
            <DeadTreeInstances stacks={stacks} {...commonSnowProps} />
            <EntityBlockPresenceGate names={giftBoxBlockNames} stacks={stacks}>
                <GiftBoxInstances stacks={stacks} {...commonSnowProps} />
            </EntityBlockPresenceGate>
        </>
    );
}
