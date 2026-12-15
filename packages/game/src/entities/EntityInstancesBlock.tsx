import { useThree } from '@react-three/fiber';
import {
    cloneElement,
    isValidElement,
    memo,
    type ReactNode,
    useContext,
    useEffect,
    useId,
    useLayoutEffect,
    useMemo,
    useRef,
} from 'react';
import type { BufferGeometry, InstancedMesh, Material } from 'three';
import { getBlockEditingHighlightBlockId } from '../controls/pickupReleaseIntent';
import {
    type ActiveDragPreviewTarget,
    activeDragPreviewTargetMatches,
    createActiveDragPreviewTarget,
    getActiveDragPreviewTargetPositionOffset,
} from '../dragPreviewIdentity';
import { useGameFlags } from '../GameFlagsContext';
import { useRainWetOverlayVisible } from '../rain/RainWetOverlay';
import { registerCloudShadowAttenuationMaterialCandidate } from '../scene/cloudShadowAttenuation';
import { meshGeometryLayoutSignature } from '../scene/compiler/meshBuffers';
import {
    useStaticRenderPacketContributions,
    useStaticRenderPacketOwnerId,
    useStaticRenderPacketRegistry,
} from '../scene/compiler/StaticRenderPacketBatch';
import type {
    StaticRenderPacketContribution,
    StaticRenderPacketFallbackReason,
} from '../scene/compiler/staticRenderPackets';
import { supportsStaticPacketVisibility } from '../scene/compiler/staticRenderPacketVisibility';
import { useCompiledChunk } from '../scene/compiler/useCompiledChunk';
import { useStaticGardenMaterialNode } from '../scene/gardenMaterialNodes';
import {
    classifyGardenMaterial,
    getGardenMaterialSignature,
    useSharedGardenMaterial,
} from '../scene/gardenMaterials';
import {
    getGardenPacketMaterialSignature,
    useGardenPacketSource,
} from '../scene/gardenPacketMaterials';
import { useIdleBreathingBlockMaterial } from '../scene/IdleBreathingMotion';
import { createWeatherSurfaceMaterialWithInactiveShader } from '../scene/inactiveMaterialShader';
import type { ModelLodDebugMaterials } from '../scene/modelLod/modelLodDebug';
import { createModelLodFadeMaterial } from '../scene/modelLod/modelLodFade';
import {
    type InstancedModelLodFade,
    useInstancedModelLod,
} from '../scene/modelLod/useInstancedModelLod';
import { getRenderedModelLodLevel } from '../scene/modelLodGeometries';
import { useSceneBlockData } from '../scene/SceneBlockDataContext';
import { useSceneRenderRequest } from '../scene/SceneTime';
import {
    StaticOpaqueSceneCacheBoundary,
    type StaticOpaqueSceneCacheGroup,
} from '../scene/StaticOpaqueSceneCache';
import { isWebGpuRenderer } from '../scene/sceneRenderer';
import {
    useFrostSurfaceUniforms,
    useIntegratedWeatherSurfaceAvailable,
    useRainSurfacePuddleStrengthUniform,
    useRainSurfaceWetnessUniform,
    useSnowSurfaceIntegrationState,
} from '../scene/WeatherSurfaceUniformProvider';
import {
    countGeometryTriangles,
    createWeatherSurfaceGeometry,
    getWeatherSurfaceGeometryMetadata,
} from '../scene/weatherSurfaceGeometry';
import {
    getWeatherSurfacePluginVariantKey,
    resolveWeatherSurfacePluginMode,
    supportsIntegratedWeatherSurfaceMaterial,
} from '../scene/weatherSurfaceMaterial';
import {
    registerWeatherSurfaceRenderEntry,
    type WeatherSurfaceMode,
} from '../scene/weatherSurfaceRenderRegistry';
import { createNativeTerrainWeather } from '../scene/webgpu/nativeTerrainWeather';
import { createOpaquePreviewMaterial } from '../scene/webgpu/opaquePreviewMaterials';
import { StaticPacketPreviewContext } from '../scene/webgpu/staticPacketPreviewContext';
import { createSnowOverlayGeometry } from '../snow/createSnowOverlayGeometry';
import { localSnowCoverReaches } from '../snow/localSnowCover';
import {
    type SnowMaterialOptions,
    SnowOverlay,
    snowCoverColor,
    useSnowMaterial,
    useSnowOverlayVisible,
} from '../snow/SnowOverlay';
import { resolveSnowSettleAmountRange } from '../snow/snowShader';
import {
    LocalSnowCoverBoundary,
    useLocalSnowCoverCapsAny,
    useLocalSnowCoverChunkKeys,
    useLocalSnowCoverPresent,
    useLocalSnowCoverReach,
    useLocalSnowCoverReachesAny,
    useLocalSnowCoverUniforms,
} from '../snow/useLocalSnowCover';
import type { Block } from '../types/Block';
import type { Stack } from '../types/Stack';
import { type ActiveDragPreview, useGameState } from '../useGameState';
import { getStackHeight } from '../utils/getStackHeight';
import type {
    MeshInstanceChunk,
    MeshInstanceLocalTransform,
} from './chunkedMeshGeometry';
import {
    getIndexedEntityBlocks,
    useEntityBlockInstanceIndex,
} from './entityBlockInstanceIndex';
import { canMeshBlockMaterial, GreedyBlockMesh } from './GreedyBlockMesh';
import { blockPickupOutlineStyle } from './helpers/blockPickupOutlineStyle';
import { HoverOutline } from './helpers/HoverOutline';
import { QueuedPlacementDropAnimation } from './helpers/PlacementDropAnimation';
import {
    type ModelInstancePart,
    writeModelInstanceMatrices,
} from './modelInstanceParts';
import {
    addressPlacementAnimationChunks,
    createPlacementAnimationChunkCache,
    createPlacementDropAnimationRenderIdsSelector,
    localizePlacementDropAnimationChunks,
} from './placementAnimationChunks';
import {
    placementAnimationProfileNow,
    recordPlacementAnimationChunkRebuild,
    recordPlacementAnimationChunkUpdate,
    shouldRecordPlacementAnimationChunkRebuild,
} from './placementAnimationProfileMetrics';

const defaultLocalPosition: [number, number, number] = [0, 0, 0];
const defaultLocalRotation: [number, number, number] = [0, 0, 0];
const fallbackWeatherSurfaceBounds = {
    max: [0.5, 0.5, 0.5] as const,
    min: [-0.5, -0.5, -0.5] as const,
};

export type EntityInstancesBlockBaseProps = {
    stacks: Stack[] | undefined;
    name: string;
    renderSnow?: boolean;
    localPosition?: [number, number, number];
    localRotation?: [number, number, number];
    yOffset?: number;
    snowLift?: number;
    snowOverlayMinCoverage?: number;
    scale?: number | [number, number, number];
    geometry: BufferGeometry;
    snow?: SnowMaterialOptions;
    /**
     * The rain wet look, drawn by the weather-integrated material of a
     * `weatherSurface="base-ground"` block (saturation, gloss and the sky
     * sheen). No block draws a second wet copy of its mesh any more: the
     * instanced wet overlay was retired because it cost about 19k triangles
     * and 24 draws on a full farm in heavy rain for 0.1-0.2% of the pixels.
     * On other blocks the flag only registers the block as a weather surface.
     */
    renderRainWetOverlay?: boolean;
    renderStableChunksAsMergedGeometry?: boolean;
    /** Known immutable geometry/PBR sources may join heterogeneous stable packets. */
    batchStaticMaterial?: boolean;
    staticOpaqueCacheGroup?: StaticOpaqueSceneCacheGroup;
    weatherSurface?: 'base-ground';
    castShadow?: boolean;
    receiveShadow?: boolean;
    renderOrder?: number;
};

export type EntityInstancesBlockMaterialProps =
    | {
          material: Material | Material[];
          materialNode?: never;
      }
    | {
          material?: never;
          materialNode: ReactNode;
      };

export type EntityBlockInstance = {
    part?: ModelInstancePart;
    block: Block;
    blockIndex: number;
    id: string;
    pickupOutlineVisible: boolean;
    position: [number, number, number];
    rotation: number;
    stack: Stack;
    stackHeight: number;
};

function numbersEqual(left: number, right: number) {
    return Math.abs(left - right) <= 0.0001;
}

function tuplesEqual(
    left: [number, number, number],
    right: [number, number, number],
) {
    return (
        numbersEqual(left[0], right[0]) &&
        numbersEqual(left[1], right[1]) &&
        numbersEqual(left[2], right[2])
    );
}

function scalesEqual(
    left: EntityInstancesBlockBaseProps['scale'],
    right: EntityInstancesBlockBaseProps['scale'],
) {
    if (left === right) {
        return true;
    }
    if (Array.isArray(left) && Array.isArray(right)) {
        return tuplesEqual(left, right);
    }
    return false;
}

function entityBlockInstancesEqual(
    left: EntityBlockInstance[] | undefined,
    right: EntityBlockInstance[] | undefined,
) {
    if (left === right) {
        return true;
    }
    if (!left || !right || left.length !== right.length) {
        return false;
    }

    return left.every((leftInstance, index) => {
        const rightInstance = right[index];
        return (
            Boolean(rightInstance) &&
            leftInstance.block === rightInstance.block &&
            leftInstance.part === rightInstance.part &&
            leftInstance.blockIndex === rightInstance.blockIndex &&
            leftInstance.id === rightInstance.id &&
            leftInstance.pickupOutlineVisible ===
                rightInstance.pickupOutlineVisible &&
            tuplesEqual(leftInstance.position, rightInstance.position) &&
            numbersEqual(leftInstance.rotation, rightInstance.rotation) &&
            leftInstance.stack === rightInstance.stack &&
            numbersEqual(leftInstance.stackHeight, rightInstance.stackHeight)
        );
    });
}

function useStableEntityBlockInstances(
    instances: EntityBlockInstance[] | undefined,
) {
    const previous = useRef<EntityBlockInstance[] | undefined>(undefined);
    if (entityBlockInstancesEqual(previous.current, instances))
        return previous.current;
    const oldById = new Map<string, EntityBlockInstance[]>();
    for (const instance of previous.current ?? []) {
        const group = oldById.get(instance.id);
        if (group) group.push(instance);
        else oldById.set(instance.id, [instance]);
    }
    const occurrence = new Map<string, number>();
    previous.current = instances?.map((instance) => {
        const index = occurrence.get(instance.id) ?? 0;
        occurrence.set(instance.id, index + 1);
        const old = oldById.get(instance.id)?.[index];
        return old && entityBlockInstancesEqual([old], [instance])
            ? old
            : instance;
    });
    return previous.current;
}

function useStableTuple(tuple: [number, number, number]) {
    const previous = useRef(tuple);

    if (!tuplesEqual(previous.current, tuple)) {
        previous.current = tuple;
    }

    return previous.current;
}

function useStableScale(scale: EntityInstancesBlockBaseProps['scale']) {
    const previous = useRef(scale);

    if (!scalesEqual(previous.current, scale)) {
        previous.current = scale;
    }

    return previous.current;
}

function cloneMaterialNode(materialNode: ReactNode) {
    return isValidElement(materialNode)
        ? cloneElement(materialNode)
        : materialNode;
}

function blockNameMatches(
    blockName: string,
    name: string | undefined,
    names: readonly string[] | undefined,
) {
    return blockName === name || (names?.includes(blockName) ?? false);
}

function activeDragTargetKey(target: ActiveDragPreviewTarget) {
    return `${target.stackPosition.x}|${target.stackPosition.z}|${target.blockId}|${target.blockIndex}`;
}

function activeDragTargetTouchesBlockNames(
    target: ActiveDragPreviewTarget | null | undefined,
    blockNameByActiveDragTargetKey: ReadonlyMap<string, string>,
    name: string | undefined,
    names: readonly string[] | undefined,
) {
    if (!target) {
        return false;
    }

    const blockName = blockNameByActiveDragTargetKey.get(
        activeDragTargetKey(target),
    );

    return blockName ? blockNameMatches(blockName, name, names) : false;
}

/** Whether a drag carries a block of one of the given names. */
export function activeDragPreviewTouchesBlockNames(
    preview: ActiveDragPreview | null,
    blockNameByActiveDragTargetKey: ReadonlyMap<string, string>,
    name: string | undefined,
    names: readonly string[] | undefined,
) {
    if (!preview) {
        return false;
    }

    return (
        activeDragTargetTouchesBlockNames(
            preview.source,
            blockNameByActiveDragTargetKey,
            name,
            names,
        ) ||
        preview.targets.some((target) =>
            activeDragTargetTouchesBlockNames(
                target,
                blockNameByActiveDragTargetKey,
                name,
                names,
            ),
        )
    );
}

export function useEntityBlockInstances({
    name,
    names,
    stacks,
    yOffset,
}: {
    name?: string;
    names?: readonly string[];
    stacks: Stack[] | undefined;
    yOffset?: number;
}) {
    const blockData = useSceneBlockData();
    const entityBlockInstanceIndex = useEntityBlockInstanceIndex(stacks);
    const { blockNameByActiveDragTargetKey } = entityBlockInstanceIndex;
    const activeDragPreview = useGameState((state) =>
        activeDragPreviewTouchesBlockNames(
            state.activeDragPreview,
            blockNameByActiveDragTargetKey,
            name,
            names,
        )
            ? state.activeDragPreview
            : null,
    );
    const stationaryPickupOutlineTarget = useGameState((state) =>
        activeDragTargetTouchesBlockNames(
            state.stationaryPickupOutlineTarget,
            blockNameByActiveDragTargetKey,
            name,
            names,
        )
            ? state.stationaryPickupOutlineTarget
            : null,
    );
    // The block the options pop-up, remove dialog or Expand is about keeps
    // its outline (D19); only the component that draws its name subscribes.
    const editingBlockId = useGameState((state) => {
        const editingBlockId = getBlockEditingHighlightBlockId(
            state.blockEditing,
        );
        return editingBlockId &&
            state.blockEditing &&
            blockNameMatches(state.blockEditing.blockName, name, names)
            ? editingBlockId
            : null;
    });

    const indexedBlocks = getIndexedEntityBlocks(
        entityBlockInstanceIndex,
        name,
        names,
    );
    const hasStacks = Boolean(stacks);
    const instances = useMemo(
        () =>
            hasStacks
                ? indexedBlocks.map(
                      ({ block, blockIndex, stack }): EntityBlockInstance => {
                          const stackHeight = getStackHeight(
                              blockData,
                              stack,
                              block,
                          );
                          const target = createActiveDragPreviewTarget({
                              blockId: block.id,
                              blockIndex,
                              stackPosition: stack.position,
                          });
                          const dragPreviewOffset =
                              getActiveDragPreviewTargetPositionOffset(
                                  target,
                                  activeDragPreview,
                              );
                          const stationaryPickupOutlineVisible =
                              activeDragPreviewTargetMatches(
                                  stationaryPickupOutlineTarget,
                                  target,
                              );

                          return {
                              block,
                              blockIndex,
                              id: `${stack.position.x}|${stack.position.z}|${block.id}|${blockIndex}`,
                              pickupOutlineVisible:
                                  Boolean(dragPreviewOffset) ||
                                  stationaryPickupOutlineVisible ||
                                  block.id === editingBlockId,
                              position: [
                                  stack.position.x +
                                      (dragPreviewOffset?.x ?? 0),
                                  stackHeight +
                                      (yOffset ?? 0) +
                                      (dragPreviewOffset?.y ?? 0),
                                  stack.position.z +
                                      (dragPreviewOffset?.z ?? 0),
                              ],
                              rotation: block.rotation || 0,
                              stack,
                              stackHeight,
                          };
                      },
                  )
                : undefined,
        [
            hasStacks,
            indexedBlocks,
            blockData,
            activeDragPreview,
            stationaryPickupOutlineTarget,
            editingBlockId,
            yOffset,
        ],
    );

    return useStableEntityBlockInstances(instances);
}

export function EntityInstancesBlock(
    props: EntityInstancesBlockBaseProps & EntityInstancesBlockMaterialProps,
) {
    const {
        stacks,
        name,
        renderSnow = true,
        localPosition,
        localRotation,
        yOffset,
        snowLift = 0.003,
        snowOverlayMinCoverage,
        scale,
        geometry,
        snow,
        renderRainWetOverlay = false,
        renderStableChunksAsMergedGeometry,
        batchStaticMaterial,
        staticOpaqueCacheGroup,
        weatherSurface,
        castShadow = true,
        receiveShadow = true,
        renderOrder,
    } = props;
    const blockInstances = useEntityBlockInstances({
        name,
        stacks,
        yOffset,
    });
    // Living blocks (pine, tulip) breathe about each instance in the shader.
    // Their snow does not, so a batch with a cap of local snow (the magic
    // snow block) holds still, as all of them do under weather snow.
    const localSnowLoaded = useLocalSnowCoverCapsAny(
        blockInstances ?? noBlockInstances,
    );
    const material = useIdleBreathingBlockMaterial(
        name,
        geometry,
        'material' in props ? props.material : undefined,
        !localSnowLoaded,
    );

    const commonProps = {
        castShadow,
        geometry,
        instanceKey: name,
        instances: blockInstances,
        localPosition,
        localRotation,
        receiveShadow,
        renderOrder,
        renderRainWetOverlay,
        renderStableChunksAsMergedGeometry,
        batchStaticMaterial,
        renderSnow,
        scale,
        snow,
        snowLift,
        snowOverlayMinCoverage,
        staticOpaqueCacheGroup,
        weatherSurface,
    };

    if (material !== undefined) {
        return <EntityInstancesGeometry {...commonProps} material={material} />;
    }

    return (
        <EntityInstancesGeometry
            {...commonProps}
            materialNode={props.materialNode}
        />
    );
}

type EntityInstancesGeometryProps = Omit<
    EntityInstancesBlockBaseProps,
    'name' | 'stacks' | 'yOffset'
> &
    EntityInstancesBlockMaterialProps & {
        instanceKey: string;
        instances: EntityBlockInstance[] | undefined;
    };

type IntegratedStableWeather = {
    geometry: BufferGeometry;
    /** The material draws snow: the weather's, the local cover, or both. */
    integratesSnow: boolean;
    material: Material;
    pluginVariantKey: string;
};

export function EntityInstancesGeometry(props: EntityInstancesGeometryProps) {
    const flags = useGameFlags();
    const integratedSurfaceAvailable = useIntegratedWeatherSurfaceAvailable();
    const weatherSurfaceMode: WeatherSurfaceMode =
        flags.enableIntegratedWeatherSurfacesFlag === false ||
        !integratedSurfaceAvailable
            ? 'legacy'
            : 'integrated';
    const material = 'material' in props ? props.material : undefined;
    const integrationEligible =
        weatherSurfaceMode === 'integrated' &&
        props.weatherSurface === 'base-ground' &&
        props.snow !== undefined &&
        !Array.isArray(material) &&
        material !== undefined &&
        supportsIntegratedWeatherSurfaceMaterial(material);

    if (integrationEligible) {
        return (
            <IntegratedWeatherEntityInstancesGeometry
                {...props}
                sourceMaterial={material}
                weatherSurfaceMode={weatherSurfaceMode}
            />
        );
    }

    return (
        <EntityInstancesGeometryRenderer
            {...props}
            weatherSurfaceMode={weatherSurfaceMode}
        />
    );
}

function IntegratedWeatherEntityInstancesGeometry({
    sourceMaterial,
    ...props
}: {
    sourceMaterial: Parameters<
        typeof createWeatherSurfaceMaterialWithInactiveShader
    >[0];
    weatherSurfaceMode: WeatherSurfaceMode;
} & EntityInstancesGeometryProps) {
    const {
        geometry,
        renderRainWetOverlay = false,
        renderSnow = true,
        snow,
        snowLift = 0.003,
        snowOverlayMinCoverage,
    } = props;
    const native = useThree((state) => isWebGpuRenderer(state.renderer));
    const wetnessUniform = useRainSurfaceWetnessUniform({
        drySpeed: 1.8,
        intensityMultiplier: 1,
        wetSpeed: 5,
    });
    const frostUniforms = useFrostSurfaceUniforms();
    const frostActive = useGameState((state) => state.frostIntensity > 0);
    const puddleStrengthUniform = useRainSurfacePuddleStrengthUniform();
    const rainWetVisible = useRainWetOverlayVisible();
    const rainSurfaceActive = renderRainWetOverlay && rainWetVisible;
    const snowOverlayVisible = useSnowOverlayVisible({
        coverageMultiplier: snow?.coverageMultiplier,
        minCoverage: snowOverlayMinCoverage,
        overrideSnow: snow?.overrideSnow,
    });
    const snowSurfaceActive = Boolean(snow && renderSnow && snowOverlayVisible);
    const snowNoiseInfluence = snow?.noiseInfluence ?? 0.15;
    const { amountUniform: snowAmountUniform, ready: snowIntegrationReady } =
        useSnowSurfaceIntegrationState({
            coverageMultiplier: snow?.coverageMultiplier ?? 1,
            noiseInfluence: snowNoiseInfluence,
            overrideSnow: snow?.overrideSnow,
        });
    const integratesWeatherSnow = snowSurfaceActive && snowIntegrationReady;
    // Local snow cover (the magic snow block) is drawn by this material
    // whatever the weather: thick over its patch and a dusting that fades
    // out per pixel past it, which an overlay cannot draw on flat ground.
    const localSnowCoverUniforms = useLocalSnowCoverUniforms();
    const localSnowCoverPresent = useLocalSnowCoverPresent();
    // Weather snow too, from the first dusting the quality tier draws: while
    // it is sparse this material draws it as the dusting the overlay would,
    // then as full cover. The ground takes no overlay shells, and its tiles
    // merge into larger faces (greedyBlockGeometry.ts).
    const integratesSnow =
        snowSurfaceActive ||
        Boolean(snow && renderSnow && localSnowCoverPresent);
    const integratesRain = rainSurfaceActive || frostActive;
    const hasIntegratedWeather = integratesRain || integratesSnow;
    const pluginVariantKey = hasIntegratedWeather
        ? getWeatherSurfacePluginVariantKey(
              resolveWeatherSurfacePluginMode({
                  rainEnabled: integratesRain,
                  snowEnabled: integratesSnow,
              }),
          )
        : undefined;
    const rainBounds = useMemo(() => {
        if (!geometry.boundingBox) {
            geometry.computeBoundingBox();
        }
        const bounds = geometry.boundingBox;
        if (!bounds) {
            return fallbackWeatherSurfaceBounds;
        }
        return {
            max: [bounds.max.x, bounds.max.y, bounds.max.z] as const,
            min: [bounds.min.x, bounds.min.y, bounds.min.z] as const,
        };
    }, [geometry]);
    const preparedGeometry = useMemo(
        () =>
            integratesSnow
                ? createWeatherSurfaceGeometry(geometry, {
                      includeSnowSkirts: true,
                  })
                : geometry,
        [geometry, integratesSnow],
    );
    const integratedMaterial = useMemo(() => {
        if (!hasIntegratedWeather) return undefined;
        const createMaterial = native
            ? createNativeTerrainWeather
            : createWeatherSurfaceMaterialWithInactiveShader;
        return createMaterial(sourceMaterial, {
            frost: frostUniforms,
            rain: {
                bounds: rainBounds,
                darkness: 1,
                enabled: integratesRain,
                glossiness: 0.7,
                puddleStrengthUniform,
                topSurfaceBias: 1.8,
                wetnessUniform: renderRainWetOverlay
                    ? wetnessUniform
                    : { value: 0 },
            },
            snow: {
                // Below the tier's snow threshold the surface shows no
                // weather snow, so the material is given none to dust with.
                amountUniform: snowSurfaceActive
                    ? snowAmountUniform
                    : noWeatherSnowAmountUniform,
                color: snow?.color ?? snowCoverColor,
                enabled: integratesSnow,
                lift: snowLift,
                localCover: {
                    multiplier: snow?.coverageMultiplier ?? 1,
                    uniforms: localSnowCoverUniforms,
                },
                maxThickness: snow?.maxThickness ?? 0.18,
                noiseInfluence: snowNoiseInfluence,
                noiseScale: snow?.noiseScale ?? 2.5,
                slopeExponent: snow?.slopeExponent ?? 2.4,
                settleRange: snow?.settleCm
                    ? resolveSnowSettleAmountRange(
                          snow.settleCm,
                          snow.coverageMultiplier ?? 1,
                      )
                    : undefined,
                weather: integratesWeatherSnow,
            },
        });
    }, [
        frostUniforms,
        hasIntegratedWeather,
        puddleStrengthUniform,
        rainBounds,
        renderRainWetOverlay,
        integratesRain,
        integratesSnow,
        integratesWeatherSnow,
        localSnowCoverUniforms,
        native,
        snow,
        snowAmountUniform,
        snowLift,
        snowNoiseInfluence,
        snowSurfaceActive,
        sourceMaterial,
        wetnessUniform,
    ]);
    const dryMaterial = useMemo(() => {
        if (!native) return undefined;
        const resolved = createOpaquePreviewMaterial(sourceMaterial);
        return resolved === sourceMaterial ? undefined : resolved;
    }, [native, sourceMaterial]);
    useEffect(() => () => dryMaterial?.dispose(), [dryMaterial]);

    const integratedStableWeather = useMemo(
        () =>
            integratedMaterial && pluginVariantKey
                ? {
                      geometry: preparedGeometry,
                      integratesSnow,
                      material: integratedMaterial,
                      pluginVariantKey,
                  }
                : undefined,
        [
            integratedMaterial,
            integratesSnow,
            pluginVariantKey,
            preparedGeometry,
        ],
    );

    useLayoutEffect(() => {
        if (!integratedMaterial) {
            return;
        }
        return registerCloudShadowAttenuationMaterialCandidate(
            integratedMaterial,
        );
    }, [integratedMaterial]);
    useEffect(() => {
        if (!integratedMaterial) {
            return;
        }
        return () => integratedMaterial.dispose();
    }, [integratedMaterial]);

    return (
        <EntityInstancesGeometryRenderer
            {...props}
            material={dryMaterial ?? sourceMaterial}
            materialNode={undefined}
            integratedStableWeather={integratedStableWeather}
            weatherIntegrated
        />
    );
}

function EntityInstancesGeometryRenderer(
    props: EntityInstancesGeometryProps & {
        integratedStableWeather?: IntegratedStableWeather;
        /** Weather-integrated surfaces retain their original material lifetime. */
        weatherIntegrated?: boolean;
        weatherSurfaceMode: WeatherSurfaceMode;
    },
) {
    const {
        instanceKey,
        instances: incomingInstances,
        renderSnow = true,
        localPosition,
        localRotation,
        scale,
        geometry,
        snow,
        snowLift = 0.003,
        snowOverlayMinCoverage,
        renderRainWetOverlay = false,
        renderStableChunksAsMergedGeometry = false,
        batchStaticMaterial = false,
        staticOpaqueCacheGroup,
        integratedStableWeather,
        weatherIntegrated = false,
        weatherSurfaceMode,
        castShadow = true,
        receiveShadow = true,
        renderOrder,
    } = props;
    const instances = useStableEntityBlockInstances(incomingInstances);
    const stableLocalPosition = useStableTuple(
        localPosition ?? defaultLocalPosition,
    );
    const stableLocalRotation = useStableTuple(
        localRotation ?? defaultLocalRotation,
    );
    const stableScale = useStableScale(scale);
    const localTransform = useMemo(
        () => ({
            position: stableLocalPosition,
            rotation: stableLocalRotation,
        }),
        [stableLocalPosition, stableLocalRotation],
    );
    const previousAddressedChunks = useRef<
        | ReturnType<
              typeof addressPlacementAnimationChunks<EntityBlockInstance>
          >
        | undefined
    >(undefined);
    const addressedChunks = useMemo(
        () =>
            addressPlacementAnimationChunks(
                instances ?? [],
                previousAddressedChunks.current,
            ),
        [instances],
    );
    useLayoutEffect(() => {
        previousAddressedChunks.current = addressedChunks;
    }, [addressedChunks]);
    const selectAnimatedRenderIds = useMemo(
        () =>
            createPlacementDropAnimationRenderIdsSelector([
                ...addressedChunks.addressByBlockId.keys(),
            ]),
        [addressedChunks.addressByBlockId],
    );
    const animatedRenderIds = useGameState(selectAnimatedRenderIds);
    const placementAnimationChunkCache = useMemo(
        () => createPlacementAnimationChunkCache<EntityBlockInstance>(),
        [],
    );
    useLayoutEffect(() => {
        const liveChunks = new Map(
            addressedChunks.chunks.map((chunk) => [chunk.key, chunk]),
        );
        for (const [key, cached] of placementAnimationChunkCache) {
            if (liveChunks.get(key) !== cached.sourceChunk)
                placementAnimationChunkCache.delete(key);
        }
    }, [addressedChunks, placementAnimationChunkCache]);
    const localizedChunks = useMemo(
        () =>
            localizePlacementDropAnimationChunks(
                addressedChunks,
                animatedRenderIds,
                placementAnimationChunkCache,
            ),
        [addressedChunks, animatedRenderIds, placementAnimationChunkCache],
    );
    const {
        animatedInstances,
        chunks: stableChunks,
        placementSignatureByChunkKey,
    } = localizedChunks;
    const previousPlacementProjection = useRef<
        | {
              addressedChunks: typeof addressedChunks;
              placementSignatureByChunkKey: ReadonlyMap<string, string>;
          }
        | undefined
    >(undefined);

    useEffect(() => {
        const previousProjection = previousPlacementProjection.current;
        previousPlacementProjection.current = {
            addressedChunks,
            placementSignatureByChunkKey,
        };
        if (
            !previousProjection ||
            previousProjection.addressedChunks !== addressedChunks
        ) {
            return;
        }

        const candidateChunkKeys = new Set([
            ...previousProjection.placementSignatureByChunkKey.keys(),
            ...placementSignatureByChunkKey.keys(),
        ]);
        let touchedChunkCount = 0;
        for (const chunkKey of candidateChunkKeys) {
            if (
                previousProjection.placementSignatureByChunkKey.get(
                    chunkKey,
                ) !== placementSignatureByChunkKey.get(chunkKey)
            ) {
                touchedChunkCount += 1;
            }
        }
        if (touchedChunkCount > 0) {
            recordPlacementAnimationChunkUpdate({ touchedChunkCount });
        }
    }, [addressedChunks, placementSignatureByChunkKey]);

    const material = 'material' in props ? props.material : undefined;
    const materialNode =
        'materialNode' in props ? props.materialNode : undefined;
    const packetRegistry = useStaticRenderPacketRegistry();
    const concreteMaterialNode = useStaticGardenMaterialNode(
        materialNode,
        Boolean(packetRegistry) &&
            !renderStableChunksAsMergedGeometry &&
            (batchStaticMaterial || staticOpaqueCacheGroup !== undefined) &&
            material === undefined &&
            integratedStableWeather === undefined,
    );
    const stableMaterial =
        integratedStableWeather?.material ?? material ?? concreteMaterialNode;
    const stableGeometry = integratedStableWeather?.geometry ?? geometry;
    const snowOverlayVisible = useSnowOverlayVisible({
        coverageMultiplier: snow?.coverageMultiplier,
        minCoverage: snowOverlayMinCoverage,
        overrideSnow: snow?.overrideSnow,
    });
    const activeSnowOverlay = Boolean(snow) && renderSnow && snowOverlayVisible;
    // Local snow cover (the magic snow block) draws the same shell on what
    // stands within its reach, whatever the weather.
    const localSnowOverlay =
        useLocalSnowCoverReachesAny(instances ?? noBlockInstances) &&
        Boolean(snow) &&
        renderSnow;
    const { draws: lod, debugMaterials } = useInstancedModelLod(
        stableGeometry,
        stableChunks,
        stableMaterial,
        localTransform,
        stableScale,
        {
            castShadow,
            enabled:
                stableChunks.length > 0 &&
                !renderStableChunksAsMergedGeometry &&
                !weatherIntegrated &&
                staticOpaqueCacheGroup !== 'base-terrain',
            // The snow shell follows the authored triangles. Simplifying just its
            // base lets the shell show through solid faces and across openings.
            keepAuthoredGeometry: activeSnowOverlay || localSnowOverlay,
        },
    );
    // Whether the stable material draws snow: the weather's, the local cover
    // (the magic snow block), or both. While it draws none, the overlays
    // below do.
    const integratesLocalSnowCover =
        integratedStableWeather?.integratesSnow === true;
    const blockSurface =
        renderStableChunksAsMergedGeometry &&
        staticOpaqueCacheGroup === 'base-terrain' &&
        canMeshBlockMaterial(stableMaterial) &&
        supportsStaticPacketVisibility(stableGeometry)
            ? instanceKey.startsWith('TerrainRim:')
                ? 'rim'
                : 'solid'
            : undefined;
    // Snow the material draws lifts the surface. Weather snow lifts a face
    // evenly, so its tiles still merge. The local cover (the magic snow
    // block) is deeper toward its patch, so the chunks it reaches keep the
    // tiles they were authored with.
    const localSnowCoverChunkKeys = useLocalSnowCoverChunkKeys(
        integratesLocalSnowCover && blockSurface
            ? stableChunks
            : noBlockInstanceChunks,
    );
    const chunkBlockSurface = (chunkKey: string) =>
        localSnowCoverChunkKeys.has(chunkKey) ? undefined : blockSurface;
    const stableMaterialNode =
        integratedStableWeather || concreteMaterialNode
            ? undefined
            : materialNode;
    const staticOpaqueCacheContentKey = useMemo(
        () => ({
            castShadow,
            localSnowCoverChunkKeys,
            localTransform,
            placementSignatureByChunkKey,
            receiveShadow,
            renderOrder,
            renderStableChunksAsMergedGeometry,
            stableDraws: lod.stable,
            stableGeometry,
            stableMaterial,
            stableMaterialNode,
            stableScale,
        }),
        [
            castShadow,
            localSnowCoverChunkKeys,
            localTransform,
            placementSignatureByChunkKey,
            receiveShadow,
            renderOrder,
            renderStableChunksAsMergedGeometry,
            lod.stable,
            stableGeometry,
            stableMaterial,
            stableMaterialNode,
            stableScale,
        ],
    );
    const packetOwnerId = useStaticRenderPacketOwnerId();
    const stableMaterialClass = classifyGardenMaterial(stableMaterial);
    const stockGeometrySupported =
        supportsStaticPacketVisibility(stableGeometry);
    // Stable instances exclude active drop animation. Known stock
    // materials batch newly admitted props. Existing merged sources retain
    // their original material, weather, and JSX presentation ownership.
    const stockCompatible =
        !instances?.[0]?.part &&
        !renderStableChunksAsMergedGeometry &&
        (batchStaticMaterial || staticOpaqueCacheGroup !== undefined) &&
        stockGeometrySupported &&
        Boolean(
            stableMaterial &&
                !Array.isArray(stableMaterial) &&
                getGardenPacketMaterialSignature(stableMaterial) !== undefined,
        );
    const packetRequested =
        renderStableChunksAsMergedGeometry || stockCompatible;
    let packetFallbackReason: StaticRenderPacketFallbackReason | undefined;
    if (packetRegistry && packetRequested) {
        // A chunk under local cover keeps its tiles but still shares its
        // packet; only a source whose material allows no merged surface
        // draws its own chunks.
        if (
            renderStableChunksAsMergedGeometry &&
            weatherIntegrated &&
            !blockSurface
        )
            packetFallbackReason = 'weather-integrated';
        else if (
            stableMaterialNode !== undefined &&
            stableMaterialNode !== null
        )
            packetFallbackReason = 'material-node';
        else if (!stableMaterialClass.batchable)
            packetFallbackReason = stableMaterialClass.reason;
    }
    const packetEnabled =
        Boolean(packetRegistry) && packetRequested && !packetFallbackReason;
    const packetFamily = stableMaterialClass.batchable
        ? stableMaterialClass.family
        : undefined;
    const originalVisibilityMode = renderStableChunksAsMergedGeometry
        ? 'compiled'
        : 'instanced';
    // Before stock admission, plain merged sources with equal materials
    // already shared a packet. Preserve that original culling group; weather
    // and JSX-node merged sources previously compiled on their own.
    const originalPacketGroup =
        renderStableChunksAsMergedGeometry &&
        integratedStableWeather === undefined &&
        materialNode == null &&
        stableMaterial &&
        !Array.isArray(stableMaterial) &&
        stableMaterialClass.batchable
            ? `${getGardenMaterialSignature(stableMaterial) ?? stableMaterial.uuid}|${meshGeometryLayoutSignature(stableGeometry)}`
            : undefined;
    const stockPacketSource = useGardenPacketSource(
        stableGeometry,
        stableMaterial,
        packetEnabled &&
            !renderStableChunksAsMergedGeometry &&
            stockGeometrySupported,
    );
    const sharedPacketMaterial = useSharedGardenMaterial(
        stableMaterial,
        packetEnabled && !stockPacketSource.stock && !integratedStableWeather,
    );
    const preparedPacketMaterial = stockPacketSource.stock
        ? stockPacketSource.material
        : sharedPacketMaterial;
    const packetMaterial =
        packetEnabled &&
        preparedPacketMaterial &&
        !Array.isArray(preparedPacketMaterial)
            ? preparedPacketMaterial
            : undefined;
    const packetContributionCache = useRef(
        new Map<string, StaticRenderPacketContribution>(),
    );
    const packetContributions = useMemo(() => {
        if (!packetMaterial || !packetFamily) return undefined;
        const previous = packetContributionCache.current;
        const next = new Map<string, StaticRenderPacketContribution>();
        const contributions = lod.stable.map(
            ({ chunk, geometry: drawGeometry, key }) => {
                const packetGeometry =
                    drawGeometry === stableGeometry
                        ? stockPacketSource.geometry
                        : drawGeometry;
                // Whole chunks at any level still join material-compatible props.
                // A chunk split by LOD must keep a native batch per geometry.
                const preserveInstancing =
                    stockPacketSource.stock && key !== chunk.key;
                const stableLayoutSignature =
                    meshGeometryLayoutSignature(packetGeometry);
                const placementSignature =
                    placementSignatureByChunkKey.get(chunk.key) ?? '';
                const surface = localSnowCoverChunkKeys.has(chunk.key)
                    ? undefined
                    : blockSurface;
                const old = previous.get(key);
                const contribution: StaticRenderPacketContribution =
                    old &&
                    old.instances === chunk.instances &&
                    old.blockSurface === surface &&
                    old.geometry === packetGeometry &&
                    old.material === packetMaterial &&
                    old.fallbackGeometry === drawGeometry &&
                    old.fallbackMaterial === stableMaterial &&
                    old.localTransform === localTransform &&
                    old.scale === stableScale &&
                    old.castShadow === castShadow &&
                    old.receiveShadow === receiveShadow &&
                    old.renderOrder === renderOrder &&
                    old.cacheGroup === staticOpaqueCacheGroup &&
                    old.layoutSignature === stableLayoutSignature &&
                    old.family === packetFamily &&
                    old.originalVisibilityMode === originalVisibilityMode &&
                    old.originalVisibilityGroup === originalPacketGroup &&
                    old.sourceBoundsCulling === stockPacketSource.stock &&
                    old.preserveInstancing === preserveInstancing &&
                    old.placementSignature === placementSignature
                        ? old
                        : {
                              blockSurface: surface,
                              cacheGroup: staticOpaqueCacheGroup,
                              castShadow,
                              chunkKey: chunk.key,
                              family: packetFamily,
                              fallbackGeometry: drawGeometry,
                              fallbackMaterial:
                                  stableMaterial &&
                                  !Array.isArray(stableMaterial)
                                      ? stableMaterial
                                      : undefined,
                              geometry: packetGeometry,
                              id: `${packetOwnerId}:${instanceKey}:${key}`,
                              instances: chunk.instances,
                              layoutSignature: stableLayoutSignature,
                              localTransform,
                              material: packetMaterial,
                              originalVisibilityMode,
                              originalVisibilityGroup: originalPacketGroup,
                              sourceBoundsCulling: stockPacketSource.stock,
                              preserveInstancing,
                              placementSignature,
                              receiveShadow,
                              renderOrder,
                              scale: stableScale,
                              triangleCount:
                                  countGeometryTriangles(drawGeometry),
                          };
                next.set(key, contribution);
                return contribution;
            },
        );
        packetContributionCache.current = next;
        return contributions;
    }, [
        castShadow,
        instanceKey,
        blockSurface,
        localSnowCoverChunkKeys,
        localTransform,
        originalPacketGroup,
        originalVisibilityMode,
        packetFamily,
        stockPacketSource.geometry,
        packetMaterial,
        packetOwnerId,
        placementSignatureByChunkKey,
        receiveShadow,
        renderOrder,
        lod.stable,
        stockPacketSource.stock,
        stableGeometry,
        stableMaterial,
        stableScale,
        staticOpaqueCacheGroup,
    ]);
    useStaticRenderPacketContributions(
        packetOwnerId,
        packetContributions,
        packetFallbackReason,
    );
    const weatherRegistryId = useId();
    const snowOverlayTriangleCount = useMemo(() => {
        if (!activeSnowOverlay) {
            return 0;
        }
        if (integratesLocalSnowCover && integratedStableWeather) {
            const metadata = getWeatherSurfaceGeometryMetadata(
                integratedStableWeather.geometry,
            );
            if (!metadata?.includesSnowSkirts) {
                throw new Error(
                    'Integrated snow surface is missing its prepared boundary skirts.',
                );
            }
            return metadata.preparedTriangleCount;
        }
        return countGeometryTriangles(createSnowOverlayGeometry(geometry));
    }, [
        activeSnowOverlay,
        geometry,
        integratedStableWeather,
        integratesLocalSnowCover,
    ]);
    const stableInstanceCount = useMemo(
        () =>
            stableChunks.reduce(
                (total, chunk) => total + chunk.instances.length,
                0,
            ),
        [stableChunks],
    );
    const cacheCounts = useMemo(() => {
        let instances = 0;
        let triangles = 0;
        for (const draw of lod.stable) {
            instances += draw.chunk.instances.length;
            triangles +=
                draw.chunk.instances.length *
                countGeometryTriangles(draw.geometry);
        }
        return { instances, triangles };
    }, [lod.stable]);
    const stableSnowOverlaySubmissionCount = activeSnowOverlay
        ? stableChunks.length
        : 0;
    const stableSnowOverlayTriangleCount = activeSnowOverlay
        ? stableInstanceCount * snowOverlayTriangleCount
        : 0;
    // Only snow still has an overlay mesh: rain wets base-ground through the
    // integrated material and draws no copy, so it neither avoids nor falls
    // back to an overlay.
    const animatedOverlaySubmissionCount = activeSnowOverlay
        ? animatedInstances.length
        : 0;
    const animatedOverlayTriangleCount = activeSnowOverlay
        ? animatedInstances.length * snowOverlayTriangleCount
        : 0;
    const hasWeatherSurface =
        renderRainWetOverlay || Boolean(snow && renderSnow);

    useEffect(() => {
        if (!hasWeatherSurface) {
            return;
        }

        const integrated = integratedStableWeather !== undefined;
        const avoidedOverlaySubmissionCount = integratesLocalSnowCover
            ? stableSnowOverlaySubmissionCount
            : 0;
        const avoidedOverlayTriangleCount = integratesLocalSnowCover
            ? stableSnowOverlayTriangleCount
            : 0;
        const fallbackStableOverlaySubmissionCount = integratesLocalSnowCover
            ? 0
            : stableSnowOverlaySubmissionCount;
        const fallbackStableOverlayTriangleCount = integratesLocalSnowCover
            ? 0
            : stableSnowOverlayTriangleCount;
        return registerWeatherSurfaceRenderEntry(
            `${weatherRegistryId}:${instanceKey}`,
            {
                avoidedOverlaySubmissionCount,
                avoidedOverlayTriangleCount,
                fallbackOverlaySubmissionCount:
                    animatedOverlaySubmissionCount +
                    fallbackStableOverlaySubmissionCount,
                fallbackOverlayTriangleCount:
                    animatedOverlayTriangleCount +
                    fallbackStableOverlayTriangleCount,
                integratedInstanceCount: integrated ? stableInstanceCount : 0,
                integratedMaterialCount: integrated ? 1 : 0,
                mode: weatherSurfaceMode,
                pluginVariantKeys: integrated
                    ? [integratedStableWeather.pluginVariantKey]
                    : [],
            },
        );
    }, [
        animatedOverlaySubmissionCount,
        animatedOverlayTriangleCount,
        hasWeatherSurface,
        instanceKey,
        integratedStableWeather,
        integratesLocalSnowCover,
        stableInstanceCount,
        stableSnowOverlaySubmissionCount,
        stableSnowOverlayTriangleCount,
        weatherRegistryId,
        weatherSurfaceMode,
    ]);

    if (!instances?.length) {
        return null;
    }

    const renderAnimatedInstances = (suffix: string) =>
        animatedInstances.map(({ instance: data, renderId, partIndex }) => (
            <QueuedPlacementDropAnimation
                key={`block-${instanceKey}-${suffix}-placement:${renderId}:${partIndex}`}
                animationRenderId={renderId}
                block={data.block}
                particlePosition={[
                    data.position[0],
                    data.stackHeight,
                    data.position[2],
                ]}
                position={data.position}
            >
                <group rotation={[0, data.rotation * (Math.PI / 2), 0]}>
                    <mesh
                        geometry={geometry}
                        material={material}
                        position={
                            data.part?.position ?? localTransform.position
                        }
                        rotation={
                            data.part?.rotation ?? localTransform.rotation
                        }
                        scale={data.part?.scale ?? stableScale}
                        receiveShadow={receiveShadow}
                        castShadow={false}
                        renderOrder={renderOrder}
                    >
                        {cloneMaterialNode(materialNode)}
                    </mesh>
                </group>
            </QueuedPlacementDropAnimation>
        ));

    const renderAnimatedSnowOverlays = () =>
        !snow || !renderSnow
            ? null
            : animatedInstances.map(
                  ({ instance: data, renderId, partIndex }) => (
                      <QueuedPlacementDropAnimation
                          key={`block-${instanceKey}-snow-placement:${renderId}:${partIndex}`}
                          animationRenderId={renderId}
                          block={data.block}
                          particlePosition={[
                              data.position[0],
                              data.stackHeight,
                              data.position[2],
                          ]}
                          position={[
                              data.position[0],
                              data.position[1] + snowLift,
                              data.position[2],
                          ]}
                      >
                          <group
                              rotation={[0, data.rotation * (Math.PI / 2), 0]}
                          >
                              <group
                                  position={localTransform.position}
                                  rotation={localTransform.rotation}
                                  scale={stableScale}
                              >
                                  <LocalSnowCoverBoundary
                                      x={data.position[0]}
                                      z={data.position[2]}
                                  >
                                      <SnowOverlay
                                          geometry={geometry}
                                          minCoverage={snowOverlayMinCoverage}
                                          {...snow}
                                      />
                                  </LocalSnowCoverBoundary>
                              </group>
                          </group>
                      </QueuedPlacementDropAnimation>
                  ),
              );

    return (
        <>
            {/* Batched chunks render through the shared packet provider. */}
            {debugMaterials &&
                lod.stable.map(({ chunk, geometry: drawGeometry, key }) => (
                    <ChunkedInstancedMesh
                        key={key}
                        debugWireframe
                        castShadow={false}
                        chunk={chunk}
                        debugName="ModelLodDebugWireframe"
                        geometry={drawGeometry}
                        localTransform={localTransform}
                        material={
                            debugMaterials[
                                getRenderedModelLodLevel(drawGeometry)
                            ]
                        }
                        materialNode={undefined}
                        placementSignature=""
                        receiveShadow={false}
                        renderOrder={(renderOrder ?? 0) + 1}
                        scale={stableScale}
                    />
                ))}
            {lod.fading.map(({ chunks, fade, key }) => (
                <FadingInstanceChunks
                    key={key}
                    chunks={chunks}
                    debugMaterials={debugMaterials}
                    fade={fade}
                    instanceKey={instanceKey}
                    localTransform={localTransform}
                    placementSignatures={placementSignatureByChunkKey}
                    castShadow={castShadow}
                    receiveShadow={receiveShadow}
                    renderOrder={renderOrder}
                    scale={stableScale}
                />
            ))}
            {!packetContributions && lod.stable.length > 0 && (
                <StaticOpaqueSceneCacheBoundary
                    contentKey={staticOpaqueCacheContentKey}
                    measureMeshCounts={Boolean(blockSurface)}
                    group={staticOpaqueCacheGroup}
                    instanceCount={cacheCounts.instances}
                    submissionCount={lod.stable.length}
                    triangleCount={cacheCounts.triangles}
                >
                    {lod.stable.map(
                        ({ chunk, geometry: drawGeometry, key }) => {
                            const placementSignature =
                                placementSignatureByChunkKey.get(chunk.key) ??
                                '';

                            return renderStableChunksAsMergedGeometry ? (
                                <ChunkedMergedMesh
                                    blockSurface={chunkBlockSurface(chunk.key)}
                                    key={key}
                                    castShadow={castShadow}
                                    chunk={chunk}
                                    debugName={`MergedBlockChunk:${instanceKey}:chunk:${chunk.key}:count:${chunk.instances.length}`}
                                    geometry={drawGeometry}
                                    localTransform={localTransform}
                                    material={stableMaterial}
                                    materialNode={stableMaterialNode}
                                    placementSignature={placementSignature}
                                    receiveShadow={receiveShadow}
                                    renderOrder={renderOrder}
                                    scale={stableScale}
                                />
                            ) : (
                                <ChunkedInstancedMesh
                                    key={key}
                                    castShadow={castShadow}
                                    chunk={chunk}
                                    debugName={`BlockInstances:${instanceKey}:chunk:${chunk.key}:count:${chunk.instances.length}`}
                                    geometry={drawGeometry}
                                    localTransform={localTransform}
                                    material={stableMaterial}
                                    materialNode={stableMaterialNode}
                                    placementSignature={placementSignature}
                                    receiveShadow={receiveShadow}
                                    renderOrder={renderOrder}
                                    scale={stableScale}
                                />
                            );
                        },
                    )}
                </StaticOpaqueSceneCacheBoundary>
            )}
            {renderAnimatedInstances('base')}
            {(instances ?? []).map((data) =>
                data.pickupOutlineVisible ? (
                    <HoverOutline
                        key={`block-${instanceKey}-pickup-outline-${data.id}`}
                        {...blockPickupOutlineStyle}
                        hovered
                    >
                        <group
                            position={data.position}
                            rotation={[0, data.rotation * (Math.PI / 2), 0]}
                        >
                            <mesh
                                geometry={geometry}
                                position={
                                    data.part?.position ??
                                    localTransform.position
                                }
                                rotation={
                                    data.part?.rotation ??
                                    localTransform.rotation
                                }
                                scale={data.part?.scale ?? stableScale}
                                raycast={() => null}
                            >
                                <meshBasicMaterial visible={false} />
                            </mesh>
                        </group>
                    </HoverOutline>
                ) : null,
            )}
            {/* Overlays draw the snow the stable material does not: weather
                snow and the local cover on what is not ground, and on ground
                whose integrated surface is unavailable. A material that
                draws snow draws all of it, so it takes no overlay. */}
            {!integratesLocalSnowCover && snow && renderSnow && (
                <InstancedSnowOverlays
                    chunks={stableChunks}
                    geometry={geometry}
                    localTransform={localTransform}
                    placementSignatureByChunkKey={placementSignatureByChunkKey}
                    scale={stableScale}
                    snow={snow}
                    snowLift={snowLift}
                    snowOverlayMinCoverage={snowOverlayMinCoverage}
                />
            )}
            {renderAnimatedSnowOverlays()}
        </>
    );
}

// Only the colour passes overlap. Keep one shadow caster and leave these
// temporary meshes outside the static cache until the new level settles.
function FadingInstanceChunks({
    chunks,
    fade,
    debugMaterials,
    instanceKey,
    localTransform,
    placementSignatures,
    castShadow,
    receiveShadow,
    renderOrder,
    scale,
}: {
    chunks: MeshInstanceChunk<EntityBlockInstance>[];
    fade: InstancedModelLodFade;
    debugMaterials?: ModelLodDebugMaterials;
    instanceKey: string;
    localTransform: MeshInstanceLocalTransform;
    placementSignatures: ReadonlyMap<string, string>;
    castShadow: boolean;
    receiveShadow: boolean;
    renderOrder?: number;
    scale: EntityInstancesBlockBaseProps['scale'];
}) {
    const webgpu = useThree((state) => isWebGpuRenderer(state.renderer));
    const passes = useMemo(
        () =>
            [false, true].flatMap((incoming) => {
                const geometry = incoming ? fade.to : fade.from;
                const sources = [fade.material];
                if (debugMaterials)
                    sources.push(
                        debugMaterials[getRenderedModelLodLevel(geometry)],
                    );
                return sources.map((source, i) => ({
                    geometry,
                    incoming,
                    debugWireframe: i === 1,
                    material: createModelLodFadeMaterial(
                        source,
                        incoming,
                        fade.progress,
                        webgpu,
                    ),
                }));
            }),
        [fade, debugMaterials, webgpu],
    );
    useEffect(
        () => () => {
            for (const pass of passes) pass.material.dispose();
        },
        [passes],
    );
    return passes.map((pass) =>
        chunks.map((chunk) => (
            <ChunkedInstancedMesh
                key={`${chunk.key}:${pass.incoming}:${pass.debugWireframe}`}
                debugWireframe={pass.debugWireframe}
                castShadow={
                    castShadow && !pass.incoming && !pass.debugWireframe
                }
                chunk={chunk}
                debugName={
                    pass.debugWireframe
                        ? 'ModelLodDebugWireframe'
                        : `BlockInstances:${instanceKey}:${chunk.key}:lod-fade`
                }
                geometry={pass.geometry}
                localTransform={localTransform}
                material={pass.material}
                materialNode={undefined}
                placementSignature={placementSignatures.get(chunk.key) ?? ''}
                receiveShadow={receiveShadow && !pass.debugWireframe}
                renderOrder={
                    pass.debugWireframe ? (renderOrder ?? 0) + 1 : renderOrder
                }
                scale={scale}
            />
        )),
    );
}

function ignoreDebugPicking() {}

export const ChunkedInstancedMesh = memo(function ChunkedInstancedMesh({
    castShadow,
    chunk,
    debugName,
    debugWireframe = false,
    geometry,
    localTransform,
    material,
    materialNode,
    placementSignature,
    receiveShadow,
    renderOrder,
    scale,
}: {
    castShadow: boolean;
    chunk: MeshInstanceChunk<EntityBlockInstance>;
    debugName: string;
    debugWireframe?: boolean;
    geometry: BufferGeometry;
    localTransform: MeshInstanceLocalTransform;
    material: Material | Material[] | undefined;
    materialNode: ReactNode;
    placementSignature: string;
    receiveShadow: boolean;
    renderOrder?: number;
    scale: EntityInstancesBlockBaseProps['scale'];
}) {
    const meshRef = useRef<InstancedMesh | null>(null);
    const previousChunkInstances = useRef<EntityBlockInstance[] | undefined>(
        undefined,
    );
    const previousPlacementSignature = useRef<string | undefined>(undefined);
    const preview = useContext(StaticPacketPreviewContext);
    const requestRender = useSceneRenderRequest();
    const markPreviewTopologyChanged =
        preview &&
        preview.mode !== 'webgpu' &&
        (debugName.startsWith('BlockInstances:') ||
            debugName.startsWith('MergedBlockChunk:')) &&
        !debugName.includes(':lifted') &&
        !debugName.includes(':lod-fade')
            ? preview.markTopologyChanged
            : undefined;

    useLayoutEffect(() => {
        const startedAt = placementAnimationProfileNow();
        const mesh = meshRef.current;
        const meshUsesCurrentConstructorArguments =
            mesh?.geometry === geometry &&
            (material === undefined || mesh.material === material);
        if (mesh && meshUsesCurrentConstructorArguments) {
            writeModelInstanceMatrices(
                chunk.instances,
                localTransform,
                scale,
                (matrix, index) => mesh.setMatrixAt(index, matrix),
            );
            mesh.count = chunk.instances.length;
            mesh.instanceMatrix.needsUpdate = true;
            mesh.computeBoundingBox();
            mesh.computeBoundingSphere();
        }

        const previousInstances = previousChunkInstances.current;
        const previousSignature = previousPlacementSignature.current;
        previousChunkInstances.current = chunk.instances;
        previousPlacementSignature.current = placementSignature;
        if (
            !debugWireframe &&
            shouldRecordPlacementAnimationChunkRebuild({
                currentInstances: chunk.instances,
                currentPlacementSignature: placementSignature,
                previousInstances,
                previousPlacementSignature: previousSignature,
            })
        ) {
            recordPlacementAnimationChunkRebuild({
                durationMs: placementAnimationProfileNow() - startedAt,
                transformedInstanceCount: chunk.instances.length,
            });
        }
        if (
            mesh &&
            meshUsesCurrentConstructorArguments &&
            markPreviewTopologyChanged
        ) {
            // These draws bypass the packet registry. A settled LOD can mount
            // after the geometry compiler and packet topology have gone idle.
            const invalidatePreview = () => {
                markPreviewTopologyChanged();
                requestRender('opaque-preview-instanced-mesh');
            };
            invalidatePreview();
            return invalidatePreview;
        }
    }, [
        chunk.instances,
        debugWireframe,
        geometry,
        localTransform,
        markPreviewTopologyChanged,
        material,
        placementSignature,
        requestRender,
        scale,
    ]);

    if (chunk.instances.length === 0) {
        return null;
    }

    return (
        <instancedMesh
            ref={meshRef}
            name={debugName}
            raycast={debugWireframe ? ignoreDebugPicking : undefined}
            args={[geometry, material, chunk.instances.length]}
            castShadow={castShadow}
            receiveShadow={receiveShadow}
            renderOrder={renderOrder}
        >
            {cloneMaterialNode(materialNode)}
        </instancedMesh>
    );
});

const ChunkedMergedMesh = memo(function ChunkedMergedMesh({
    blockSurface,
    castShadow,
    chunk,
    debugName,
    geometry,
    localTransform,
    material,
    materialNode,
    placementSignature,
    receiveShadow,
    renderOrder,
    scale,
}: {
    blockSurface?: 'solid' | 'rim';
    castShadow: boolean;
    chunk: MeshInstanceChunk<EntityBlockInstance>;
    debugName: string;
    geometry: BufferGeometry;
    localTransform: MeshInstanceLocalTransform;
    material: Material | Material[] | undefined;
    materialNode: ReactNode;
    placementSignature: string;
    receiveShadow: boolean;
    renderOrder?: number;
    scale: EntityInstancesBlockBaseProps['scale'];
}) {
    const build = useCompiledChunk(
        geometry,
        chunk.instances,
        localTransform,
        scale,
        blockSurface && material && !Array.isArray(material)
            ? { chunkKey: chunk.key, solid: blockSurface === 'solid', material }
            : undefined,
    );
    const previous = useRef<
        { instances: EntityBlockInstance[]; signature: string } | undefined
    >(undefined);
    useEffect(() => {
        if (!build) return;
        if (
            shouldRecordPlacementAnimationChunkRebuild({
                currentInstances: chunk.instances,
                currentPlacementSignature: placementSignature,
                previousInstances: previous.current?.instances,
                previousPlacementSignature: previous.current?.signature,
            })
        )
            recordPlacementAnimationChunkRebuild({
                durationMs: build.durationMs,
                transformedInstanceCount: chunk.instances.length,
            });
        previous.current = {
            instances: chunk.instances,
            signature: placementSignature,
        };
    }, [build, chunk.instances, placementSignature]);
    const mergedGeometry = build?.geometry;
    if (!mergedGeometry) {
        return (
            <ChunkedInstancedMesh
                castShadow={castShadow}
                chunk={chunk}
                debugName={debugName}
                geometry={geometry}
                localTransform={localTransform}
                material={material}
                materialNode={materialNode}
                placementSignature={placementSignature}
                receiveShadow={receiveShadow}
                renderOrder={renderOrder}
                scale={scale}
            />
        );
    }
    if (!mergedGeometry.getAttribute('position')) return null;

    if (blockSurface && material && !Array.isArray(material))
        return (
            <GreedyBlockMesh
                chunkKey={chunk.key}
                solid={blockSurface === 'solid'}
                geometry={mergedGeometry}
                prepared={build?.prepared}
                material={material}
                name={debugName}
                castShadow={castShadow}
                receiveShadow={receiveShadow}
                renderOrder={renderOrder}
            />
        );
    return (
        <mesh
            name={debugName}
            castShadow={castShadow}
            receiveShadow={receiveShadow}
            renderOrder={renderOrder}
            geometry={mergedGeometry}
            material={material}
        >
            {cloneMaterialNode(materialNode)}
        </mesh>
    );
});

const noBlockInstances: EntityBlockInstance[] = [];
const noBlockInstanceChunks: MeshInstanceChunk<EntityBlockInstance>[] = [];
// One object for every material, so equal ground materials still share.
const noWeatherSnowAmountUniform = { value: 0 };

function InstancedSnowOverlays({
    chunks,
    geometry,
    localTransform,
    placementSignatureByChunkKey,
    scale,
    snow,
    snowLift,
    snowOverlayMinCoverage,
}: {
    chunks: MeshInstanceChunk<EntityBlockInstance>[];
    geometry: BufferGeometry;
    localTransform: MeshInstanceLocalTransform;
    placementSignatureByChunkKey: ReadonlyMap<string, string>;
    scale: EntityInstancesBlockBaseProps['scale'];
    snow: SnowMaterialOptions;
    snowLift: number;
    snowOverlayMinCoverage?: number;
}) {
    const visible = useSnowOverlayVisible({
        coverageMultiplier: snow.coverageMultiplier,
        minCoverage: snowOverlayMinCoverage,
        overrideSnow: snow.overrideSnow,
    });
    const overlayGeometry = useMemo(
        () => createSnowOverlayGeometry(geometry),
        [geometry],
    );
    const bounds = useMemo(() => {
        if (!overlayGeometry.boundingBox) {
            overlayGeometry.computeBoundingBox();
        }
        const box = overlayGeometry.boundingBox;
        if (!box) {
            return snow.bounds;
        }
        return {
            min: [box.min.x, box.min.y, box.min.z] as [number, number, number],
            max: [box.max.x, box.max.y, box.max.z] as [number, number, number],
        };
    }, [overlayGeometry, snow.bounds]);
    const material = useSnowMaterial({
        ...snow,
        instanced: true,
        bounds: snow.bounds ?? bounds,
        weatherSnow: visible,
    });
    // Without weather snow, only the chunks local snow cover (the magic
    // snow block) reaches draw their overlay; the shader fades it by place.
    const localCoverReach = useLocalSnowCoverReach();
    const drawnChunks = useMemo(
        () =>
            visible
                ? chunks
                : chunks.filter((chunk) =>
                      chunk.instances.some(({ position }) =>
                          localSnowCoverReaches(
                              localCoverReach,
                              position[0],
                              position[2],
                          ),
                      ),
                  ),
        [chunks, localCoverReach, visible],
    );
    const liftedTransform = useMemo(
        () => ({
            ...localTransform,
            position: [
                localTransform.position[0],
                localTransform.position[1] + snowLift,
                localTransform.position[2],
            ] as [number, number, number],
        }),
        [localTransform, snowLift],
    );

    return drawnChunks.map((chunk) => (
        <ChunkedInstancedMesh
            key={`snow:${chunk.key}`}
            castShadow={false}
            chunk={chunk}
            debugName={`SnowOverlay:${chunk.key}:count:${chunk.instances.length}`}
            geometry={overlayGeometry}
            localTransform={liftedTransform}
            material={material}
            materialNode={null}
            placementSignature={
                placementSignatureByChunkKey.get(chunk.key) ?? ''
            }
            receiveShadow={false}
            scale={scale}
        />
    ));
}
