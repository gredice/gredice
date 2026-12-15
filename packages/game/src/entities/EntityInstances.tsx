import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { type Material, MeshStandardMaterial } from 'three';
import { useSnowContacts } from '../audio/SnowContactsProvider';
import type { GameAssetName } from '../data/models';
import { usePineModel, usePineVariantsEnabled } from '../hooks/usePineModel';
import { usePlantModel } from '../hooks/usePlantModel';
import type { GLTFResult } from '../models/GameAssets';
import { StaticRenderPacketBatchProvider } from '../scene/compiler/StaticRenderPacketBatch';
import { isSmallTerrainEdit } from '../scene/compiler/smallTerrainEdit';
import { groupPinesBySeed, type PineSeed } from '../scene/foliageClusters';
import { GardenInitialAssetBoundary } from '../scene/GardenInitialAssetBoundary';
import { updateGameProfileMetadata } from '../scene/gameProfileMetadata';
import {
    type GameQualityProfile,
    resolveGameQualityProfile,
} from '../scene/gameQuality';
import { useIdleBreathingBlockMaterial } from '../scene/IdleBreathingMotion';
import { SceneBlockDataBoundary } from '../scene/SceneBlockDataBoundary';
import { useSnowOverlayVisible } from '../snow/SnowOverlay';
import { snowPresets } from '../snow/snowPresets';
import { groundSnowLift } from '../snow/useGroundSnowSurface';
import {
    useLocalSnowCoverCapsAny,
    useLocalSnowCoverPresent,
    useLocalSnowCoverReachesAny,
} from '../snow/useLocalSnowCover';
import type { Stack } from '../types/Stack';
import { useGameState } from '../useGameState';
import {
    AdditionalEntityInstances,
    additionalInstancedBlockNames,
    resolveRaisedBedInstances,
} from './AdditionalEntityInstances';
import { BushCanopyInstances } from './BushCanopyInstances';
import { EntityBlockPresenceGate } from './EntityBlockPresenceGate';
import {
    type EntityBlockInstance,
    EntityInstancesBlock,
    type EntityInstancesBlockBaseProps,
    EntityInstancesGeometry,
    useEntityBlockInstances,
} from './EntityInstancesBlock';
import {
    EntityBlockInstanceIndexContext,
    hasIndexedEntityBlocks,
    useEntityBlockInstanceIndex,
} from './entityBlockInstanceIndex';
import { AutumnGroundLeaves } from './groundDecorations/AutumnGroundLeaves';
import { DeferredGroundBlockDecorations } from './groundDecorations/DeferredGroundBlockDecorations';
import { GroundBlockDecorations } from './groundDecorations/GroundBlockDecorations';
import type { GroundDecorationWeather } from './groundDecorations/GroundDecorationInstances';
import { AutumnEntityLeaves } from './helpers/AutumnEntityLeaves';
import {
    type GroundPatchSurface,
    groundSurfaceColors,
    useGroundPatchMaterial,
} from './helpers/groundPatchMaterial';
import { StaticContactShadows } from './helpers/StaticContactShadows';
import { bridgeWeatherCreases } from './helpers/weatherCreaseBridges';
import { MagicSnowCover } from './MagicSnowCover';
import { magicSnowBlockName } from './magicSnowfallAreas';
import { expandModelInstances, modelInstancePart } from './modelInstanceParts';
import { MulchPatchInstances } from './raisedBed/MulchPatch';
import { resolveMulchPieceDetail } from './raisedBed/mulchPatchGeometry';
import { RaisedBedGeneratedPlantFieldBatches } from './raisedBed/RaisedBedGeneratedPlantFieldBatches';
import { RAISED_BED_SUPPORT_SCALE } from './raisedBed/raisedBedDimensions';
import {
    StaticPropInstances,
    staticPropInstancedBlockNames,
    staticPropSnowPartCounts,
} from './StaticPropInstances';
import { TreeCanopyInstances } from './TreeCanopyInstances';
import { TerrainRimInstances } from './terrainRim/TerrainRimInstances';
import {
    TerrainVergeInstances,
    TerrainVergeProvider,
} from './terrainRim/TerrainVergeInstances';
import { treeEntityScale } from './treeEntityScale';
import { tulipBouquetStems } from './tulipBouquet';
import { wateringCanParts } from './WateringCan';

export const instancedBlockNames = [
    'Block_Grass',
    'Block_Grass_Angle',
    'Block_Grass_Corner',
    'Block_Grass_Reverse_Corner',
    'Block_Sand',
    'Block_Sand_Angle',
    'Block_Sand_Corner',
    'Block_Sand_Reverse_Corner',
    'Block_Snow',
    'Block_Snow_Angle',
    'Block_Snow_Corner',
    'Block_Snow_Reverse_Corner',
    'Block_Snow_Falling',
    'Bush',
    'Pine',
    'Tree',
    'ShovelSmall',
    'MulchHey',
    'MulchCoconut',
    'MulchWood',
    'Tulip',
    'BaleHey',
    'Stick',
    'Seed',
    'StoneSmall',
    'StoneMedium',
    'StoneLarge',
    'Sheep',
    'DesertStoneSmall',
    'DesertStoneMedium',
    'DesertStoneLarge',
    ...additionalInstancedBlockNames,
    ...staticPropInstancedBlockNames,
];

/** The flat snow blocks, drawn alike. */
const flatSnowBlockNames = ['Block_Snow', magicSnowBlockName] as const;

const instancedSnowOverlayCounts = {
    BaleHey: 1,
    Block_Grass: 1,
    Block_Grass_Angle: 1,
    Block_Grass_Corner: 1,
    Block_Grass_Reverse_Corner: 1,
    Block_Dry_Ground: 1,
    Block_Dry_Ground_Angle: 1,
    Block_Dry_Ground_Corner: 1,
    Block_Dry_Ground_Reverse_Corner: 1,
    Block_Swamp_Ground: 1,
    Block_Swamp_Ground_Angle: 1,
    Block_Stone: 3,
    Block_Stone_Angle: 3,
    Block_Gravel: 3,
    Block_Gravel_Angle: 3,
    Block_Polished_Stone: 1,
    Block_Polished_Stone_Angle: 1,
    Block_Polished_Stone_Stairs: 1,
    Block_Polished_Stone_Stairs_Corner: 1,
    Block_Stone_Stairs: 3,
    Block_Stone_Stairs_Corner: 3,
    Block_Stone_Stairs_Half: 3,
    Block_Sand: 1,
    Block_Sand_Angle: 1,
    Block_Sand_Corner: 1,
    Block_Sand_Reverse_Corner: 1,
    Block_Snow: 1,
    Block_Snow_Angle: 1,
    Block_Snow_Corner: 1,
    Block_Snow_Reverse_Corner: 1,
    Block_Snow_Falling: 1,
    Bush: 2,
    MulchCoconut: 1,
    MulchHey: 1,
    MulchWood: 1,
    Pine: 1,
    ShovelSmall: 1,
    Stick: 1,
    StoneLarge: 1,
    StoneMedium: 1,
    StoneSmall: 1,
    DesertStoneLarge: 1,
    DesertStoneMedium: 1,
    DesertStoneSmall: 1,
    Block_Ground: 1,
    Block_Ground_Angle: 1,
    Block_Ground_Corner: 1,
    Block_Ground_Reverse_Corner: 1,
    Bucket: 3,
    CatPillow: 2,
    Cat_Pillow: 2,
    Composter: 2,
    DeadTreeStump: 4,
    DeadTreeTall: 7,
    Fence: 1,
    PolishedStoneFence: 1,
    StoneFence: 3,
    WhiteFence: 1,
    GardenBox: 2,
    GiftBox_BlueWhite: 3,
    GiftBox_GoldRed: 3,
    GiftBox_GreenGold: 3,
    GiftBox_PurpleSilver: 3,
    GiftBox_RedWhite: 3,
    GiftBox_WhiteGreen: 3,
    PotBulbousNeck: 2,
    PotHourglass: 2,
    PotLowBowl: 2,
    PotNarrowFootBowl: 2,
    PotRoundedBowl: 2,
    PotSquatRidged: 2,
    PotStraightShortTub: 2,
    PotTallSlenderCone: 2,
    PotTallTapered: 2,
    PotWideLippedCup: 2,
    Raised_Bed: 2,
    Shade: 1,
    Stool: 1,
    WateringCan: wateringCanParts.length,
    WaterWell: 4,
    Tree: 1,
    Tulip: tulipBouquetStems.length * 2,
} satisfies Partial<Record<(typeof instancedBlockNames)[number], number>>;

function getInstancedSnowOverlayCount(
    blockName: string,
    renderStaticProps: boolean,
) {
    const count = Reflect.get(instancedSnowOverlayCounts, blockName);
    return typeof count === 'number'
        ? count
        : renderStaticProps
          ? (staticPropSnowPartCounts.get(blockName) ?? 0)
          : 0;
}

function countInstancedSnowOverlays(
    stacks: Stack[] | undefined,
    renderStaticProps: boolean,
) {
    if (!stacks) {
        return 0;
    }

    return stacks.reduce(
        (sum, stack) =>
            sum +
            stack.blocks.reduce(
                (blockSum, block) =>
                    blockSum +
                    getInstancedSnowOverlayCount(block.name, renderStaticProps),
                0,
            ),
        0,
    );
}

function RaisedBedGeneratedPlantInstances({
    quality,
    stacks,
}: {
    quality: GameQualityProfile;
    stacks: Stack[] | undefined;
}) {
    const instances = useEntityBlockInstances({
        name: 'Raised_Bed',
        stacks,
        yOffset: 1,
    })?.flatMap(resolveRaisedBedInstances);

    if (!instances?.length) {
        return null;
    }

    return (
        <RaisedBedGeneratedPlantFieldBatches
            blocks={instances.map((instance) => ({
                blockId: instance.block.id,
                blockIndex: instance.blockIndex,
                position: instance.position,
            }))}
            quality={quality}
        />
    );
}

type EntityInstancesAssetBlockProps = Omit<
    EntityInstancesBlockBaseProps,
    'geometry'
> & {
    assetName: GameAssetName;
    groundPatch?: GroundPatchSurface;
    geometry: (gltf: GLTFResult) => EntityInstancesBlockBaseProps['geometry'];
    material: (gltf: GLTFResult) => Material | Material[];
};

type PlantSnowProps = Pick<
    EntityInstancesBlockBaseProps,
    'renderSnow' | 'snowOverlayMinCoverage'
>;

function PineInstances({
    stacks,
    ...snow
}: PlantSnowProps & { stacks: Stack[] | undefined }) {
    const instances = useEntityBlockInstances({
        name: 'Pine',
        stacks,
        yOffset: 1,
    });
    const variants = usePineVariantsEnabled();
    const batches = useMemo(
        () => groupPinesBySeed(instances, variants),
        [instances, variants],
    );
    return Array.from(batches, ([seed, group]) => (
        <PineBatch key={seed} seed={seed} instances={group} {...snow} />
    ));
}

function PineBatch({
    seed,
    instances,
    ...snow
}: PlantSnowProps & { seed: PineSeed; instances: EntityBlockInstance[] }) {
    const { geometry, material } = usePineModel(seed);
    const snowLoaded = useLocalSnowCoverCapsAny(instances);
    const breathingMaterial = useIdleBreathingBlockMaterial(
        'Pine',
        geometry,
        material,
        !snowLoaded,
    );
    return (
        <EntityInstancesGeometry
            {...snow}
            instanceKey={seed === 'evergreen' ? 'Pine' : 'Pine:slender'}
            instances={instances}
            batchStaticMaterial
            castShadow
            receiveShadow
            scale={[0.09, 1, 0.09]}
            geometry={geometry}
            material={breathingMaterial ?? material}
            snow={snowPresets.pine}
            snowLift={0.002}
        />
    );
}

const tulipParts = tulipBouquetStems.map(modelInstancePart);
const emptyTulips: EntityBlockInstance[] = [];

function TulipInstances({
    stacks,
    ...snow
}: PlantSnowProps & { stacks: Stack[] | undefined }) {
    const { nodes } = usePlantModel('Tulip');
    const instances =
        useEntityBlockInstances({ name: 'Tulip', stacks }) ?? emptyTulips;
    const capped = useLocalSnowCoverCapsAny(instances);
    const localSnow = useLocalSnowCoverReachesAny(instances);
    const weatherSnow = useSnowOverlayVisible({
        ...snowPresets.flower,
        minCoverage: snow.snowOverlayMinCoverage,
    });
    const petals = nodes.Tulip;
    const leaves = nodes.Tulip_Leaves;
    const flowerMaterial = useIdleBreathingBlockMaterial(
        'Tulip',
        petals.geometry,
        petals.material,
        !capped,
    );
    const leafMaterial = useIdleBreathingBlockMaterial(
        'Tulip',
        leaves.geometry,
        leaves.material,
        !capped,
    );

    // Static packets and snow shells have a single transform per source.
    // Live flowers use instance matrices, so stems with the same LOD can
    // share one draw per chunk without baking away their breathing pivot.
    const batch =
        flowerMaterial !== petals.material &&
        leafMaterial !== leaves.material &&
        !(snow.renderSnow !== false && (localSnow || weatherSnow));
    const expanded = useMemo(
        () => (batch ? expandModelInstances(instances, tulipParts) : instances),
        [batch, instances],
    );
    return [petals, leaves].map((mesh) => {
        const material =
            (mesh === petals ? flowerMaterial : leafMaterial) ?? mesh.material;
        const common = {
            instanceKey: 'Tulip',
            instances: expanded,
            geometry: mesh.geometry,
            material,
            castShadow: true,
            receiveShadow: true,
        };
        return batch ? (
            <EntityInstancesGeometry key={mesh.name} {...common} />
        ) : (
            tulipBouquetStems.map((stem) => (
                <EntityInstancesGeometry
                    key={`${mesh.name}:${stem.key}`}
                    {...common}
                    batchStaticMaterial
                    staticOpaqueCacheGroup="static-props"
                    localPosition={stem.position}
                    localRotation={stem.rotation}
                    scale={stem.scale}
                    snow={snowPresets.flower}
                    snowLift={0.002}
                    {...snow}
                />
            ))
        );
    });
}

function LoadedEntityInstancesAssetBlock({
    assetName,
    groundPatch,
    geometry,
    material,
    ...props
}: EntityInstancesAssetBlockProps) {
    const gltf = usePlantModel(assetName);
    const patchedMaterial = useGroundPatchMaterial(material(gltf), groundPatch);

    return (
        <EntityInstancesBlock
            {...props}
            batchStaticMaterial
            geometry={geometry(gltf)}
            material={patchedMaterial}
        />
    );
}

function EntityInstancesAssetBlock(props: EntityInstancesAssetBlockProps) {
    const instanceIndex = useEntityBlockInstanceIndex(props.stacks);
    const hasInstances = hasIndexedEntityBlocks(instanceIndex, props.name);

    if (!hasInstances) {
        return null;
    }

    return (
        <GardenInitialAssetBoundary blockName={props.name}>
            <LoadedEntityInstancesAssetBlock {...props} />
        </GardenInitialAssetBoundary>
    );
}

export function EntityInstances({
    deferGroundDecorations = false,
    farmId,
    gardenId,
    quality,
    renderGroundDecorations,
    renderStaticProps = true,
    stacks,
    renderDetails = true,
    weather,
    weatherDisabled,
}: {
    deferGroundDecorations?: boolean;
    farmId?: number | null;
    /** The garden `stacks` are of, where the scene shows one after another. */
    gardenId?: number | null;
    quality?: GameQualityProfile;
    renderGroundDecorations?: boolean;
    /** Art fixtures render these props individually to inspect their authored meshes. */
    renderStaticProps?: boolean;
    stacks: Stack[] | undefined;
    renderDetails?: boolean;
    weather?: GroundDecorationWeather;
    weatherDisabled?: boolean;
}) {
    const entityBlockInstanceIndex = useEntityBlockInstanceIndex(stacks);
    const previousTerrain = useRef<{ gardenId: number; stacks: Stack[] }>(
        undefined,
    );
    const terrainEdit = useMemo(() => {
        const previous = previousTerrain.current;
        return stacks &&
            previous?.gardenId === gardenId &&
            isSmallTerrainEdit(previous?.stacks, stacks)
            ? stacks
            : undefined;
    }, [gardenId, stacks]);
    useLayoutEffect(() => {
        const previous = previousTerrain.current;
        previousTerrain.current =
            gardenId != null &&
            stacks &&
            (previous?.gardenId === gardenId || previous?.stacks !== stacks)
                ? { gardenId, stacks }
                : undefined;
    }, [gardenId, stacks]);
    const qualityProfile = quality ?? resolveGameQualityProfile();
    const snowCoverage = useGameState((state) => state.snowCoverage);
    const snowContacts = useSnowContacts();
    useLayoutEffect(
        () =>
            snowContacts?.register(
                entityBlockInstanceIndex,
                qualityProfile.snowOverlayMinCoverage,
            ),
        [
            snowContacts,
            entityBlockInstanceIndex,
            qualityProfile.snowOverlayMinCoverage,
        ],
    );
    const weatherSnowOverlaysVisible =
        snowCoverage >= qualityProfile.snowOverlayMinCoverage;
    // Local snow cover (the magic snow block) draws snow whatever the
    // weather; each block's overlays then mount only where it reaches.
    const localSnowCoverPresent = useLocalSnowCoverPresent();
    const snowOverlaysVisible =
        weatherSnowOverlaysVisible || localSnowCoverPresent;
    const instancedSnowOverlayCount = weatherSnowOverlaysVisible
        ? countInstancedSnowOverlays(stacks, renderStaticProps)
        : 0;
    const shouldRenderGroundDecorations =
        (renderGroundDecorations ?? renderDetails) &&
        qualityProfile.groundDecorationDensity > 0;
    const GroundDecorations = deferGroundDecorations
        ? DeferredGroundBlockDecorations
        : GroundBlockDecorations;
    // Same snow as BlockSnow.tsx; the snow ground patch preset owns it too.
    const snowMaterial = useMemo(
        () =>
            new MeshStandardMaterial({
                color: groundSurfaceColors.snow,
                roughness: 0.8,
                metalness: 0,
            }),
        [],
    );

    useEffect(() => {
        const metadata = {
            groundDecorationDensity: qualityProfile.groundDecorationDensity,
            groundDecorationsEnabled: shouldRenderGroundDecorations,
            instancedSnowOverlayCount,
            snowOverlayMinCoverage: qualityProfile.snowOverlayMinCoverage,
        };

        updateGameProfileMetadata(
            shouldRenderGroundDecorations
                ? metadata
                : { ...metadata, groundDecorationCount: 0 },
        );
    }, [
        instancedSnowOverlayCount,
        qualityProfile.groundDecorationDensity,
        qualityProfile.snowOverlayMinCoverage,
        shouldRenderGroundDecorations,
    ]);

    const commonSnowProps = {
        renderSnow: snowOverlaysVisible,
        // Local cover keeps the snow surfaces mounted below the tier's
        // threshold. No weather snow shows there, as without local cover,
        // whatever a surface's own coverage multiplier.
        snowOverlayMinCoverage: weatherSnowOverlaysVisible
            ? qualityProfile.snowOverlayMinCoverage
            : Number.POSITIVE_INFINITY,
    };
    const mergedTerrainChunkProps = {
        renderStableChunksAsMergedGeometry: true,
    };

    const content = (
        <EntityBlockInstanceIndexContext.Provider
            value={entityBlockInstanceIndex}
        >
            {/* Snow lying around the magic snow blocks, on every snow surface. */}
            <MagicSnowCover gardenId={gardenId} stacks={stacks} />
            {/* Contact blobs under standing entities, on every quality tier. */}
            <StaticContactShadows
                shadowMapsEnabled={qualityProfile.shadows}
                snowOverlayMinCoverage={qualityProfile.snowOverlayMinCoverage}
                stacks={stacks}
            />
            <StaticRenderPacketBatchProvider terrainEdit={terrainEdit}>
                <TerrainRimInstances stacks={stacks} {...commonSnowProps} />
                <GardenInitialAssetBoundary blockName="Block_Grass">
                    <TerrainVergeInstances {...commonSnowProps} />
                </GardenInitialAssetBoundary>
                <EntityInstancesAssetBlock
                    assetName="BlockGrass"
                    stacks={stacks}
                    name="Block_Grass"
                    staticOpaqueCacheGroup="base-terrain"
                    groundPatch="grass"
                    renderRainWetOverlay
                    weatherSurface="base-ground"
                    yOffset={0.2}
                    geometry={(gltf) => gltf.nodes.Block_Grass_1_2.geometry}
                    material={(gltf) => gltf.nodes.Block_Grass_1_2.material}
                    snow={snowPresets.grassFlat}
                    snowLift={0.01}
                    {...mergedTerrainChunkProps}
                    {...commonSnowProps}
                />
                <EntityInstancesAssetBlock
                    assetName="BlockGrassAngle"
                    stacks={stacks}
                    name="Block_Grass_Angle"
                    staticOpaqueCacheGroup="base-terrain"
                    groundPatch="grass"
                    renderRainWetOverlay
                    yOffset={0.2}
                    geometry={(gltf) =>
                        bridgeWeatherCreases(
                            gltf.nodes.Block_Grass_Angle_1_2.geometry,
                        )
                    }
                    material={(gltf) =>
                        gltf.nodes.Block_Grass_Angle_1_2.material
                    }
                    weatherSurface="base-ground"
                    snow={snowPresets.grassFlat}
                    snowLift={0.01}
                    {...mergedTerrainChunkProps}
                    {...commonSnowProps}
                />
                <EntityInstancesAssetBlock
                    assetName="BlockTerrainCorner"
                    stacks={stacks}
                    name="Block_Grass_Corner"
                    staticOpaqueCacheGroup="base-terrain"
                    groundPatch="grass"
                    yOffset={0.2}
                    geometry={(gltf) =>
                        gltf.nodes.Block_Grass_Corner_1_1.geometry
                    }
                    material={(gltf) =>
                        gltf.nodes.Block_Grass_Corner_1_2.material
                    }
                    {...mergedTerrainChunkProps}
                    {...commonSnowProps}
                />
                <EntityInstancesAssetBlock
                    assetName="BlockTerrainCorner"
                    stacks={stacks}
                    name="Block_Grass_Corner"
                    staticOpaqueCacheGroup="base-terrain"
                    groundPatch="grass"
                    renderRainWetOverlay
                    yOffset={0.2}
                    geometry={(gltf) =>
                        bridgeWeatherCreases(
                            gltf.nodes.Block_Grass_Corner_1_2.geometry,
                        )
                    }
                    material={(gltf) =>
                        gltf.nodes.Block_Grass_Corner_1_2.material
                    }
                    weatherSurface="base-ground"
                    snow={snowPresets.grassFlat}
                    snowLift={0.01}
                    {...mergedTerrainChunkProps}
                    {...commonSnowProps}
                />
                <EntityInstancesAssetBlock
                    assetName="BlockTerrainReverseCorner"
                    stacks={stacks}
                    name="Block_Grass_Reverse_Corner"
                    staticOpaqueCacheGroup="base-terrain"
                    groundPatch="grass"
                    yOffset={0.2}
                    geometry={(gltf) =>
                        gltf.nodes.Block_Grass_Reverse_Corner_1_1.geometry
                    }
                    material={(gltf) =>
                        gltf.nodes.Block_Grass_Reverse_Corner_1_2.material
                    }
                    {...mergedTerrainChunkProps}
                    {...commonSnowProps}
                />
                <EntityInstancesAssetBlock
                    assetName="BlockTerrainReverseCorner"
                    stacks={stacks}
                    name="Block_Grass_Reverse_Corner"
                    staticOpaqueCacheGroup="base-terrain"
                    groundPatch="grass"
                    renderRainWetOverlay
                    yOffset={0.2}
                    geometry={(gltf) =>
                        bridgeWeatherCreases(
                            gltf.nodes.Block_Grass_Reverse_Corner_1_2.geometry,
                        )
                    }
                    material={(gltf) =>
                        gltf.nodes.Block_Grass_Reverse_Corner_1_2.material
                    }
                    weatherSurface="base-ground"
                    snow={snowPresets.grassFlat}
                    snowLift={0.01}
                    {...mergedTerrainChunkProps}
                    {...commonSnowProps}
                />
                <EntityInstancesAssetBlock
                    assetName="BlockSand"
                    stacks={stacks}
                    name="Block_Sand"
                    staticOpaqueCacheGroup="base-terrain"
                    groundPatch="sand"
                    renderRainWetOverlay
                    weatherSurface="base-ground"
                    yOffset={0.2}
                    geometry={(gltf) => gltf.nodes.Block_Sand_1.geometry}
                    material={(gltf) => gltf.nodes.Block_Sand_1.material}
                    snow={snowPresets.sand}
                    snowLift={0.003}
                    {...mergedTerrainChunkProps}
                    {...commonSnowProps}
                />
                <EntityInstancesAssetBlock
                    assetName="BlockSandAngle"
                    stacks={stacks}
                    name="Block_Sand_Angle"
                    staticOpaqueCacheGroup="base-terrain"
                    groundPatch="sand"
                    renderRainWetOverlay
                    yOffset={0.2}
                    geometry={(gltf) =>
                        bridgeWeatherCreases(
                            gltf.nodes.Block_Sand_Angle_1.geometry,
                        )
                    }
                    material={(gltf) => gltf.nodes.Block_Sand_Angle_1.material}
                    weatherSurface="base-ground"
                    snow={snowPresets.sand}
                    snowLift={0.003}
                    {...mergedTerrainChunkProps}
                    {...commonSnowProps}
                />
                <EntityInstancesAssetBlock
                    assetName="BlockTerrainCorner"
                    stacks={stacks}
                    name="Block_Sand_Corner"
                    staticOpaqueCacheGroup="base-terrain"
                    groundPatch="sand"
                    renderRainWetOverlay
                    yOffset={0.2}
                    geometry={(gltf) =>
                        bridgeWeatherCreases(
                            gltf.nodes.Block_Sand_Corner_1.geometry,
                        )
                    }
                    material={(gltf) => gltf.nodes.Block_Sand_Corner_1.material}
                    weatherSurface="base-ground"
                    snow={snowPresets.sand}
                    snowLift={0.003}
                    {...mergedTerrainChunkProps}
                    {...commonSnowProps}
                />
                <EntityInstancesAssetBlock
                    assetName="BlockTerrainReverseCorner"
                    stacks={stacks}
                    name="Block_Sand_Reverse_Corner"
                    staticOpaqueCacheGroup="base-terrain"
                    groundPatch="sand"
                    renderRainWetOverlay
                    yOffset={0.2}
                    geometry={(gltf) =>
                        bridgeWeatherCreases(
                            gltf.nodes.Block_Sand_Reverse_Corner_1.geometry,
                        )
                    }
                    material={(gltf) =>
                        gltf.nodes.Block_Sand_Reverse_Corner_1.material
                    }
                    weatherSurface="base-ground"
                    snow={snowPresets.sand}
                    snowLift={0.003}
                    {...mergedTerrainChunkProps}
                    {...commonSnowProps}
                />
                {/* The magic snow block is a snow block from above. Its ice
                    body is part of the rim and its snowfall is drawn below. */}
                {flatSnowBlockNames.map((name) => (
                    <EntityInstancesAssetBlock
                        key={name}
                        assetName="BlockSand"
                        stacks={stacks}
                        name={name}
                        staticOpaqueCacheGroup="base-terrain"
                        groundPatch="snow"
                        weatherSurface="base-ground"
                        yOffset={0.2}
                        geometry={(gltf) => gltf.nodes.Block_Sand_1.geometry}
                        material={() => snowMaterial}
                        snow={snowPresets.snow}
                        snowLift={groundSnowLift}
                        // A closed flat tile's walls rise with the top.
                        snowSkirts={false}
                        {...mergedTerrainChunkProps}
                        {...commonSnowProps}
                    />
                ))}
                <EntityInstancesAssetBlock
                    assetName="BlockSandAngle"
                    stacks={stacks}
                    name="Block_Snow_Angle"
                    staticOpaqueCacheGroup="base-terrain"
                    groundPatch="snow"
                    yOffset={0.2}
                    geometry={(gltf) =>
                        bridgeWeatherCreases(
                            gltf.nodes.Block_Sand_Angle_1.geometry,
                        )
                    }
                    material={() => snowMaterial}
                    weatherSurface="base-ground"
                    snow={snowPresets.snow}
                    snowLift={0.003}
                    {...mergedTerrainChunkProps}
                    {...commonSnowProps}
                />
                <EntityInstancesAssetBlock
                    assetName="BlockTerrainCorner"
                    stacks={stacks}
                    name="Block_Snow_Corner"
                    staticOpaqueCacheGroup="base-terrain"
                    groundPatch="snow"
                    yOffset={0.2}
                    geometry={(gltf) =>
                        bridgeWeatherCreases(
                            gltf.nodes.Block_Sand_Corner_1.geometry,
                        )
                    }
                    material={() => snowMaterial}
                    weatherSurface="base-ground"
                    snow={snowPresets.snow}
                    snowLift={0.003}
                    {...mergedTerrainChunkProps}
                    {...commonSnowProps}
                />
                <EntityInstancesAssetBlock
                    assetName="BlockTerrainReverseCorner"
                    stacks={stacks}
                    name="Block_Snow_Reverse_Corner"
                    staticOpaqueCacheGroup="base-terrain"
                    groundPatch="snow"
                    yOffset={0.2}
                    geometry={(gltf) =>
                        bridgeWeatherCreases(
                            gltf.nodes.Block_Sand_Reverse_Corner_1.geometry,
                        )
                    }
                    material={() => snowMaterial}
                    weatherSurface="base-ground"
                    snow={snowPresets.snow}
                    snowLift={0.003}
                    {...mergedTerrainChunkProps}
                    {...commonSnowProps}
                />
                {renderDetails && (
                    <AutumnEntityLeaves
                        stacks={stacks}
                        tier={qualityProfile.tier}
                    />
                )}
                {renderDetails && (
                    <AutumnGroundLeaves
                        farmId={farmId}
                        stacks={stacks}
                        tier={qualityProfile.tier}
                        weather={weather}
                    />
                )}
                {shouldRenderGroundDecorations && (
                    <GroundDecorations
                        density={qualityProfile.groundDecorationDensity}
                        detailScale={qualityProfile.modelDetailScale}
                        snowThreshold={qualityProfile.snowOverlayMinCoverage}
                        farmId={farmId}
                        stacks={stacks}
                        weather={weather}
                    />
                )}
                <EntityInstancesAssetBlock
                    assetName="Tree"
                    stacks={stacks}
                    name="Tree"
                    staticOpaqueCacheGroup="static-props"
                    yOffset={0.5}
                    scale={treeEntityScale}
                    geometry={(gltf) => gltf.nodes.Tree_1_1.geometry}
                    material={(gltf) => gltf.nodes.Tree_1_1.material}
                    {...commonSnowProps}
                />
                <EntityBlockPresenceGate names={['Tree']} stacks={stacks}>
                    <GardenInitialAssetBoundary initialRevealOnly>
                        <TreeCanopyInstances
                            stacks={stacks}
                            {...commonSnowProps}
                        />
                    </GardenInitialAssetBoundary>
                </EntityBlockPresenceGate>
                <EntityBlockPresenceGate names={['Pine']} stacks={stacks}>
                    <PineInstances stacks={stacks} {...commonSnowProps} />
                </EntityBlockPresenceGate>
                <EntityInstancesAssetBlock
                    assetName="ShovelSmall"
                    stacks={stacks}
                    name="ShovelSmall"
                    yOffset={-0.1}
                    geometry={(gltf) => gltf.nodes.Shovel_Small.geometry}
                    material={(gltf) => gltf.nodes.Shovel_Small.material}
                    snow={snowPresets.tool}
                    snowLift={0.002}
                    {...commonSnowProps}
                />
                <MulchPatchInstances
                    detail={resolveMulchPieceDetail(qualityProfile)}
                    stacks={stacks}
                    {...commonSnowProps}
                />
                <EntityBlockPresenceGate names={['Tulip']} stacks={stacks}>
                    <GardenInitialAssetBoundary blockName="Tulip">
                        <TulipInstances stacks={stacks} {...commonSnowProps} />
                    </GardenInitialAssetBoundary>
                </EntityBlockPresenceGate>
                <EntityBlockPresenceGate names={['Bush']} stacks={stacks}>
                    <BushCanopyInstances stacks={stacks} {...commonSnowProps} />
                </EntityBlockPresenceGate>
                <EntityInstancesAssetBlock
                    assetName="BaleHey"
                    stacks={stacks}
                    name="BaleHey"
                    geometry={(gltf) => gltf.nodes.BaleHey.geometry}
                    material={(gltf) => gltf.nodes.BaleHey.material}
                    snow={snowPresets.hay}
                    snowLift={0.002}
                    {...commonSnowProps}
                />
                <EntityInstancesAssetBlock
                    assetName="StoneSmall"
                    stacks={stacks}
                    name="StoneSmall"
                    geometry={(gltf) => gltf.nodes.Stone_Small.geometry}
                    material={(gltf) => gltf.nodes.Stone_Small.material}
                    scale={[0.165, 0.165, 0.165]}
                    snow={snowPresets.stone}
                    snowLift={0.002}
                    {...commonSnowProps}
                />
                <EntityInstancesAssetBlock
                    assetName="StoneMedium"
                    stacks={stacks}
                    name="StoneMedium"
                    staticOpaqueCacheGroup="static-props"
                    geometry={(gltf) => gltf.nodes.Stone_Medium.geometry}
                    material={(gltf) => gltf.nodes.Stone_Medium.material}
                    scale={[0.236, 0.269, 0.205]}
                    snow={snowPresets.stone}
                    snowLift={0.002}
                    {...commonSnowProps}
                />
                <EntityInstancesAssetBlock
                    assetName="StoneLarge"
                    stacks={stacks}
                    name="StoneLarge"
                    geometry={(gltf) => gltf.nodes.Stone_Large.geometry}
                    material={(gltf) => gltf.nodes.Stone_Large.material}
                    scale={[0.263, 0.426, 0.291]}
                    snow={snowPresets.stone}
                    snowLift={0.002}
                    {...commonSnowProps}
                />
                <EntityInstancesAssetBlock
                    assetName="DesertStoneSmall"
                    stacks={stacks}
                    name="DesertStoneSmall"
                    geometry={(gltf) =>
                        gltf.nodes.DesertStoneSmall_Body.geometry
                    }
                    material={(gltf) =>
                        gltf.nodes.DesertStoneSmall_Body.material
                    }
                    scale={[0.165, 0.165, 0.165]}
                    renderRainWetOverlay
                    snow={snowPresets.stone}
                    snowLift={0.002}
                    {...commonSnowProps}
                />
                <EntityInstancesAssetBlock
                    assetName="DesertStoneSmall"
                    stacks={stacks}
                    name="DesertStoneSmall"
                    geometry={(gltf) =>
                        gltf.nodes.DesertStoneSmall_Crevices.geometry
                    }
                    material={(gltf) =>
                        gltf.nodes.DesertStoneSmall_Crevices.material
                    }
                    scale={[0.165, 0.165, 0.165]}
                    {...commonSnowProps}
                />
                <EntityInstancesAssetBlock
                    assetName="DesertStoneMedium"
                    stacks={stacks}
                    name="DesertStoneMedium"
                    geometry={(gltf) =>
                        gltf.nodes.DesertStoneMedium_Body.geometry
                    }
                    material={(gltf) =>
                        gltf.nodes.DesertStoneMedium_Body.material
                    }
                    scale={[0.236, 0.269, 0.205]}
                    renderRainWetOverlay
                    snow={snowPresets.stone}
                    snowLift={0.002}
                    {...commonSnowProps}
                />
                <EntityInstancesAssetBlock
                    assetName="DesertStoneMedium"
                    stacks={stacks}
                    name="DesertStoneMedium"
                    geometry={(gltf) =>
                        gltf.nodes.DesertStoneMedium_Crevices.geometry
                    }
                    material={(gltf) =>
                        gltf.nodes.DesertStoneMedium_Crevices.material
                    }
                    scale={[0.236, 0.269, 0.205]}
                    {...commonSnowProps}
                />
                <EntityInstancesAssetBlock
                    assetName="DesertStoneLarge"
                    stacks={stacks}
                    name="DesertStoneLarge"
                    geometry={(gltf) =>
                        gltf.nodes.DesertStoneLarge_Body.geometry
                    }
                    material={(gltf) =>
                        gltf.nodes.DesertStoneLarge_Body.material
                    }
                    scale={[0.263, 0.426, 0.291]}
                    renderRainWetOverlay
                    snow={snowPresets.stone}
                    snowLift={0.002}
                    {...commonSnowProps}
                />
                <EntityInstancesAssetBlock
                    assetName="DesertStoneLarge"
                    stacks={stacks}
                    name="DesertStoneLarge"
                    geometry={(gltf) =>
                        gltf.nodes.DesertStoneLarge_Crevices.geometry
                    }
                    material={(gltf) =>
                        gltf.nodes.DesertStoneLarge_Crevices.material
                    }
                    scale={[0.263, 0.426, 0.291]}
                    {...commonSnowProps}
                />
                <EntityInstancesAssetBlock
                    assetName="Stick"
                    stacks={stacks}
                    name="Stick"
                    geometry={(gltf) => gltf.nodes.Stick.geometry}
                    material={(gltf) => gltf.nodes.Stick.material}
                    scale={RAISED_BED_SUPPORT_SCALE}
                    snow={snowPresets.tool}
                    snowLift={0.002}
                    {...commonSnowProps}
                />
                <EntityInstancesAssetBlock
                    assetName="Seed"
                    stacks={stacks}
                    name="Seed"
                    geometry={(gltf) => gltf.nodes.Seed.geometry}
                    material={(gltf) => gltf.nodes.Seed.material}
                />
                <GardenInitialAssetBoundary>
                    <RaisedBedGeneratedPlantInstances
                        quality={qualityProfile}
                        stacks={stacks}
                    />
                </GardenInitialAssetBoundary>
                <GardenInitialAssetBoundary>
                    <AdditionalEntityInstances
                        stacks={stacks}
                        batchStaticMaterial
                        tier={qualityProfile.tier}
                        {...commonSnowProps}
                    />
                </GardenInitialAssetBoundary>
                {renderStaticProps && (
                    <StaticPropInstances
                        stacks={stacks}
                        weatherDisabled={weatherDisabled}
                    />
                )}
            </StaticRenderPacketBatchProvider>
        </EntityBlockInstanceIndexContext.Provider>
    );
    return (
        <SceneBlockDataBoundary>
            <TerrainVergeProvider stacks={stacks}>
                {content}
            </TerrainVergeProvider>
        </SceneBlockDataBoundary>
    );
}
