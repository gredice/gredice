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
import { usePlantSceneDetails } from '../../GameSceneDetailContext';
import type { GeneratedPlantTaskPriority } from '../../generators/plant/hooks/generatedPlantTaskScheduler';
import { usePlantStyle } from '../../generators/plant/hooks/usePlantStyle';
import { getLivingPlantDefinition } from '../../generators/plant/lib/deadPlantDefinition';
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
import { usePlantShaderBackgroundPrewarm } from '../../generators/plant/PlantShaderPrewarm';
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
import {
    useSceneRenderRequest,
    useSceneScheduleDeadlineAfter,
} from '../../scene/SceneTime';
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
    FIELD_VISIBILITY_MARGIN,
    GeneratedPlantCardRetention,
    type GeneratedPlantFieldLodState,
    getPlantDrawLevel,
} from './generatedPlantCardRetention';
import {
    allocateGeneratedPlantDetailBudget,
    type GeneratedPlantDetailBudgetRequest,
    type GeneratedPlantDetailBudgetStats,
    getGeneratedPlantDetailPolicy,
    resolveLegacyGeneratedPlantDetailBudget,
} from './generatedPlantDetailBudget';
import {
    type GeneratedPlantCardField,
    getGeneratedPlantDefinitionSignature,
    getGeneratedPlantFieldSignatures,
} from './generatedPlantFieldCards';
import {
    buildGeneratedPlantRaisedBedBounds,
    getGeneratedPlantBatchKey,
    getPlantFocusCoverage,
    isGeneratedPlantRaisedBedGroupVisible,
    projectGeneratedPlantSize,
    resolveGeneratedPlantFieldLod,
} from './generatedPlantFieldLod';
import {
    RaisedBedGeneratedPlantBatch,
    type RaisedBedGeneratedPlantBatchInstance,
} from './RaisedBedGeneratedPlantBatch';
import { RaisedBedGeneratedPlantClusterBatch } from './RaisedBedGeneratedPlantClusterBatch';
import { mockPlantPresetLabelsBySortId } from './RaisedBedPlantField';
import { resolveRaisedBedProtectiveCoverPositions } from './raisedBedAgrotextileRewards';
import {
    getRaisedBedPlantCondition,
    type RaisedBedPlantLifeField,
    type RaisedBedPlantVisualStage,
    resolveRaisedBedPlantLife,
    resolveRaisedBedPlantVisualStage,
    shouldRenderRaisedBedPlant,
} from './raisedBedPlantVisualStatus';
import { resolveRaisedBedSupportPositions } from './raisedBedSupportRewards';

export interface RaisedBedGeneratedPlantFieldBatchBlock {
    blockId: string;
    blockIndex: number;
    position: readonly [number, number, number];
}

type DisplayedRaisedBedField = RaisedBedPlantLifeField & {
    id?: number | string;
    positionIndex: number;
    plantSortId: number | null | undefined;
    plantSowDate?: string | null;
};

type GeneratedPlantField = GeneratedPlantCardField & {
    approximatePlantHeight: number;
    blockId: string;
    position: readonly [number, number, number];
    raisedBedId: number;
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
    fields: GeneratedPlantCardField[];
    lodLevel: Exclude<PlantLodLevel, 'near'>;
    signature: string;
};

type GeneratedPlantRaisedBedGroup = {
    bounds: THREE.Sphere;
    fields: GeneratedPlantField[];
    raisedBedId: number;
};

type GeneratedPlantFieldLodSnapshot = {
    focusedRaisedBedId: number | null;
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
    // A crop keeps the detail it had alive when it dies. Its remains lie
    // lower, and measured by them it would drop to the plain far shape
    // while the living crops beside it are still drawn in full.
    const summary = buildApproximatePlantLodSummary({
        flowerGrowth,
        fruitGrowth,
        generation: instance.generation,
        plantDefinition: getLivingPlantDefinition(field.definition),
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

function getGeneratedFieldMargin({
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
        return 0;
    }

    const plantMargin = Math.max(approximatePlantHeight, 0.25) / viewportHeight;
    return (
        Math.max(Math.abs(projectedPosition.x), Math.abs(projectedPosition.y)) -
        1 -
        plantMargin * 2
    );
}

// Visibility is an observation of the exact camera frame. It can change
// without anything changing in the resident card buffers or React tree.
function publishFieldVisibility(
    fields: readonly GeneratedPlantField[],
    lods: ReadonlyMap<string, GeneratedPlantFieldLodState>,
    sessionId: number | null,
) {
    const counts = {
        farFields: 0,
        farInstances: 0,
        midFields: 0,
        midInstances: 0,
        nearFields: 0,
        nearInstances: 0,
    };
    for (const field of fields) {
        const lod = lods.get(field.fieldKey);
        if (!lod?.visible) continue;
        counts[`${lod.level}Fields`] += 1;
        counts[`${lod.level}Instances`] += field.instances.length;
    }
    updateGameProfileMetadata({
        generatedPlantFarFieldCount: counts.farFields,
        generatedPlantFarInstanceCount: counts.farInstances,
        generatedPlantMidFieldCount: counts.midFields,
        generatedPlantMidInstanceCount: counts.midInstances,
        generatedPlantNearFieldCount: counts.nearFields,
        generatedPlantNearInstanceCount: counts.nearInstances,
        generatedPlantVisibleFieldCount:
            counts.farFields + counts.midFields + counts.nearFields,
        generatedPlantVisibleInstanceCount:
            counts.farInstances + counts.midInstances + counts.nearInstances,
    });

    if (sessionId !== null) {
        recordGeneratedPlantProfileFields(
            fields.map((field) => {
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
    }
}

function useGeneratedPlantFieldLods({
    allowCardRetention,
    atlasCapacity,
    detailInstanceBudget,
    focusActive,
    generatedFields,
    interactingRaisedBedId,
    legacyDetailBudget,
    nearPixels,
    promotionsPerFrame,
    selectedRaisedBedId,
}: {
    allowCardRetention: boolean;
    atlasCapacity: number;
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
            focusedRaisedBedId: null,
            detailBudget: allocateGeneratedPlantDetailBudget([], {
                instanceBudget: detailInstanceBudget,
            }).stats,
            lodByFieldKey: new Map(),
        }));
    const retention = useMemo(() => new GeneratedPlantCardRetention(), []);
    const latest = useRef<{
        fields: readonly GeneratedPlantField[] | null;
        sessionId: number | null;
        snapshot: GeneratedPlantFieldLodSnapshot;
    }>({ fields: null, sessionId: null, snapshot: lodSnapshot });

    const approaching = useGameState(
        (state) => state.view === 'closeup' && !state.closeupCameraSettled,
    );
    const schedule = useSceneScheduleDeadlineAfter();
    const covered = useMemo(() => {
        if (
            !approaching ||
            !gameCamera ||
            !focusActive ||
            selectedRaisedBedId === null ||
            legacyDetailBudget ||
            !schedule ||
            (lodSnapshot.focusedRaisedBedId !== null &&
                lodSnapshot.focusedRaisedBedId !== selectedRaisedBedId)
        )
            return null;
        return getPlantFocusCoverage(
            raisedBedGroups,
            selectedRaisedBedId,
            lodSnapshot.lodByFieldKey,
            getPlantFieldExtent,
        );
    }, [
        approaching,
        schedule,
        gameCamera,
        focusActive,
        selectedRaisedBedId,
        legacyDetailBudget,
        lodSnapshot,
        raisedBedGroups,
    ]);

    const updateLods = useCallback(
        (advance = false, release = false) => {
            const frame = readCameraFrame();
            evaluatedFrameRef.current = { frame, version: frame.version };
            const profileSessionId = getGeneratedPlantProfileSessionId();
            const profileActive = profileSessionId !== null;
            const last = latest.current;
            if (
                !release &&
                covered &&
                last.snapshot.focusedRaisedBedId ===
                    lodSnapshot.focusedRaisedBedId &&
                last.fields === generatedFields &&
                last.sessionId === profileSessionId &&
                covered(frame)
            ) {
                pendingPromotions.current = false;
                return;
            }
            retention.begin(
                frame,
                allowCardRetention && gardenAvatarView === 'overview'
                    ? generatedFields
                    : null,
                performance.now(),
            );
            const previousLods = last.snapshot.lodByFieldKey;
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
            let visibleSpriteRequests = 0;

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
                    const previous = previousLods.get(field.fieldKey);
                    const currentLevel = previous?.requestedLevel ?? 'far';
                    let visible = groupVisible;
                    let retained: GeneratedPlantFieldLodState['retained'];
                    let projectedPixels = 0;
                    let requestedLevel: PlantLodLevel = 'far';
                    if (groupVisible) {
                        if (profileActive) evaluatedFieldCount++;
                        worldPosition.set(...field.position);
                        if (!focused) {
                            if (profileActive) fieldProjectionTestCount++;
                            const margin = getGeneratedFieldMargin({
                                approximatePlantHeight:
                                    field.approximatePlantHeight,
                                frame,
                                projectedPosition,
                                viewportHeight,
                                worldPosition,
                            });
                            visible = margin <= FIELD_VISIBILITY_MARGIN;
                            if (!visible) {
                                retained = retention.retain(
                                    previous,
                                    margin,
                                    field.instances.length,
                                );
                            }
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
                    if (requestedLevel !== 'far')
                        visibleSpriteRequests += field.instances.length;
                    nextLodByFieldKey.set(field.fieldKey, {
                        level: requestedLevel,
                        requestedLevel,
                        visible,
                        retained,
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
            const snapshot = {
                focusedRaisedBedId: focusActive ? selectedRaisedBedId : null,
                detailBudget: allocation.stats,
                lodByFieldKey: nextLodByFieldKey,
            };
            let visibilityChanged =
                last.fields !== generatedFields ||
                last.sessionId !== profileSessionId;
            let drawChanged = previousLods.size !== nextLodByFieldKey.size;
            const spritesFit = retention.spritesFit(
                visibleSpriteRequests,
                atlasCapacity,
            );
            for (const [key, next] of nextLodByFieldKey) {
                if (!spritesFit && next.retained === 'mid')
                    next.retained = undefined;
                const previous = previousLods.get(key);
                if (
                    !previous ||
                    previous.visible !== next.visible ||
                    previous.level !== next.level
                ) {
                    visibilityChanged = true;
                }
                if (
                    !previous ||
                    getPlantDrawLevel(previous) !== getPlantDrawLevel(next)
                ) {
                    drawChanged = true;
                }
            }
            latest.current = {
                fields: generatedFields,
                sessionId: profileSessionId,
                snapshot,
            };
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

            if (visibilityChanged) {
                publishFieldVisibility(
                    generatedFields,
                    nextLodByFieldKey,
                    profileSessionId,
                );
            }
            if (
                drawChanged ||
                snapshot.focusedRaisedBedId !==
                    last.snapshot.focusedRaisedBedId ||
                !areDetailBudgetStatsEqual(
                    last.snapshot.detailBudget,
                    allocation.stats,
                )
            ) {
                setLodSnapshot(snapshot);
            }
        },
        [
            allowCardRetention,
            atlasCapacity,
            camera,
            covered,
            lodSnapshot.focusedRaisedBedId,
            detailInstanceBudget,
            gardenAvatarView,
            generatedFields,
            retention,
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
        if (!gameCamera) {
            updateLods();
            return;
        }

        // The rig delivers its current snapshot synchronously on subscribe.
        const unsubscribe = gameCamera.subscribe(() => updateLods());
        // Leave the first few camera frames free. Promote the selected
        // plants while still zoomed out. A second deadline releases the
        // background even if an interrupted move never reports settlement.
        const cancel = covered
            ? schedule?.(
                  'raised-bed-plant-focus',
                  lodSnapshot.focusedRaisedBedId === null ? 72 : 1500,
                  () => updateLods(false, true),
              )
            : undefined;
        return () => {
            unsubscribe();
            cancel?.();
        };
    }, [
        covered,
        gameCamera,
        lodSnapshot.focusedRaisedBedId,
        schedule,
        updateLods,
    ]);

    useSceneFrameJob(
        () => {
            const zoomingOut = camera.zoom < previousFrameZoom.current;
            previousFrameZoom.current = camera.zoom;
            // Drop offscreen buffers and atlas pins after motion settles.
            // Reuse a scheduled frame rather than waking a dormant scene.
            const releaseCards = retention.expired();
            // Overview changes already publish through the camera subscription.
            // Avatar movement writes the camera directly and needs this fallback.
            if (
                !releaseCards &&
                !pendingPromotions.current &&
                gameCamera &&
                gardenAvatarView === 'overview'
            )
                return;
            const frame = readCameraFrame();
            if (
                !releaseCards &&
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
    const { data: garden } = useCurrentGarden();
    const { currentGarden, includePendingCartPlants, renderDetails, visuals } =
        usePlantSceneDetails(garden);
    const operationsQuery = useOperations();
    const { data: operations } = operationsQuery;
    const isMock = useGameState((state) => state.isMock);
    const mockGardenProfile = useGameState((state) => state.mockGardenProfile);
    const plantStyle = usePlantStyle();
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
        visuals ? null : garden,
        cart,
        !visuals && !isMock && renderDetails && blocks.length > 0,
    );
    useGardenInitialQuery(sortQuery);
    const sortData = visuals ?? sortQuery.data;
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
                        plantCycles: field.plantCycles,
                        plantDeadDate: field.plantDeadDate,
                        plantLastLivingStatus: field.plantLastLivingStatus,
                        plantReadyDate: field.plantReadyDate,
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
                const plantLife = resolveRaisedBedPlantLife(field, currentTime);
                const plantGeneration = calculateInGamePlantGeneration({
                    currentTime: plantLife.grownUntil,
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
                    plantStatus: plantLife.status,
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
                    plantStyle,
                    plantLife.condition,
                );
                const visualStage = resolveRaisedBedPlantVisualStage({
                    generation: plantGeneration,
                    plantDefinition,
                    plantStatus: plantLife.status,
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
                    plantStyle,
                    getRaisedBedPlantCondition(planting.lifecycleStatus),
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
        plantStyle,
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
    const atlasCapacity = useMemo(
        () => spriteAtlas.getStats().capacity,
        [spriteAtlas],
    );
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
    const {
        detailBudget,
        lodByFieldKey: lods,
        focusedRaisedBedId,
    } = useGeneratedPlantFieldLods({
        allowCardRetention:
            !legacyDetailBudget &&
            view === 'normal' &&
            !closeupCameraActive &&
            selectedRaisedBedId === null,
        atlasCapacity,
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
            const level = getPlantDrawLevel(lods.get(field.fieldKey));
            if (!level) continue;

            const signatures = getGeneratedPlantFieldSignatures(field);
            if (level !== 'near') {
                const batchKey = level;
                let clusterBatch = clusterBatchMap.get(batchKey);
                if (!clusterBatch) {
                    clusterBatch = {
                        batchKey,
                        fields: [],
                        lodLevel: level,
                        signature: level,
                    };
                    clusterBatchMap.set(batchKey, clusterBatch);
                }
                clusterBatch.fields.push(field);
                clusterBatch.signature += `|${signatures.cluster}`;
                continue;
            }

            const focused = field.raisedBedId === focusedRaisedBedId;
            const batchKey = getGeneratedPlantBatchKey({
                focused,
                lodLevel: 'near',
                plantType: field.renderVariant,
                raisedBedId: field.raisedBedId,
            });
            let batch = detailedBatchMap.get(batchKey);

            if (!batch) {
                const taskPriority = focused
                    ? 'focused'
                    : focusedRaisedBedId !== null
                      ? 'background'
                      : 'normal';
                batch = {
                    batchKey,
                    definition: field.definition,
                    instances: [],
                    lodLevel: 'near',
                    signature: [
                        'near',
                        getGeneratedPlantDefinitionSignature(field.definition),
                        taskPriority,
                        field.visualStage.key,
                        field.visualStage.flowerGrowth,
                        field.visualStage.fruitGrowth,
                        field.visualStage.showFlowers,
                        field.visualStage.showProduce,
                    ].join('|'),
                    taskPriority,
                    visualStage: field.visualStage,
                };
                detailedBatchMap.set(batchKey, batch);
            }

            batch.instances.push(...field.instances);
            if (field.instances.length)
                batch.signature += `|${signatures.instances}`;
        }

        return {
            clusterBatches: Array.from(clusterBatchMap.values()),
            detailedBatches: Array.from(detailedBatchMap.values()),
        };
    }, [focusedRaisedBedId, generatedFields, lods]);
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
    usePlantShaderBackgroundPrewarm(
        renderDetails && generatedPlantBatchCount > 0,
    );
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
            generatedPlantFieldCount: generatedFields.length,
            generatedPlantInstanceCount,
            generatedPlantExpectedInstanceCount:
                mockGardenProfile === 'high-target'
                    ? highTargetOperationVisuals
                        ? getHighTargetOperationVisualFixtureCounts()
                              .generatedPlantInstanceCount
                        : getHighTargetMockGardenPlantInstanceCount()
                    : undefined,
        });
    }, [
        detailBudget,
        generatedPlantBatchCount,
        generatedFields,
        generatedPlantInstanceCount,
        highTargetOperationVisuals,
        mockGardenProfile,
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
