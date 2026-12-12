'use client';

import { calculatePlantsPerField } from '@gredice/js/plants';
import { useThree } from '@react-three/fiber';
import {
    memo,
    useCallback,
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
} from 'react';
import * as THREE from 'three';
import { useHoveredBlockStore } from '../../controls/useHoveredBlockStore';
import { useGameSceneDetails } from '../../GameSceneDetailContext';
import type { GeneratedPlantTaskPriority } from '../../generators/plant/hooks/generatedPlantTaskScheduler';
import { getGeneratedPlantInstanceVariation } from '../../generators/plant/lib/generatedPlantTemplates';
import {
    calculateInGamePlantGeneration,
    getInGamePlantDefinition,
    getInGamePlantInstanceScale,
    getPlantMaturityWindowDays,
    type ResolvedInGamePlantPreset,
    resolveInGamePlantPreset,
} from '../../generators/plant/lib/inGamePlantPresets';
import {
    type PlantLodLevel,
    resolvePlantLodLevelWithHysteresis,
} from '../../generators/plant/lib/plantLod';
import { buildApproximatePlantLodSummary } from '../../generators/plant/lib/plantLodSummary';
import { getPlantBillboardClump } from '../../generators/plant/lib/plantMidBillboardMaterial';
import { resolvePlantGeometryDetail } from '../../generators/plant/lib/plantPartRendering';
import { getApproximatePlantHeight } from '../../generators/plant/lib/plantRenderData';
import { createPlantSpriteAtlas } from '../../generators/plant/lib/plantSpriteAtlas';
import {
    getHighTargetMockGardenPlantInstanceCount,
    getHighTargetOperationVisualFixtureCounts,
    highTargetMockPlantRenderAttributesBySortId,
    resolveHighTargetOperationVisualsEnabled,
} from '../../hooks/mockGardenProfileFixtures';
import { useCurrentGarden } from '../../hooks/useCurrentGarden';
import { useOperations } from '../../hooks/useOperations';
import { useRaisedBedPlantSortVisuals } from '../../hooks/usePlantSortVisuals';
import { useShoppingCartQueries } from '../../hooks/useShoppingCart';
import { useSnapshotTime } from '../../hooks/useSnapshotTime';
import { buildAdvancedSowingGardenPlantingVisuals } from '../../hud/raisedBed/advancedSowingGardenVisuals';
import { resolveOperationVisualRewards } from '../../operationVisualRewards';
import { updateGameProfileMetadata } from '../../scene/gameProfileMetadata';
import type { GameQualityProfile } from '../../scene/gameQuality';
import {
    getGeneratedPlantProfileSessionId,
    recordGeneratedPlantProfileFields,
    recordGeneratedPlantProfileLodEvaluation,
} from '../../scene/generatedPlantProfileMetrics';
import { useSceneRenderRequest } from '../../scene/SceneTime';
import { useGardenInitialQuery } from '../../scene/useGardenInitialQuery';
import { useSceneFrameJob } from '../../scene/useSceneFrameJob';
import type { CameraFrame } from '../../spatial/cameraFrame';
import { useCameraFrame } from '../../spatial/useCameraFrame';
import { useGameState } from '../../useGameState';
import { findRaisedBedByBlockId } from '../../utils/raisedBedBlocks';
import { isRaisedBedFieldOccupied } from '../../utils/raisedBedFields';
import {
    getGridPositionFromIndex,
    type RaisedBedOrientation,
} from '../../utils/raisedBedOrientation';
import {
    buildAdvancedSowingPlantVisualLayout,
    resolveAdvancedSowingPlantVisualStage,
} from './advancedSowingPlantVisualLayout';
import { reconcileGeneratedPlantBatches } from './generatedPlantBatchReconciliation';
import {
    allocateGeneratedPlantDetailBudget,
    type GeneratedPlantDetailBudgetRequest,
    type GeneratedPlantDetailBudgetStats,
    getGeneratedPlantDetailPolicy,
    resolveLegacyGeneratedPlantDetailBudget,
} from './generatedPlantDetailBudget';
import {
    buildGeneratedPlantRaisedBedBounds,
    getGeneratedPlantBatchKey,
    isGeneratedPlantRaisedBedGroupVisible,
    projectGeneratedPlantSize,
    resolveGeneratedPlantFieldLod,
} from './generatedPlantFieldLod';
import {
    RaisedBedGeneratedPlantBatch,
    type RaisedBedGeneratedPlantBatchInstance,
} from './RaisedBedGeneratedPlantBatch';
import {
    RaisedBedGeneratedPlantClusterBatch,
    type RaisedBedGeneratedPlantClusterField,
} from './RaisedBedGeneratedPlantClusterBatch';
import { mockPlantPresetLabelsBySortId } from './RaisedBedPlantField';
import { resolveRaisedBedProtectiveCoverPositions } from './raisedBedAgrotextileRewards';
import {
    type RaisedBedPlantVisualStage,
    resolveRaisedBedPlantVisualStage,
    shouldRenderRaisedBedPlant,
} from './raisedBedPlantVisualStatus';
import { resolveRaisedBedSupportPositions } from './raisedBedSupportRewards';

export interface RaisedBedGeneratedPlantFieldBatchBlock {
    blockId: string;
    blockIndex: number;
    position: readonly [number, number, number];
}

type DisplayedRaisedBedField = {
    id?: number | string;
    positionIndex: number;
    plantSortId: number | null | undefined;
    plantStatus?: string | null;
    plantSowDate?: string | null;
};

type GeneratedPlantField = {
    approximatePlantHeight: number;
    blockId: string;
    definition: ResolvedInGamePlantPreset['definition'];
    fieldKey: string;
    instances: RaisedBedGeneratedPlantBatchInstance[];
    position: readonly [number, number, number];
    raisedBedId: number;
    renderVariant: string;
    visualStage: RaisedBedPlantVisualStage;
};

type GeneratedPlantBatch = {
    batchKey: string;
    definition: ResolvedInGamePlantPreset['definition'];
    instances: RaisedBedGeneratedPlantBatchInstance[];
    lodLevel: 'near';
    signature: string;
    taskPriority: GeneratedPlantTaskPriority;
    visualStage: RaisedBedPlantVisualStage;
};

type GeneratedPlantClusterBatch = {
    batchKey: string;
    fields: RaisedBedGeneratedPlantClusterField[];
    lodLevel: Exclude<PlantLodLevel, 'near'>;
    signature: string;
};

type GeneratedPlantRaisedBedGroup = {
    bounds: THREE.Sphere;
    fields: GeneratedPlantField[];
    raisedBedId: number;
};

type GeneratedPlantFieldLodState = {
    level: PlantLodLevel;
    requestedLevel: PlantLodLevel;
    visible: boolean;
};

type GeneratedPlantFieldLodSnapshot = {
    detailBudget: GeneratedPlantDetailBudgetStats;
    lodByFieldKey: Map<string, GeneratedPlantFieldLodState>;
};

const MemoRaisedBedGeneratedPlantBatch = memo(RaisedBedGeneratedPlantBatch);
const MemoRaisedBedGeneratedPlantClusterBatch = memo(
    RaisedBedGeneratedPlantClusterBatch,
);

const seedLayoutByPlantsPerRow = [
    { multiplier: 0, offset: 0 },
    { multiplier: 0, offset: 0 },
    { multiplier: 0.13, offset: 0.03 },
    { multiplier: 0.09, offset: 0.025 },
    { multiplier: 0.07, offset: 0.0225 },
];

const FIELD_VISIBILITY_MARGIN = 0.24;

// Each field shares one crop and growth stage. Sample its first seeded
// template once on visibility, including the footprint of low, broad crops.
// The same template cache is used to size the actual cards.
const fieldExtentCache = new WeakMap<GeneratedPlantField, number>();

function getPlantFieldExtent(field: GeneratedPlantField) {
    const cached = fieldExtentCache.get(field);
    if (cached !== undefined) return cached;
    const instance = field.instances[0];
    if (!instance) return 0;
    const { flowerGrowth, fruitGrowth, showFlowers, showProduce } =
        field.visualStage;
    const summary = buildApproximatePlantLodSummary({
        flowerGrowth,
        fruitGrowth,
        generation: instance.generation,
        plantDefinition: field.definition,
        seed: instance.seed,
        showFlowers,
        showProduce,
    });
    const card = getPlantBillboardClump(summary);
    const variation = getGeneratedPlantInstanceVariation(instance.seed);
    const extent =
        Math.max(card.halfWidth, card.halfHeight) *
        2 *
        instance.scale *
        variation.scaleMultiplier;
    fieldExtentCache.set(field, extent);
    return extent;
}

function areDetailBudgetStatsEqual(
    first: GeneratedPlantDetailBudgetStats,
    second: GeneratedPlantDetailBudgetStats,
) {
    return (
        first.admittedBedCount === second.admittedBedCount &&
        first.admittedInstanceCount === second.admittedInstanceCount &&
        first.demotedBedCount === second.demotedBedCount &&
        first.evictedBedCount === second.evictedBedCount &&
        first.instanceBudget === second.instanceBudget &&
        first.overflowInstanceCount === second.overflowInstanceCount &&
        first.promotedBedCount === second.promotedBedCount &&
        first.releasedBedCount === second.releasedBedCount &&
        first.requestedBedCount === second.requestedBedCount &&
        first.requestedInstanceCount === second.requestedInstanceCount &&
        first.retainedBedCount === second.retainedBedCount &&
        first.usedBudgetInstanceCount === second.usedBudgetInstanceCount
    );
}

function getFieldRenderKey(blockId: string, field: DisplayedRaisedBedField) {
    return `${blockId}:${field.id ?? 'field'}:${field.positionIndex}:${field.plantSortId ?? 'sort'}`;
}

function getGeneratedPlantInstanceSignature(
    instance: RaisedBedGeneratedPlantBatchInstance,
) {
    return [
        instance.seed,
        instance.generation,
        instance.scale,
        ...instance.position,
    ].join(':');
}

function getFieldPosition({
    blockIndex,
    blockPosition,
    orientation,
    positionIndex,
}: {
    blockIndex: number;
    blockPosition: readonly [number, number, number];
    orientation: RaisedBedOrientation;
    positionIndex: number;
}) {
    const offsetX =
        orientation === 'vertical' ? 0.31 - blockIndex * 0.05 : 0.27;
    const offsetY =
        orientation === 'vertical' ? 0.27 : 0.27 + blockIndex * 0.05;
    const multiplierX = orientation === 'vertical' ? 0.285 : 0.27;
    const multiplierY = orientation === 'vertical' ? 0.27 : 0.285;
    const { row, col } = getGridPositionFromIndex(positionIndex, orientation);

    return [
        blockPosition[0] + col * multiplierX - offsetX,
        blockPosition[1] - 0.75,
        blockPosition[2] + (2 - row) * multiplierY - offsetY,
    ] as const;
}

function readRaisedBedPlantings(value: unknown) {
    return typeof value === 'object' && value !== null
        ? Reflect.get(value, 'plantings')
        : null;
}

function resolveGeneratedFieldVisibility({
    approximatePlantHeight,
    frame,
    projectedPosition,
    viewportHeight,
    worldPosition,
}: {
    approximatePlantHeight: number;
    frame: CameraFrame;
    projectedPosition: THREE.Vector3;
    viewportHeight: number;
    worldPosition: THREE.Vector3;
}) {
    frame.project(worldPosition, projectedPosition);
    if (
        !Number.isFinite(projectedPosition.x) ||
        !Number.isFinite(projectedPosition.y) ||
        !Number.isFinite(projectedPosition.z)
    ) {
        return true;
    }

    const plantMargin = Math.max(approximatePlantHeight, 0.25) / viewportHeight;
    const ndcMargin = FIELD_VISIBILITY_MARGIN + plantMargin * 2;

    return (
        Math.abs(projectedPosition.x) <= 1 + ndcMargin &&
        Math.abs(projectedPosition.y) <= 1 + ndcMargin
    );
}

function useGeneratedPlantFieldLods({
    detailInstanceBudget,
    focusActive,
    generatedFields,
    interactingRaisedBedId,
    legacyDetailBudget,
    nearPixels,
    promotionsPerFrame,
    selectedRaisedBedId,
}: {
    detailInstanceBudget: number;
    focusActive: boolean;
    generatedFields: GeneratedPlantField[];
    interactingRaisedBedId: number | null;
    legacyDetailBudget: boolean;
    nearPixels: number;
    promotionsPerFrame: number;
    selectedRaisedBedId: number | null;
}) {
    const camera = useThree((state) => state.camera);
    const viewport = useThree((state) => state.viewport);
    const gameCamera = useGameState((state) => state.gameCamera);
    const gardenAvatarView = useGameState((state) => state.gardenAvatarView);
    const worldPosition = useMemo(() => new THREE.Vector3(), []);
    const projectedPosition = useMemo(() => new THREE.Vector3(), []);
    const readCameraFrame = useCameraFrame();
    const requestRender = useSceneRenderRequest();
    const pendingPromotions = useRef(false);
    const previousFrameZoom = useRef(0);
    const evaluatedFrameRef = useRef<{
        frame: CameraFrame;
        version: number;
    } | null>(null);
    const raisedBedGroups = useMemo(() => {
        const groupedFields = new Map<number, GeneratedPlantField[]>();

        for (const field of generatedFields) {
            const fields = groupedFields.get(field.raisedBedId);
            if (fields) {
                fields.push(field);
            } else {
                groupedFields.set(field.raisedBedId, [field]);
            }
        }

        return Array.from(
            groupedFields,
            ([raisedBedId, fields]): GeneratedPlantRaisedBedGroup => ({
                bounds: buildGeneratedPlantRaisedBedBounds(fields),
                fields,
                raisedBedId,
            }),
        );
    }, [generatedFields]);
    const [lodSnapshot, setLodSnapshot] =
        useState<GeneratedPlantFieldLodSnapshot>(() => ({
            detailBudget: allocateGeneratedPlantDetailBudget([], {
                instanceBudget: detailInstanceBudget,
            }).stats,
            lodByFieldKey: new Map(),
        }));
    const lodByFieldKeyRef = useRef(lodSnapshot.lodByFieldKey);

    const updateLods = useCallback(
        (advance = false) => {
            const frame = readCameraFrame();
            evaluatedFrameRef.current = { frame, version: frame.version };
            const profileSessionId = getGeneratedPlantProfileSessionId();
            const profileActive = profileSessionId !== null;
            const profileStartedAt = profileActive ? performance.now() : 0;
            const requests: (GeneratedPlantDetailBudgetRequest & {
                fieldKey: string;
            })[] = [];
            const nextLodByFieldKey = new Map<
                string,
                GeneratedPlantFieldLodState
            >();
            const viewportHeight = Math.max(
                viewport.getCurrentViewport(camera).height,
                0.001,
            );
            let evaluatedFieldCount = 0;
            let fieldProjectionTestCount = 0;
            let groupRejectionCount = 0;
            let groupTestCount = 0;

            for (const group of raisedBedGroups) {
                if (profileActive) {
                    groupTestCount += 1;
                }
                const isSelectedRaisedBed =
                    group.raisedBedId === selectedRaisedBedId;
                const groupVisible = isGeneratedPlantRaisedBedGroupVisible({
                    bounds: group.bounds,
                    focusActive,
                    frustum: frame,
                    isSelectedRaisedBed,
                });

                if (profileActive && !groupVisible) groupRejectionCount++;
                const focused = focusActive && isSelectedRaisedBed;
                const firstRequest = requests.length;
                for (const field of group.fields) {
                    const previous = lodByFieldKeyRef.current.get(
                        field.fieldKey,
                    );
                    const currentLevel = previous?.requestedLevel ?? 'far';
                    let visible = groupVisible;
                    let projectedPixels = 0;
                    let requestedLevel: PlantLodLevel = 'far';
                    if (groupVisible) {
                        if (profileActive) evaluatedFieldCount++;
                        worldPosition.set(...field.position);
                        if (!focused) {
                            if (profileActive) fieldProjectionTestCount++;
                            visible = resolveGeneratedFieldVisibility({
                                approximatePlantHeight:
                                    field.approximatePlantHeight,
                                frame,
                                projectedPosition,
                                viewportHeight,
                                worldPosition,
                            });
                        }
                        if (visible && legacyDetailBudget && !focusActive) {
                            requestedLevel = resolvePlantLodLevelWithHysteresis(
                                {
                                    cameraZoom: frame.zoom,
                                    currentLevel,
                                    nearHysteresis: 0.008,
                                    nearThreshold: 0.08,
                                    screenOccupancy:
                                        Math.max(
                                            field.approximatePlantHeight,
                                            0.25,
                                        ) / viewportHeight,
                                },
                            );
                        } else if (visible) {
                            if (!focused) {
                                projectedPixels = projectGeneratedPlantSize(
                                    frame,
                                    worldPosition,
                                    getPlantFieldExtent(field),
                                );
                            }
                            requestedLevel = resolveGeneratedPlantFieldLod({
                                currentLevel,
                                focusActive,
                                isSelectedRaisedBed,
                                nearPixels,
                                projectedPixels,
                            });
                        }
                    }
                    nextLodByFieldKey.set(field.fieldKey, {
                        level: requestedLevel,
                        requestedLevel,
                        visible,
                    });

                    if (
                        requestedLevel === 'near' ||
                        previous?.level === 'near' ||
                        (legacyDetailBudget && visible)
                    ) {
                        requests.push({
                            fieldKey: field.fieldKey,
                            instanceCount: field.instances.length,
                            isInteracting:
                                group.raisedBedId === interactingRaisedBedId,
                            isSelected: focused,
                            projectedBenefit:
                                projectedPixels ** 2 * field.instances.length,
                            raisedBedId: group.raisedBedId,
                            requestedLod: requestedLevel,
                            wasAdmitted: previous?.level === 'near',
                        });
                    }
                }
                // Preserve the profiling control's whole-bed admission even
                // when only one visible crop crosses its size threshold.
                if (legacyDetailBudget) {
                    const bed = requests.slice(firstRequest);
                    if (bed.some((field) => field.requestedLod === 'near')) {
                        for (const request of bed) {
                            if (
                                nextLodByFieldKey.get(request.fieldKey)?.visible
                            )
                                request.requestedLod = 'near';
                        }
                    }
                }
            }

            // Camera callbacks may arrive several times in one frame. They can
            // demote immediately, but only the frame job spends the promotion budget.
            // Focused fields retain their immediate, exact close-up path.
            const allocation = allocateGeneratedPlantDetailBudget(requests, {
                instanceBudget: detailInstanceBudget,
                promotionBudget: legacyDetailBudget
                    ? detailInstanceBudget
                    : advance
                      ? promotionsPerFrame
                      : 0,
            });
            allocation.decisions.forEach((decision, index) => {
                const state = nextLodByFieldKey.get(requests[index].fieldKey);
                if (state) state.level = decision.resolvedLod;
            });
            pendingPromotions.current = allocation.hasPendingPromotions;
            if (allocation.hasPendingPromotions) {
                requestRender('raised-bed-plant-detail', 2);
            }
            lodByFieldKeyRef.current = nextLodByFieldKey;
            if (profileActive) {
                recordGeneratedPlantProfileLodEvaluation(
                    {
                        durationMs: performance.now() - profileStartedAt,
                        fieldEvaluationCount: evaluatedFieldCount,
                        fieldProjectionTestCount,
                        groupRejectionCount,
                        groupTestCount,
                    },
                    profileSessionId ?? undefined,
                );
            }

            setLodSnapshot((current) => {
                if (
                    current.lodByFieldKey.size !== nextLodByFieldKey.size ||
                    !areDetailBudgetStatsEqual(
                        current.detailBudget,
                        allocation.stats,
                    )
                ) {
                    return {
                        detailBudget: allocation.stats,
                        lodByFieldKey: nextLodByFieldKey,
                    };
                }

                for (const [key, nextState] of nextLodByFieldKey) {
                    const currentState = current.lodByFieldKey.get(key);
                    if (
                        !currentState ||
                        currentState.level !== nextState.level ||
                        currentState.requestedLevel !==
                            nextState.requestedLevel ||
                        currentState.visible !== nextState.visible
                    ) {
                        return {
                            detailBudget: allocation.stats,
                            lodByFieldKey: nextLodByFieldKey,
                        };
                    }
                }

                return current;
            });
        },
        [
            camera,
            detailInstanceBudget,
            focusActive,
            readCameraFrame,
            interactingRaisedBedId,
            legacyDetailBudget,
            nearPixels,
            promotionsPerFrame,
            requestRender,
            projectedPosition,
            raisedBedGroups,
            selectedRaisedBedId,
            viewport,
            worldPosition,
        ],
    );

    useLayoutEffect(() => {
        updateLods();

        if (!gameCamera) {
            return;
        }

        return gameCamera.subscribe(() => updateLods());
    }, [gameCamera, updateLods]);

    useSceneFrameJob(
        () => {
            const zoomingOut = camera.zoom < previousFrameZoom.current;
            previousFrameZoom.current = camera.zoom;
            // Overview changes already publish through the camera subscription.
            // Avatar movement writes the camera directly and needs this fallback.
            if (
                !pendingPromotions.current &&
                gameCamera &&
                gardenAvatarView === 'overview'
            )
                return;
            const frame = readCameraFrame();
            if (
                !pendingPromotions.current &&
                gameCamera &&
                evaluatedFrameRef.current?.frame === frame &&
                evaluatedFrameRef.current.version === frame.version
            )
                return;
            // Fields entering the edges of a widening view often leave the
            // near band a few frames later. Keep their sprites until zoom
            // stabilizes. Existing detail and focused beds stay eligible.
            updateLods(!zoomingOut);
        },
        { priority: 90 },
    );

    return lodSnapshot;
}

export function RaisedBedGeneratedPlantFieldBatches({
    blocks,
    quality,
}: {
    blocks: RaisedBedGeneratedPlantFieldBatchBlock[];
    quality: GameQualityProfile;
}) {
    const { includePendingCartPlants, renderDetails } = useGameSceneDetails();
    const { data: currentGarden } = useCurrentGarden();
    const operationsQuery = useOperations();
    const { data: operations } = operationsQuery;
    const isMock = useGameState((state) => state.isMock);
    const mockGardenProfile = useGameState((state) => state.mockGardenProfile);
    const isSandbox = Boolean(currentGarden?.isSandbox);
    const isLocalSandbox = useGameState(
        (state) => state.localSandboxStorageKey !== null,
    );
    const view = useGameState((state) => state.view);
    const closeupBlockId = useGameState((state) => state.closeupBlock?.id);
    const closeupCameraActive = useGameState(
        (state) => state.closeupCameraActive,
    );
    const hoveredBlockId = useHoveredBlockStore(
        (state) => state.hoveredBlock?.id ?? null,
    );
    const currentTime = useSnapshotTime();
    const hasPlacedBeds =
        blocks.length > 0 && Boolean(currentGarden?.raisedBeds.length);
    const includeCart =
        includePendingCartPlants && renderDetails && !isLocalSandbox && !isMock;
    const { cart: cartQuery, user: cartUser } = useShoppingCartQueries(
        includeCart && hasPlacedBeds,
    );
    const { data: cart } = cartQuery;
    // The cart observer is disabled until the account resolves. Follow that
    // same request so the reveal cannot slip between the two data commits.
    useGardenInitialQuery(
        cartUser,
        includeCart && hasPlacedBeds && cart === undefined,
    );
    useGardenInitialQuery(cartQuery, includeCart && hasPlacedBeds);
    useGardenInitialQuery(
        operationsQuery,
        operations === undefined &&
            renderDetails &&
            hasPlacedBeds &&
            currentGarden?.raisedBeds.some((bed) =>
                Boolean(bed.appliedOperations?.length),
            ),
    );
    const sortQuery = useRaisedBedPlantSortVisuals(
        currentGarden,
        cart,
        !isMock && renderDetails && blocks.length > 0,
    );
    useGardenInitialQuery(sortQuery);
    const { data: sortData } = sortQuery;
    const generatedFields = useMemo(() => {
        const fields: GeneratedPlantField[] = [];

        if (!renderDetails || !currentGarden) {
            return fields;
        }

        const visualRewardsByRaisedBedId = new Map(
            currentGarden.raisedBeds.map((raisedBed) => [
                raisedBed.id,
                resolveOperationVisualRewards({
                    appliedOperations: (raisedBed.appliedOperations ?? []).map(
                        (operation) => ({
                            ...operation,
                            raisedBedId: raisedBed.id,
                        }),
                    ),
                    operationItems: [],
                    operations: operations ?? [],
                }),
            ]),
        );

        for (const block of blocks) {
            const raisedBed = findRaisedBedByBlockId(
                currentGarden,
                block.blockId,
            );
            if (!raisedBed) {
                continue;
            }

            const orientation = raisedBed.orientation ?? 'vertical';
            const blockIndex = block.blockIndex;
            const blockOffset = Math.max(1 - blockIndex, 0) * 9;
            const protectiveCoverPositionSet = new Set(
                resolveRaisedBedProtectiveCoverPositions({
                    blockOffset,
                    fields: raisedBed.fields,
                    raisedBedId: raisedBed.id,
                    visualRewards:
                        visualRewardsByRaisedBedId.get(raisedBed.id) ?? [],
                }),
            );
            const supportPositionSet = new Set(
                resolveRaisedBedSupportPositions({
                    blockOffset,
                    fields: raisedBed.fields,
                    raisedBedId: raisedBed.id,
                    visualRewards:
                        visualRewardsByRaisedBedId.get(raisedBed.id) ?? [],
                }),
            );
            const cartItems = cart?.items.filter(
                (item) =>
                    item.gardenId === currentGarden.id &&
                    item.raisedBedId === raisedBed.id &&
                    item.entityTypeName === 'plantSort' &&
                    typeof item.positionIndex === 'number' &&
                    item.positionIndex >= blockOffset &&
                    item.positionIndex < blockOffset + 9,
            );
            const displayedFields: DisplayedRaisedBedField[] = [
                ...(raisedBed.fields
                    ?.filter(
                        (field) =>
                            isRaisedBedFieldOccupied(field) &&
                            field.positionIndex >= blockOffset &&
                            field.positionIndex < blockOffset + 9,
                    )
                    .map((field) => ({
                        id: field.id,
                        plantSortId: field.plantSortId,
                        plantStatus: field.plantStatus,
                        plantSowDate: field.plantSowDate,
                        positionIndex: field.positionIndex,
                    })) ?? []),
                ...(cartItems?.flatMap((item) => {
                    if (item.positionIndex === null) {
                        return [];
                    }

                    return [
                        {
                            id: `cart-item-${item.id}`,
                            plantSortId: Number(item.entityId),
                            positionIndex: item.positionIndex,
                        },
                    ];
                }) ?? []),
            ];

            for (const field of displayedFields) {
                if (
                    protectiveCoverPositionSet.has(
                        field.positionIndex - blockOffset,
                    )
                ) {
                    continue;
                }
                const plantSortId = field.plantSortId;
                const sort = sortData?.find((item) => item.id === plantSortId);
                const highTargetAttributes =
                    mockGardenProfile === 'high-target' && plantSortId
                        ? highTargetMockPlantRenderAttributesBySortId[
                              plantSortId
                          ]
                        : undefined;
                const resolvedPlantPreset = resolveInGamePlantPreset([
                    sort?.name,
                    sort?.plantName,
                    sort?.latinName,
                    isMock || isSandbox
                        ? mockPlantPresetLabelsBySortId[plantSortId ?? 0]
                        : undefined,
                ]);

                if (
                    !plantSortId ||
                    !resolvedPlantPreset ||
                    !shouldRenderRaisedBedPlant(field)
                ) {
                    continue;
                }

                const { plantsPerRow, totalPlants } = calculatePlantsPerField(
                    highTargetAttributes?.seedingDistance ??
                        sort?.seedingDistance ??
                        undefined,
                    sort?.name ??
                        mockPlantPresetLabelsBySortId[plantSortId] ??
                        `Plant sort #${plantSortId.toString()}`,
                );
                const safePlantsPerRow = Math.max(plantsPerRow, 1);
                const seedLayout =
                    seedLayoutByPlantsPerRow[safePlantsPerRow] ??
                    seedLayoutByPlantsPerRow[
                        seedLayoutByPlantsPerRow.length - 1
                    ];
                const plantGeneration = calculateInGamePlantGeneration({
                    currentTime,
                    sowDate: field.plantSowDate ?? '',
                    lifecycleWindowDays: getPlantMaturityWindowDays({
                        germinationWindowMax:
                            highTargetAttributes?.germinationWindowMax ??
                            sort?.germinationWindowMax ??
                            undefined,
                        growthWindowMax:
                            highTargetAttributes?.growthWindowMax ??
                            sort?.growthWindowMax ??
                            undefined,
                    }),
                    growthMultiplier: resolvedPlantPreset.growthMultiplier,
                    plantStatus: field.plantStatus,
                });
                const plantInstanceScale = getInGamePlantInstanceScale(
                    resolvedPlantPreset,
                    safePlantsPerRow,
                );
                const supported = supportPositionSet.has(
                    field.positionIndex - blockOffset,
                );
                const plantDefinition = getInGamePlantDefinition(
                    resolvedPlantPreset,
                    supported,
                );
                const visualStage = resolveRaisedBedPlantVisualStage({
                    generation: plantGeneration,
                    plantDefinition,
                    plantStatus: field.plantStatus,
                });
                const fieldPosition = getFieldPosition({
                    blockIndex,
                    blockPosition: block.position,
                    orientation,
                    positionIndex: field.positionIndex - blockOffset,
                });
                const approximatePlantHeight =
                    getApproximatePlantHeight(plantDefinition) *
                    plantInstanceScale;
                const instances: RaisedBedGeneratedPlantBatchInstance[] = [];

                for (let index = 0; index < totalPlants; index += 1) {
                    const slotX =
                        Math.floor(index / safePlantsPerRow) *
                            seedLayout.multiplier -
                        safePlantsPerRow * seedLayout.offset;
                    const slotZ =
                        (index % safePlantsPerRow) * seedLayout.multiplier -
                        safePlantsPerRow * seedLayout.offset;

                    instances.push({
                        generation: visualStage.generation,
                        fieldKey: getFieldRenderKey(block.blockId, field),
                        position: [
                            fieldPosition[0] + slotX,
                            fieldPosition[1] + 0.02,
                            fieldPosition[2] + slotZ,
                        ],
                        scale: plantInstanceScale,
                        raisedBedId: raisedBed.id,
                        seed: `${block.blockId}:${plantSortId}:${field.positionIndex}:${index}`,
                    });
                }

                fields.push({
                    approximatePlantHeight,
                    blockId: block.blockId,
                    definition: plantDefinition,
                    fieldKey: getFieldRenderKey(block.blockId, field),
                    instances,
                    position: fieldPosition,
                    raisedBedId: raisedBed.id,
                    renderVariant: `${resolvedPlantPreset.plantType}:${supported ? 'supported' : 'free'}:${visualStage.key}`,
                    visualStage,
                });
            }
        }

        for (const raisedBed of currentGarden.raisedBeds) {
            if (raisedBed.status === 'abandoned') {
                continue;
            }

            const orientation = raisedBed.orientation ?? 'vertical';
            const raisedBedBlocks = blocks
                .filter((block) => block.blockId === raisedBed.blockId)
                .sort((left, right) => left.blockIndex - right.blockIndex);
            if (raisedBedBlocks.length === 0) {
                continue;
            }

            const fieldPositionByIndex = new Map<
                number,
                readonly [number, number, number]
            >();
            const blockIdByPositionIndex = new Map<number, string>();
            for (const sceneBlock of raisedBedBlocks) {
                const blockIndex = sceneBlock.blockIndex;
                const blockOffset = Math.max(1 - blockIndex, 0) * 9;
                for (
                    let localPositionIndex = 0;
                    localPositionIndex < 9;
                    localPositionIndex += 1
                ) {
                    const positionIndex = blockOffset + localPositionIndex;
                    fieldPositionByIndex.set(
                        positionIndex,
                        getFieldPosition({
                            blockIndex,
                            blockPosition: sceneBlock.position,
                            orientation,
                            positionIndex: localPositionIndex,
                        }),
                    );
                    blockIdByPositionIndex.set(
                        positionIndex,
                        sceneBlock.blockId,
                    );
                }
            }

            const selectedPlantings = buildAdvancedSowingGardenPlantingVisuals(
                readRaisedBedPlantings(raisedBed),
                raisedBedBlocks.length * 9,
            );
            for (const planting of selectedPlantings) {
                const layout = buildAdvancedSowingPlantVisualLayout({
                    fieldPositionByIndex,
                    planting,
                });
                const anchorBlockId = blockIdByPositionIndex.get(
                    planting.anchorPositionIndex,
                );
                if (!layout || !anchorBlockId) {
                    continue;
                }

                const sort = sortData?.find(
                    (item) => item.id === planting.plantSortId,
                );
                // Catalogue labels select the existing visual archetype only.
                // Density, count, footprint, and growth all come from the
                // persisted planting snapshot and lifecycle projection above.
                const resolvedPlantPreset = resolveInGamePlantPreset([
                    sort?.name,
                    sort?.plantName,
                    sort?.latinName,
                    isMock || isSandbox
                        ? mockPlantPresetLabelsBySortId[planting.plantSortId]
                        : undefined,
                ]);
                if (!resolvedPlantPreset) {
                    continue;
                }

                const plantInstanceScale = getInGamePlantInstanceScale(
                    resolvedPlantPreset,
                    planting.plantsPerAxis,
                );
                const plantDefinition = getInGamePlantDefinition(
                    resolvedPlantPreset,
                    false,
                );
                const visualStage = resolveAdvancedSowingPlantVisualStage({
                    lifecycleStatus: planting.lifecycleStatus,
                    plantDefinition,
                });
                if (!visualStage) {
                    continue;
                }
                const fieldKey = `advanced-sowing:${raisedBed.id.toString()}:${planting.id.toString()}`;
                const instances = layout.instancePositions.map(
                    (
                        position,
                        index,
                    ): RaisedBedGeneratedPlantBatchInstance => ({
                        fieldKey,
                        generation: visualStage.generation,
                        position,
                        raisedBedId: raisedBed.id,
                        scale: plantInstanceScale,
                        seed: `${fieldKey}:${planting.plantSortId.toString()}:${index.toString()}`,
                    }),
                );

                fields.push({
                    approximatePlantHeight:
                        getApproximatePlantHeight(plantDefinition) *
                        plantInstanceScale,
                    blockId: anchorBlockId,
                    definition: plantDefinition,
                    fieldKey,
                    instances,
                    position: layout.centroid,
                    raisedBedId: raisedBed.id,
                    renderVariant: `${resolvedPlantPreset.plantType}:advanced-selected:${visualStage.key}`,
                    visualStage,
                });
            }
        }

        return fields;
    }, [
        blocks,
        cart?.items,
        currentGarden,
        currentTime,
        isMock,
        isSandbox,
        mockGardenProfile,
        operations,
        renderDetails,
        sortData,
    ]);
    const selectedRaisedBedId = useMemo(() => {
        if (!currentGarden || !closeupBlockId) {
            return null;
        }

        return (
            findRaisedBedByBlockId(currentGarden, closeupBlockId)?.id ?? null
        );
    }, [closeupBlockId, currentGarden]);
    const interactingRaisedBedId = useMemo(() => {
        if (!currentGarden || !hoveredBlockId) {
            return null;
        }

        return (
            findRaisedBedByBlockId(currentGarden, hoveredBlockId)?.id ?? null
        );
    }, [currentGarden, hoveredBlockId]);
    const focusActive =
        selectedRaisedBedId !== null &&
        (view === 'closeup' || closeupCameraActive);
    const spriteAtlas = useMemo(() => createPlantSpriteAtlas(), []);
    useEffect(() => () => spriteAtlas.dispose(), [spriteAtlas]);
    // Collect changes from every card batch after the priority-90 camera
    // updates. A scene shares one sheet, including pending 3D promotions.
    useSceneFrameJob(({ renderer }) => spriteAtlas.flushUploads(renderer), {
        priority: 91,
    });
    const generatedPlantInstanceCount = useMemo(
        () =>
            generatedFields.reduce(
                (total, field) => total + field.instances.length,
                0,
            ),
        [generatedFields],
    );
    const legacyDetailBudget =
        mockGardenProfile === 'high-target' &&
        resolveLegacyGeneratedPlantDetailBudget(
            typeof window === 'undefined' ? undefined : window.location.search,
        );
    const policy = getGeneratedPlantDetailPolicy(quality.tier);
    const { detailBudget, lodByFieldKey: lods } = useGeneratedPlantFieldLods({
        detailInstanceBudget: legacyDetailBudget
            ? generatedPlantInstanceCount
            : policy.instanceBudget,
        focusActive,
        generatedFields,
        interactingRaisedBedId,
        legacyDetailBudget,
        nearPixels: policy.nearPixels,
        promotionsPerFrame: policy.promotionsPerFrame,
        selectedRaisedBedId,
    });
    const detailTransitionTotalsRef = useRef({
        evicted: 0,
        promoted: 0,
        released: 0,
    });
    const lastAccumulatedDetailBudgetRef =
        useRef<GeneratedPlantDetailBudgetStats | null>(null);
    // biome-ignore lint/correctness/useExhaustiveDependencies: transition totals are scoped to the active garden fixture.
    useEffect(() => {
        detailTransitionTotalsRef.current = {
            evicted: 0,
            promoted: 0,
            released: 0,
        };
        lastAccumulatedDetailBudgetRef.current = null;
    }, [currentGarden?.id, mockGardenProfile]);
    useEffect(() => {
        if (lastAccumulatedDetailBudgetRef.current === detailBudget) {
            return;
        }

        detailTransitionTotalsRef.current.evicted +=
            detailBudget.evictedBedCount;
        detailTransitionTotalsRef.current.promoted +=
            detailBudget.promotedBedCount;
        detailTransitionTotalsRef.current.released +=
            detailBudget.releasedBedCount;
        lastAccumulatedDetailBudgetRef.current = detailBudget;
    }, [detailBudget]);
    useEffect(() => {
        const sessionId = getGeneratedPlantProfileSessionId();
        if (sessionId === null) {
            return;
        }

        recordGeneratedPlantProfileFields(
            generatedFields.map((field) => {
                const lod = lods.get(field.fieldKey);
                return {
                    fieldKey: field.fieldKey,
                    instanceCount: field.instances.length,
                    lodLevel: lod?.level ?? 'far',
                    raisedBedId: field.raisedBedId,
                    visible: lod?.visible ?? false,
                };
            }),
            sessionId,
        );
    }, [generatedFields, lods]);
    const previousDetailedBatchesRef = useRef<
        readonly GeneratedPlantBatch[] | undefined
    >(undefined);
    const previousClusterBatchesRef = useRef<
        readonly GeneratedPlantClusterBatch[] | undefined
    >(undefined);
    const compiledBatches = useMemo(() => {
        const detailedBatchMap = new Map<string, GeneratedPlantBatch>();
        const clusterBatchMap = new Map<string, GeneratedPlantClusterBatch>();

        for (const field of generatedFields) {
            const lod = lods.get(field.fieldKey);
            if (!lod?.visible) {
                continue;
            }

            const focused =
                focusActive && field.raisedBedId === selectedRaisedBedId;
            if (lod.level !== 'near') {
                const batchKey = lod.level;
                const clusterBatch = clusterBatchMap.get(batchKey);
                const clusterField = {
                    definition: field.definition,
                    fieldKey: field.fieldKey,
                    flowerGrowth: field.visualStage.flowerGrowth,
                    fruitGrowth: field.visualStage.fruitGrowth,
                    instances: field.instances,
                    renderVariant: field.renderVariant,
                    showFlowers: field.visualStage.showFlowers,
                    showProduce: field.visualStage.showProduce,
                } satisfies RaisedBedGeneratedPlantClusterField;

                if (clusterBatch) {
                    clusterBatch.fields.push(clusterField);
                } else {
                    clusterBatchMap.set(batchKey, {
                        batchKey,
                        fields: [clusterField],
                        lodLevel: lod.level,
                        signature: '',
                    });
                }
                continue;
            }

            const batchKey = getGeneratedPlantBatchKey({
                focused,
                lodLevel: 'near',
                plantType: field.renderVariant,
                raisedBedId: field.raisedBedId,
            });
            let batch = detailedBatchMap.get(batchKey);

            if (!batch) {
                batch = {
                    batchKey,
                    definition: field.definition,
                    instances: [],
                    lodLevel: 'near',
                    signature: '',
                    taskPriority: focused
                        ? 'focused'
                        : focusActive
                          ? 'background'
                          : 'normal',
                    visualStage: field.visualStage,
                };
                detailedBatchMap.set(batchKey, batch);
            }

            batch.instances.push(...field.instances);
        }

        return {
            clusterBatches: Array.from(clusterBatchMap.values(), (batch) => ({
                ...batch,
                signature: [
                    batch.lodLevel,
                    ...batch.fields.flatMap((field) => [
                        field.fieldKey,
                        field.definition.name,
                        field.renderVariant,
                        ...field.instances.map(
                            getGeneratedPlantInstanceSignature,
                        ),
                    ]),
                ].join('|'),
            })),
            detailedBatches: Array.from(detailedBatchMap.values(), (batch) => ({
                ...batch,
                signature: [
                    batch.lodLevel,
                    batch.definition.name,
                    batch.taskPriority,
                    batch.visualStage.key,
                    batch.visualStage.flowerGrowth,
                    batch.visualStage.fruitGrowth,
                    batch.visualStage.showFlowers,
                    batch.visualStage.showProduce,
                    ...batch.instances.map(getGeneratedPlantInstanceSignature),
                ].join('|'),
            })),
        };
    }, [focusActive, generatedFields, lods, selectedRaisedBedId]);
    const detailedBatches = useMemo(() => {
        const reconciled = reconcileGeneratedPlantBatches(
            previousDetailedBatchesRef.current,
            compiledBatches.detailedBatches,
        );
        previousDetailedBatchesRef.current = reconciled;
        return reconciled;
    }, [compiledBatches.detailedBatches]);
    const clusterBatches = useMemo(() => {
        const reconciled = reconcileGeneratedPlantBatches(
            previousClusterBatchesRef.current,
            compiledBatches.clusterBatches,
        );
        previousClusterBatchesRef.current = reconciled;
        return reconciled;
    }, [compiledBatches.clusterBatches]);
    const generatedPlantBatchCount =
        detailedBatches.length + clusterBatches.length;
    const representationCounts = useMemo(() => {
        const counts = {
            farFields: 0,
            farInstances: 0,
            midFields: 0,
            midInstances: 0,
            nearFields: 0,
            nearInstances: 0,
        };

        for (const field of generatedFields) {
            const lod = lods.get(field.fieldKey);
            if (!lod?.visible) {
                continue;
            }

            const fieldKey = `${lod.level}Fields` as const;
            const instanceKey = `${lod.level}Instances` as const;
            counts[fieldKey] += 1;
            counts[instanceKey] += field.instances.length;
        }

        return counts;
    }, [generatedFields, lods]);
    const highTargetOperationVisuals =
        mockGardenProfile === 'high-target' &&
        resolveHighTargetOperationVisualsEnabled(
            typeof window === 'undefined' ? undefined : window.location.search,
        );
    useEffect(() => {
        updateGameProfileMetadata({
            generatedPlantBatchCount,
            generatedPlantDetailAdmittedBedCount: detailBudget.admittedBedCount,
            generatedPlantDetailAdmittedInstanceCount:
                detailBudget.admittedInstanceCount,
            generatedPlantDetailBudgetInstanceCount:
                detailBudget.instanceBudget,
            generatedPlantDetailDemotedBedCount: detailBudget.demotedBedCount,
            generatedPlantDetailEvictedBedCount: detailBudget.evictedBedCount,
            generatedPlantDetailOverflowInstanceCount:
                detailBudget.overflowInstanceCount,
            generatedPlantDetailPromotedBedCount: detailBudget.promotedBedCount,
            generatedPlantDetailRequestedBedCount:
                detailBudget.requestedBedCount,
            generatedPlantDetailRequestedInstanceCount:
                detailBudget.requestedInstanceCount,
            generatedPlantDetailRetainedBedCount: detailBudget.retainedBedCount,
            generatedPlantDetailTransitionCount:
                detailTransitionTotalsRef.current.evicted +
                detailTransitionTotalsRef.current.promoted +
                detailTransitionTotalsRef.current.released,
            generatedPlantDetailUsedBudgetInstanceCount:
                detailBudget.usedBudgetInstanceCount,
            generatedPlantFarFieldCount: representationCounts.farFields,
            generatedPlantFarInstanceCount: representationCounts.farInstances,
            generatedPlantFieldCount: generatedFields.length,
            generatedPlantInstanceCount,
            generatedPlantMidFieldCount: representationCounts.midFields,
            generatedPlantMidInstanceCount: representationCounts.midInstances,
            generatedPlantNearFieldCount: representationCounts.nearFields,
            generatedPlantNearInstanceCount: representationCounts.nearInstances,
            generatedPlantExpectedInstanceCount:
                mockGardenProfile === 'high-target'
                    ? highTargetOperationVisuals
                        ? getHighTargetOperationVisualFixtureCounts()
                              .generatedPlantInstanceCount
                        : getHighTargetMockGardenPlantInstanceCount()
                    : undefined,
            generatedPlantVisibleFieldCount: generatedFields.filter(
                (field) => lods.get(field.fieldKey)?.visible === true,
            ).length,
            generatedPlantVisibleInstanceCount: generatedFields.reduce(
                (total, field) =>
                    lods.get(field.fieldKey)?.visible === true
                        ? total + field.instances.length
                        : total,
                0,
            ),
        });
    }, [
        detailBudget,
        generatedPlantBatchCount,
        generatedFields,
        generatedPlantInstanceCount,
        highTargetOperationVisuals,
        lods,
        mockGardenProfile,
        representationCounts,
    ]);

    if (!renderDetails || generatedPlantBatchCount === 0) {
        return null;
    }

    return (
        <group
            name={`RaisedBedGeneratedPlantFieldBatches:batches:${generatedPlantBatchCount.toString()}`}
        >
            {detailedBatches.map((batch) => (
                <MemoRaisedBedGeneratedPlantBatch
                    atlas={spriteAtlas}
                    key={batch.batchKey}
                    definition={batch.definition}
                    instances={batch.instances}
                    geometryDetail={resolvePlantGeometryDetail(
                        quality.tier,
                        batch.taskPriority === 'focused',
                    )}
                    lodLevel={batch.lodLevel}
                    flowerGrowth={batch.visualStage.flowerGrowth}
                    fruitGrowth={batch.visualStage.fruitGrowth}
                    showFlowers={batch.visualStage.showFlowers}
                    showProduce={batch.visualStage.showProduce}
                    shaderPrewarmVariantKey={
                        quality.shadows ? 'shadows' : 'without-shadows'
                    }
                    taskPriority={batch.taskPriority}
                />
            ))}
            {clusterBatches.map((batch) => (
                <MemoRaisedBedGeneratedPlantClusterBatch
                    key={batch.batchKey}
                    atlas={spriteAtlas}
                    batchKey={batch.batchKey}
                    fields={batch.fields}
                    lodLevel={batch.lodLevel}
                />
            ))}
        </group>
    );
}
