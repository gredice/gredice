'use client';

import type { GameCameraSnapshot } from '../controls/GameCameraRigApi';
import type { FaunaSimulationProfileStats } from '../entities/animals/faunaSimulationProfile';
import type { FaunaWorldStats } from '../entities/animals/faunaWorld';
import type { PlantInstanceBufferMetricsSnapshot } from '../generators/plant/lib/plantInstanceBufferMetrics';
import type { PlantSpriteAtlas } from '../generators/plant/lib/plantSpriteAtlas';
import type { CameraFrame } from '../spatial/cameraFrame';
import type { GardenSpatialIndex } from '../spatial/GardenSpatialIndex';
import type { ChunkCompilerMetrics } from './compiler/chunkCompilerMetrics';
import type { StaticRenderPacketMetrics } from './compiler/staticRenderPackets';
import type {
    GameRuntimeSchedulerFrequentProfileSnapshot,
    GameRuntimeSchedulerSnapshot,
} from './GameRuntimeScheduler';
import type { GameQualityProfileTier } from './gameQuality';
import type { SharedGardenMaterialMetrics } from './gardenMaterials';
import type { GameAssetLoadSchedulerSnapshot } from './resources/gameAssetLoadScheduler';
import type { GameResourceCacheSnapshot } from './resources/gameResourceCache';
import type {
    GardenSceneLifecycleSnapshot,
    GardenSceneManifestProfile,
} from './resources/gardenSceneLifecycle';

export type GeneratedPlantProfilePartCounts = {
    billboardInstances: number;
    compactLeafInstances: number;
    flowers: number;
    leafTriangles: number;
    leaves: number;
    produce: number;
    shadowCasterSubmissions: number;
    shadowPrimitiveInstances: number;
    stems: number;
    thorns: number;
};

export type GeneratedPlantProfileRenderCounts = {
    detailedFields: number;
    detailedPlantInstances: number;
    farFields: number;
    farPlantInstances: number;
    invisibleFields: number;
    invisiblePlantInstances: number;
    midFields: number;
    midPlantInstances: number;
    nearFields: number;
    nearPlantInstances: number;
    parts: GeneratedPlantProfilePartCounts;
    pendingNearFields: number;
    pendingNearPlantInstances: number;
    totalFields: number;
    totalPlantInstances: number;
};

export type GeneratedPlantShaderPrewarmStatus =
    | 'cancelled'
    | 'compiling'
    | 'failed'
    | 'idle'
    | 'ready'
    | 'scheduled'
    | 'timed-out';

export type GeneratedPlantShaderProgramDiagnostic = {
    cacheKeyHash: string;
    id: number;
    name: string;
};

export type GeneratedPlantProfilePipelineCounts = {
    packedWorker: {
        buildCount: number;
        buildDurationMaxMs: number;
        buildDurationTotalMs: number;
        observed: boolean;
        packingDurationMaxMs: number;
        packingDurationTotalMs: number;
        renderDataBuildDurationMaxMs: number;
        renderDataBuildDurationTotalMs: number;
        rootBatchingDurationMaxMs: number;
        rootBatchingDurationTotalMs: number;
        topologyGenerationDurationMaxMs: number;
        topologyGenerationDurationTotalMs: number;
        totalDurationMaxMs: number;
        totalDurationTotalMs: number;
        transferByteLengthMax: number;
        transferByteLengthTotal: number;
        transferCount: number;
    };
    scheduler: {
        activeSubscriberCount: number;
        cancelledSubscriberCount: number;
        completedTaskCount: number;
        deduplicatedSubscriberCount: number;
        deliveredSubscriberCount: number;
        enqueuedTaskCount: number;
        failedTaskCount: number;
        focusedPromotionCount: number;
        focusedQueuedTaskCount: number;
        inFlightTaskCount: number;
        lifetimePeakQueuedTaskCount: number;
        observed: boolean;
        peakQueuedTaskCount: number;
        priorityPromotionCount: number;
        queuedTaskCount: number;
        queuedTaskRemovalCount: number;
        staleResultCount: number;
        startedTaskCount: number;
        submittedSubscriberCount: number;
    };
    shaderPrewarm: {
        deduplicated: boolean | null;
        durationMs: number | null;
        observed: boolean;
        postSwapCompilationCount: number | null;
        postSwapProgramCount: number | null;
        postSwapPrograms: GeneratedPlantShaderProgramDiagnostic[] | null;
        programCountAfter: number | null;
        programCountBefore: number | null;
        programsAfter: GeneratedPlantShaderProgramDiagnostic[] | null;
        readyAtFirstDetailSwap: boolean | null;
        status: GeneratedPlantShaderPrewarmStatus;
    };
    templateCache: {
        entryCount: number;
        estimatedBytes: number;
        evictionCount: number;
        hitCount: number;
        lifetimePeakEstimatedBytes: number;
        maxEntryCount: number;
        maxEstimatedBytes: number;
        missCount: number;
        observed: boolean;
        oversizeSkipCount: number;
        peakEstimatedBytes: number;
        writeCount: number;
    };
};

export type GeneratedPlantProfileSnapshot = {
    active: boolean;
    camera: {
        active: boolean;
        settled: boolean;
        view: 'closeup' | 'normal';
        zoom: number | null;
    };
    error: string | null;
    instanceBuffers: PlantInstanceBufferMetricsSnapshot;
    generation: {
        cancelledTaskCount: number;
        completedTaskCount: number;
        requestedTaskCount: number;
        syncFallbackTaskCount: number;
        workerDurationMaxMs: number;
        workerDurationTotalMs: number;
        workerFailureCount: number;
        workerRequestCount: number;
        workerTaskCount: number;
    };
    lodEvaluation: {
        durationMaxMs: number;
        durationTotalMs: number;
        fieldEvaluationCount: number;
        fieldProjectionTestCount: number;
        groupRejectionCount: number;
        groupTestCount: number;
        updateCount: number;
    };
    milestonesMs: {
        cameraSettled: number | null;
        firstDetailedChunk: number | null;
        firstDetailedField: number | null;
        fullyDetailed: number | null;
        nearIntent: number | null;
        pendingNear: number | null;
    };
    nonSelected: GeneratedPlantProfileRenderCounts;
    pipeline: GeneratedPlantProfilePipelineCounts;
    renderData: {
        activeArchetypeCount: number;
        buildCount: number;
        buildDurationMaxMs: number;
        buildDurationTotalMs: number;
        builtPlantInstanceCount: number;
        detailedPlantInstanceCount: number;
        failedArchetypeCount: number;
        maxArchetypeCountPerBatch: number;
    };
    selected: GeneratedPlantProfileRenderCounts;
    selectedBlockId: string;
    selectedRaisedBedId: number;
    sessionId: number;
};

export type StaticOpaqueSceneCacheState =
    | 'bypass'
    | 'capturing'
    | 'cold'
    | 'disabled'
    | 'ready'
    | 'unsupported';

/** Whether a cache layer's boundaries are cached, live, split, or absent. */
export type StaticOpaqueSceneCacheLayerState =
    | 'absent'
    | 'cached'
    | 'live'
    | 'mixed';

export type StaticOpaqueSceneCacheOcclusionFixtureState =
    | 'arming'
    | 'failed'
    | 'passed'
    | 'verifying';

export type RuntimeFrameLoopProfileTelemetry = GameRuntimeSchedulerSnapshot & {
    sceneTimeSeconds: number;
};

export function createRuntimeFrameLoopProfileTelemetry(): RuntimeFrameLoopProfileTelemetry {
    return {
        activeDeadlineCount: 0,
        activeFixedStepLeaseCount: 0,
        activeLeaseCount: 0,
        activeRenderLeaseCount: 0,
        awaitingFrameReceipt: false,
        callbackPending: false,
        cancelledCallbackCount: 0,
        canvasVisible: false,
        coalescedRenderRequestReasons: [],
        contextAvailable: false,
        deadlineCount: 0,
        deadlineOwners: [],
        deferredWorkCount: 0,
        displayFrameCalibrationCount: 0,
        displayFrameIntervalMs: null,
        disposed: false,
        documentVisible: false,
        effectiveVisible: false,
        fixedStepCount: 0,
        fixedStepFailureCount: 0,
        fixedStepOwners: [],
        hiddenCoalescedRenderRequestCount: 0,
        hiddenDeferredCoalescedRenderRequestCount: 0,
        hiddenDeferredRenderRequestCount: 0,
        invalidationCount: 0,
        invalidationFailureCount: 0,
        leaseAcquiredCount: 0,
        leaseReleasedCount: 0,
        loopActive: false,
        maxDeliveredDeltaMs: 0,
        missedFrameReceiptCount: 0,
        nonessentialHiddenWorkCount: 0,
        ownedInvalidationCount: 0,
        pendingCallbackDueAt: null,
        pendingCallbackKind: 'none',
        pendingFrameReceiptReconciliationWakeupCount: 0,
        postCalibrationFrameWakeupCount: 0,
        productiveWakeupCount: 0,
        renderLeaseOwners: [],
        renderLeaseSummaries: [],
        renderRequestReasons: [],
        requireCanvasVisible: true,
        resumeCount: 0,
        r3fFrameCallbackCount: 0,
        sceneTimeSeconds: 0,
        scheduledCallbackCount: 0,
        suspendCount: 0,
        targetFramesPerSecond: 0,
        retainedTimeoutReconciliationWakeupCount: 0,
        unexpectedNoWorkWakeupCount: 0,
        wakeupCount: 0,
    };
}

/**
 * Exposes an exact scheduler snapshot to profiling readers without copying a
 * deep telemetry object on every frame and scheduler wakeup. A synchronous
 * property-read or structured-clone burst shares one snapshot. The cache stays
 * valid until its queued reset runs, so later sampling observes current state.
 */
export function bindRuntimeFrameLoopProfileTelemetry(
    telemetry: RuntimeFrameLoopProfileTelemetry,
    readSnapshot: () => RuntimeFrameLoopProfileTelemetry,
    scheduleCacheReset: (callback: () => void) => void = (callback) =>
        globalThis.queueMicrotask(callback),
    readFrequentSnapshot?: () => GameRuntimeSchedulerFrequentProfileSnapshot,
) {
    const fields = Object.keys(
        telemetry,
    ) as (keyof RuntimeFrameLoopProfileTelemetry)[];
    let bound = true;
    let cachedSnapshot: RuntimeFrameLoopProfileTelemetry | null = null;
    let cachedFrequentSnapshot: GameRuntimeSchedulerFrequentProfileSnapshot | null =
        null;
    let cacheResetScheduled = false;
    const scheduleReset = () => {
        if (cacheResetScheduled) {
            return;
        }
        cacheResetScheduled = true;
        scheduleCacheReset(() => {
            cachedFrequentSnapshot = null;
            cachedSnapshot = null;
            cacheResetScheduled = false;
        });
    };
    const readCachedSnapshot = () => {
        if (cachedSnapshot === null) {
            cachedSnapshot = readSnapshot();
        }
        scheduleReset();
        return cachedSnapshot;
    };
    const readCachedFrequentSnapshot = () => {
        if (cachedSnapshot !== null) {
            return cachedSnapshot;
        }
        if (cachedFrequentSnapshot === null) {
            cachedFrequentSnapshot =
                readFrequentSnapshot?.() ?? readCachedSnapshot();
        }
        scheduleReset();
        return cachedFrequentSnapshot;
    };
    const readTelemetryField = (
        field: keyof RuntimeFrameLoopProfileTelemetry,
    ) => {
        switch (field) {
            case 'activeLeaseCount':
            case 'activeRenderLeaseCount':
            case 'targetFramesPerSecond':
                return readCachedFrequentSnapshot()[field];
            default:
                return readCachedSnapshot()[field];
        }
    };

    for (const field of fields) {
        Object.defineProperty(telemetry, field, {
            configurable: true,
            enumerable: true,
            get: () => readTelemetryField(field),
        });
    }

    return () => {
        if (!bound) {
            return;
        }
        bound = false;
        const finalSnapshot = readSnapshot();
        cachedFrequentSnapshot = null;
        cachedSnapshot = null;
        for (const field of fields) {
            Object.defineProperty(telemetry, field, {
                configurable: true,
                enumerable: true,
                value: finalSnapshot[field],
                writable: true,
            });
        }
    };
}

export type GameProfileMetadata = {
    matrixProfileCommand?: { count: number; sequence: number; changed: number };
    matrixProfileCommittedSequence?: number;
    matrixProfileDisplayedSequence?: number;
    chunkCompiler?: ChunkCompilerMetrics;
    gardenSceneLifecycle?: GardenSceneLifecycleSnapshot;
    gardenSceneManifest?: GardenSceneManifestProfile;
    sceneAssetLoads?: GameAssetLoadSchedulerSnapshot;
    sceneResourceCache?: GameResourceCacheSnapshot;
    gardenMaterials?: SharedGardenMaterialMetrics;
    renderPackets?: StaticRenderPacketMetrics;
    autumnGroundLeafClusters?: number;
    faunaWorld?: FaunaWorldStats;
    faunaSimulation?: FaunaSimulationProfileStats;
    autumnEntityLeafClusters?: number;
    autumnRustleTargetGain?: number;
    autumnLeafCapacity?: number;
    autumnLeafCount?: number;
    warmPropCount?: number;
    warmPropSmokeCount?: number;
    warmPropCapacity?: number;
    warmPropCrackleGain?: number;
    autumnGustCapacity?: number;
    autumnGustCount?: number;
    autumnGustPeakCount?: number;
    steamEmitterCount?: number;
    steamParticleCount?: number;
    steamParticleCapacity?: number;
    adaptiveHighAmbientFps?: number;
    adaptiveHighCloudUpdateMs?: number;
    adaptiveHighDeclineCount?: number;
    adaptiveHighDprCap?: number;
    adaptiveHighEnabled?: boolean;
    adaptiveHighEwmaMs?: number;
    adaptiveHighFactor?: number;
    adaptiveHighGpuTimerDisjointCount?: number;
    adaptiveHighGpuTimerPendingCount?: number;
    adaptiveHighGpuTimerSupported?: boolean;
    adaptiveHighInteractionActive?: boolean;
    adaptiveHighLevel?: number;
    adaptiveHighLevelDwellMs?: number;
    adaptiveHighLoad?: number;
    adaptiveHighOscillationCount?: number;
    adaptiveHighProfileControlActive?: boolean;
    adaptiveHighProfileControlEnabled?: boolean;
    adaptiveHighProfileControlSampleCount?: number;
    adaptiveHighReason?: string;
    adaptiveHighRecoveryCount?: number;
    adaptiveHighSampleMs?: number;
    adaptiveHighSampleSource?: string;
    adaptiveHighTransitionCount?: number;
    actorGroundingShadowBatchCount?: number;
    actorGroundingShadowCapacity?: number;
    actorGroundingShadowCount?: number;
    actorGroundingShadowDroppedCount?: number;
    actorGroundingShadowPrimaryCasterCount?: number;
    actorGroundingShadowSpeciesCounts?: Record<string, number>;
    actorGroundingShadowUpdateCount?: number;
    actorGroundingShadowVisibleCount?: number;
    animatedCasterShadowRefreshCount?: number;
    /** Garden materials patched for the moving cloud shadows. */
    cloudAttenuationMaterialCount?: number;
    /** How much of the overcast deck shows, 0 to 1. */
    cloudDeckAmount?: number;
    /** Moving cloud shadow ellipses (high 6, medium 4, low 0). */
    cloudProjectedShadowCount?: number;
    /** Separate clouds in the top band (high 10, medium 7, low 4). */
    cloudVisualCount?: number;
    dprCap?: number;
    groundDecorationAtlasEstimatedGpuBytes?: number;
    groundDecorationAtlasPageCount?: number;
    groundDecorationChunkCount?: number;
    groundDecorationCount?: number;
    groundDecorationDensity?: number;
    groundDecorationsEnabled?: boolean;
    terrainDetails?: {
        calls: number;
        triangles: number;
        swamp: number;
        sand: number;
        soil: number;
        stone: number;
    };
    groundDecorationVisibleCount?: number;
    meadowEnabled?: boolean;
    meadowVisibleChunks?: number;
    meadowVisibleClumps?: number;
    meadowTriangles?: number;
    hoverOutlineActiveTargetCount?: number;
    hoverOutlineAllocatedHeight?: number;
    hoverOutlineAllocatedPixelCount?: number;
    hoverOutlineAllocatedWidth?: number;
    hoverOutlineAllocationEstimatedBytes?: number;
    hoverOutlineCompositePassCount?: number;
    hoverOutlineCropClippedCount?: number;
    hoverOutlineCropPixelCount?: number;
    hoverOutlineDrawingBufferPixelCount?: number;
    hoverOutlineFormat?: string;
    hoverOutlineHorizontalPassCount?: number;
    hoverOutlineKernelSampleCount?: number;
    hoverOutlineMaskPassCount?: number;
    hoverOutlineMaskCacheBypassCount?: number;
    hoverOutlineMaskCacheEligibleTargetCount?: number;
    hoverOutlineMaskCacheHitCount?: number;
    hoverOutlineMaskCacheMissCount?: number;
    hoverOutlineMaxKernelSampleCount?: number;
    hoverOutlinePipeline?: string;
    hoverOutlineProfileCommandAction?: 'hide' | 'show';
    hoverOutlineProfileTargetBlockId?: string | null;
    hoverOutlineProfileTargetRaisedBedId?: number | null;
    hoverOutlineRenderTargetCount?: number;
    hoverOutlineRoiRatio?: number;
    hoverOutlineStyleGroupCount?: number;
    hoverOutlineThickness?: number;
    generatedPlantBatchCount?: number;
    generatedPlantClusterInstanceCount?: number;
    generatedPlantClusterPrimitiveTriangleCount?: number;
    generatedPlantDetailedInstanceCount?: number;
    generatedPlantDetailedLeafTriangleCount?: number;
    generatedPlantDetailAdmittedBedCount?: number;
    generatedPlantDetailAdmittedInstanceCount?: number;
    generatedPlantDetailBudgetInstanceCount?: number;
    generatedPlantDetailDemotedBedCount?: number;
    generatedPlantDetailEvictedBedCount?: number;
    generatedPlantDetailOverflowInstanceCount?: number;
    generatedPlantDetailPromotedBedCount?: number;
    generatedPlantDetailRequestedBedCount?: number;
    generatedPlantDetailRequestedInstanceCount?: number;
    generatedPlantDetailRetainedBedCount?: number;
    generatedPlantDetailTransitionCount?: number;
    generatedPlantDetailUsedBudgetInstanceCount?: number;
    generatedPlantFarFieldCount?: number;
    generatedPlantFarInstanceCount?: number;
    generatedPlantExpectedInstanceCount?: number;
    generatedPlantFieldCount?: number;
    generatedPlantInstanceCount?: number;
    generatedPlantMidFieldCount?: number;
    generatedPlantMidInstanceCount?: number;
    generatedPlantNearFieldCount?: number;
    generatedPlantNearInstanceCount?: number;
    generatedPlantPendingDetailInstanceCount?: number;
    generatedPlantProfile?: GeneratedPlantProfileSnapshot | null;
    generatedPlantRenderBatchCount?: number;
    generatedPlantRenderNearInstanceCount?: number;
    generatedPlantSpriteInstanceCount?: number;
    generatedPlantSpriteAtlas?: ReturnType<PlantSpriteAtlas['getStats']>;
    generatedPlantVisibleFieldCount?: number;
    generatedPlantVisibleInstanceCount?: number;
    gameCameraSnapshot?: GameCameraSnapshot;
    raisedBedTapPoint?: { x: number; y: number } | null;
    profileAnimalCommandAcknowledgedIds?: string[];
    profileAnimalCommandAcknowledgementCount?: number;
    profileAnimalCommandBehavior?: string;
    profileAnimalCommandMovingAcknowledgedIds?: string[];
    profileAnimalCommandMovingAcknowledgementCount?: number;
    profileAnimalCommandSequence?: number;
    profileAnimalCommandSpecies?: string;
    profileGardenBlockCount?: number;
    profileGardenBlockCountsByName?: Record<string, number>;
    profileGardenId?: number;
    profileGardenRaisedBedCount?: number;
    profileGardenStackCount?: number;
    spatialCamera?: CameraFrame['metrics'];
    spatialPicking?: GardenSpatialIndex<unknown>['metrics'];
    instancedInteractionControllerCount?: number;
    instancedInteractionResolutionCount?: number;
    instancedInteractionResolutionMaxMs?: number;
    instancedInteractionResolutionTotalMs?: number;
    instancedInteractionResolvedTargetCount?: number;
    instancedInteractionTargetCount?: number;
    instancedSnowOverlayCount?: number;
    operationVisualHighlightProfileDispatched?: boolean;
    operationVisualHighlightProfileTargetFieldId?: number;
    operationVisualHighlightProfileTargetGardenId?: number;
    operationVisualHighlightProfileTargetPositionIndex?: number;
    operationVisualHighlightProfileTargetRaisedBedId?: number;
    placementChunkLogicalTouchedCount?: number;
    placementChunkLogicalUpdateCount?: number;
    placementChunkPhysicalRebuildCount?: number;
    placementChunkPhysicalRebuildDurationMaxMs?: number;
    placementChunkPhysicalRebuildDurationP95Ms?: number;
    placementChunkPhysicalTransformedInstanceCount?: number;
    placementProjectedShadowCount?: number;
    placementProjectedShadowDroppedCount?: number;
    placementProjectedShadowPeakCount?: number;
    placementShadowActiveCount?: number;
    placementShadowDeferredChangeCount?: number;
    placementShadowFlushCount?: number;
    qualityTier?: GameQualityProfileTier;
    modelDetailScale?: number;
    /** Falling raindrops (slim streaks). */
    rainParticleCount?: number;
    /** Puddles on path and bare soil that show. */
    rainPuddleCount?: number;
    rainRippleCapacity?: number;
    /** Splash rings where drops land on ground and bed soil. */
    rainSplashCount?: number;
    frostIntensity?: number;
    coldBreathCapacity?: number;
    coldBreathCount?: number;
    /** Rings on water blocks while it rains. */
    rainRippleCount?: number;
    /** Strikes since the storm started (one bolt each). */
    lightningStrikeCount?: number;
    /** Mist rolls along the island rim and in free sky. */
    mistRimRollCount?: number;
    mistSkyRollCount?: number;
    morningMistCapacity?: number;
    morningMistCount?: number;
    rainWetOverlayDistinctUniformCount?: number;
    rainWetOverlayMaterialConsumerCount?: number;
    raisedBedFieldVisualBatchCount?: number;
    raisedBedFieldVisualChunkCount?: number;
    raisedBedFieldVisualInstanceCount?: number;
    raisedBedFieldVisualMatrixUploadCount?: number;
    raisedBedFieldVisualObjectCount?: number;
    raisedBedFieldVisualUploadedInstanceCount?: number;
    raisedBedMulchBatchCount?: number;
    raisedBedMulchGroupCount?: number;
    raisedBedMulchInstanceCount?: number;
    raisedBedMulchObjectCount?: number;
    raisedBedMulchOverlayCount?: number;
    gardenInitialRevealConfirmation?: {
        gardenId?: number;
        beforeDraw: boolean;
        at: number;
        previousFrame: number;
        geometryRevision: number;
        geometryPending: number;
    };
    gardenInitialRevealReceipt?: {
        outcome: 'ready' | 'degraded';
        gardenId?: number;
        frame: number;
        geometryRevision: number;
        geometryPending: number;
        shadowRevision?: number;
        shadowEnabled: boolean;
        shadowNeedsUpdate: boolean;
    };
    primaryShadowRefreshCount?: number;
    rendererGeometries?: number;
    rendererLines?: number;
    rendererMatrices?: number;
    rendererPoints?: number;
    rendererRenderCalls?: number;
    rendererShaders?: number;
    rendererStatsMeasurementMode?: string;
    rendererStatsPublishedAt?: number;
    rendererStatsReceiptCount?: number;
    rendererStatsRenderFrame?: number;
    rendererStatsFrameState?: {
        epoch?: { gardenId?: number; matrixSequence?: number };
        geometry?: { pending: number; revision: number };
        animations?: { active: number; pendingEvents: number };
    };
    rendererTextures?: number;
    rendererTriangles?: number;
    sceneRootAnimations?: { active: number; pendingEvents: number };
    sceneGeometryPending?: number;
    sceneGeometryRevision?: number;
    shadowGeometryRevision?: number;
    shadowMapNeedsUpdate?: boolean;
    runtimeFrameLoop?: RuntimeFrameLoopProfileTelemetry;
    shadowMapAutoUpdate?: boolean;
    shadowMapDynamicRefreshMs?: number;
    shadowMapInvalidationCount?: number;
    shadowMapSize?: number;
    shadowsEnabled?: boolean;
    snowOverlayDistinctUniformCount?: number;
    snowOverlayMaterialConsumerCount?: number;
    snowOverlayMinCoverage?: number;
    /** Snowflake capacity of the falling snow (discs and icon flakes). */
    snowParticleCapacity?: number;
    /** Falling flakes: discs plus icon snowflakes. */
    snowParticleCount?: number;
    snowParticleGeometryBuildCount?: number;
    /** Icon snowflakes among the falling flakes. */
    snowIconFlakeCount?: number;
    /** Twinkling sparkles on full snow cover. */
    snowSparkleCount?: number;
    staticOpaqueSceneCacheAllocatedTargetBytes?: number;
    staticOpaqueSceneCacheBaseTerrainLayer?: StaticOpaqueSceneCacheLayerState;
    staticOpaqueSceneCacheBenefitEvaluationCount?: number;
    staticOpaqueSceneCacheBenefitNetGpuMsPerFrame?: number | null;
    staticOpaqueSceneCacheBenefitNetWorkPerFrame?: number | null;
    staticOpaqueSceneCacheBenefitReason?: string;
    staticOpaqueSceneCacheBenefitStatus?: string;
    staticOpaqueSceneCacheBoundaryCount?: number;
    staticOpaqueSceneCacheBudgetBytes?: number;
    staticOpaqueSceneCacheBudgetSource?: string;
    staticOpaqueSceneCacheBypassFrameCount?: number;
    staticOpaqueSceneCacheCaptureCount?: number;
    staticOpaqueSceneCacheCaptureSubmissionCount?: number;
    staticOpaqueSceneCacheCaptureTriangleCount?: number;
    staticOpaqueSceneCacheCompositePassCount?: number;
    staticOpaqueSceneCacheReplayEstimatedBytes?: number;
    staticOpaqueSceneCacheReplayStatus?: string;
    staticOpaqueSceneCacheReplaySubmissionCount?: number;
    staticOpaqueSceneCacheReplayTriangleCount?: number;
    staticOpaqueSceneCacheEnabled?: boolean;
    staticOpaqueSceneCacheGpuSampleCount?: number;
    staticOpaqueSceneCacheGpuTimingSupported?: boolean | null;
    staticOpaqueSceneCacheHitFrameCount?: number;
    staticOpaqueSceneCacheIneligibleBoundaryCount?: number;
    staticOpaqueSceneCacheInvalidationCount?: number;
    staticOpaqueSceneCacheLastInvalidationReason?: string;
    staticOpaqueSceneCacheLiveBoundaryCount?: number;
    staticOpaqueSceneCacheLiveFrameCount?: number;
    staticOpaqueSceneCacheMeshCount?: number;
    staticOpaqueSceneCacheOcclusionBackgroundWitnessMinimumMatchRatio?: number;
    staticOpaqueSceneCacheOcclusionCaptureCountAtTransition?: number | null;
    staticOpaqueSceneCacheOcclusionFixtureEnabled?: boolean;
    staticOpaqueSceneCacheOcclusionFixturePass?: boolean;
    staticOpaqueSceneCacheOcclusionFixtureState?: StaticOpaqueSceneCacheOcclusionFixtureState;
    staticOpaqueSceneCacheOcclusionForegroundMinimumMatchRatio?: number;
    staticOpaqueSceneCacheOcclusionHitFrameCountAtTransition?: number | null;
    staticOpaqueSceneCacheOcclusionOccludedBackgroundLeakMaximumRatio?: number;
    staticOpaqueSceneCacheOcclusionOccluderMinimumMatchRatio?: number;
    staticOpaqueSceneCacheOcclusionTransitionCount?: number;
    staticOpaqueSceneCacheOcclusionVerifiedHitFrameCount?: number;
    staticOpaqueSceneCachePeakTargetBytes?: number;
    staticOpaqueSceneCacheProbeFrameCount?: number;
    staticOpaqueSceneCacheReason?: string;
    staticOpaqueSceneCacheSavedSubmissionCount?: number;
    staticOpaqueSceneCacheSavedTriangleCount?: number;
    staticOpaqueSceneCacheState?: StaticOpaqueSceneCacheState;
    staticOpaqueSceneCacheStaticPropsLayer?: StaticOpaqueSceneCacheLayerState;
    staticOpaqueSceneCacheSupported?: boolean;
    staticOpaqueSceneCacheTargetEstimatedBytes?: number;
    staticOpaqueSceneCacheTargetHeight?: number;
    staticOpaqueSceneCacheTargetSampleCount?: number;
    staticOpaqueSceneCacheTargetWidth?: number;
    staticOpaqueSceneCacheTriangleCount?: number;
    staticOpaqueSceneCacheUnexpectedStaticSubmissionCount?: number;
    terrainMeshCommitBoostBatches?: number;
    terrainMeshCommitLargestBatch?: number;
    terrainMeshCommitMaximum?: number;
    weatherDisabled?: boolean;
    /** Tumbling wind leaves and curly sky swooshes. */
    windLeafCount?: number;
    windSwooshCount?: number;
    weatherSurfaceAvoidedOverlaySubmissionCount?: number;
    weatherSurfaceAvoidedOverlayTriangleCount?: number;
    weatherSurfaceFallbackOverlaySubmissionCount?: number;
    weatherSurfaceFallbackOverlayTriangleCount?: number;
    weatherSurfaceIntegratedInstanceCount?: number;
    weatherSurfaceIntegratedMaterialCount?: number;
    weatherSurfaceMode?: 'integrated' | 'legacy';
    weatherSurfacePluginVariantCount?: number;
    weatherSurfaceSnowIntegrationReadyCount?: number;
    weatherSurfaceSnowIntegrationTrackedCount?: number;
    weatherSurfaceSnowIntegrationTransitionCount?: number;
    /**
     * Patches of local snow cover (the magic snow block) past the field's
     * capacity, which get no cover (`localSnowCoverStyle.capacity`).
     */
    localSnowCoverDroppedAreaCount?: number;
};

declare global {
    interface Window {
        __grediceGameProfile?: GameProfileMetadata;
    }
}

export function readGameProfileMetadata() {
    if (typeof window === 'undefined') {
        return undefined;
    }

    return window.__grediceGameProfile;
}

// A pan can publish many small patches between two observations. Only copy
// the whole profile after a reader has received it, including direct window
// reads and frame receipts. Keying by the getter makes deletion a clean reset.
const profileWriters = new WeakMap<
    typeof readGameProfileMetadata,
    (patch: GameProfileMetadata) => void
>();

function installProfileWriter(target: Window) {
    let profile = target.__grediceGameProfile;
    let shared = true;

    function read() {
        shared = true;
        return profile;
    }

    function write(patch: GameProfileMetadata) {
        if (shared || !profile) {
            profile = { ...profile, ...patch };
            shared = false;
        } else {
            Object.assign(profile, patch);
        }
    }

    Object.defineProperty(target, '__grediceGameProfile', {
        configurable: true,
        enumerable: true,
        get: read,
        set(value: GameProfileMetadata | undefined) {
            profile = value;
            shared = true;
        },
    });
    profileWriters.set(read, write);
    return write;
}

export function updateGameProfileMetadata(metadata: GameProfileMetadata) {
    if (typeof window === 'undefined') {
        return;
    }

    const descriptor = Object.getOwnPropertyDescriptor(
        window,
        '__grediceGameProfile',
    );
    const write = descriptor?.get && profileWriters.get(descriptor.get);
    if (write) {
        write(metadata);
    } else if (
        descriptor &&
        (!descriptor.configurable || !descriptor.writable)
    ) {
        // Respect existing instrumentation that owns the global property.
        window.__grediceGameProfile = {
            ...window.__grediceGameProfile,
            ...metadata,
        };
    } else {
        installProfileWriter(window)(metadata);
    }
}
