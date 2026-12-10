import { useEffect, useMemo, useRef } from 'react';
import { type BufferGeometry, Vector3 } from 'three';
import {
    type ActiveDragPreviewTarget,
    createActiveDragPreviewTarget,
    getActiveDragPreviewTargetPositionOffset,
} from '../../dragPreviewIdentity';
import { useBlockData } from '../../hooks/useBlockData';
import { useCurrentGarden } from '../../hooks/useCurrentGarden';
import { useOperations } from '../../hooks/useOperations';
import { GardenInitialAssetBoundary } from '../../scene/GardenInitialAssetBoundary';
import { updateGameProfileMetadata } from '../../scene/gameProfileMetadata';
import {
    type GameQualityProfile,
    resolveGameQualityProfile,
} from '../../scene/gameQuality';
import { snowPresets } from '../../snow/snowPresets';
import { useLocalSnowCoverPresent } from '../../snow/useLocalSnowCover';
import type { Block } from '../../types/Block';
import type { GardenStack } from '../../types/Stack';
import { type ActiveDragPreview, useGameState } from '../../useGameState';
import { getStackHeight } from '../../utils/getStackHeight';
import { getRaisedBedFootprintSegments } from '../../utils/raisedBedBlocks';
import { isRaisedBedFieldOccupied } from '../../utils/raisedBedFields';
import { useGameGLTF } from '../../utils/useGameGLTF';
import { chunkMeshInstances } from '../chunkedMeshGeometry';
import {
    type EntityBlockInstance,
    EntityInstancesGeometry,
} from '../EntityInstancesBlock';
import { MulchPatchMaterial, useMulchPatchGeometry } from './MulchPatch';
import {
    fullMulchPatchConnectionMask,
    isMulchBlockName,
    type MulchBlockName,
    type MulchPatchTarget,
    type MulchPieceDetail,
    resolveMulchPatchConnectionMask,
    resolveMulchPieceDetail,
} from './mulchPatchGeometry';
import { appliedMulchOperationsOldestFirst } from './raisedBedMulchOperationOrder';
import {
    getFieldMulchPatch,
    getRaisedBedSoilBounds,
    getWholeBedMulchPatch,
    type RaisedBedSoilBounds,
} from './raisedBedMulchPlacement';
import {
    getRaisedBedMulchRenderGroups,
    type RaisedBedMulchRenderGroup,
    type RaisedBedMulchRenderPatch,
    resolveRaisedBedMulchPieceDetail,
    resolveRaisedBedMulchPieceOptions,
} from './raisedBedMulchRenderGroups';
import {
    isFieldMulchApplication,
    resolveActiveFieldMulchRewardsByFieldId,
    resolveActiveRaisedBedMulchReward,
    resolveMulchVisualByOperationId,
} from './raisedBedMulchVisualRewards';

type CurrentGardenData = NonNullable<
    NonNullable<ReturnType<typeof useCurrentGarden>['data']>
>;
type RaisedBedFieldData =
    CurrentGardenData['raisedBeds'][number]['fields'][number];

type RaisedBedDirtGeometryName = 'Raised_Bed_U_1';

type RaisedBedPlacement = {
    block: Block;
    blockIndex: number;
    blockOffset: number;
    dirtGeometryName: RaisedBedDirtGeometryName;
    origin: [number, number, number];
    rotationQuarterTurns: number;
    stack: GardenStack;
    stackBlockIndex: number;
};

type FieldMulchPatch = {
    blockName: MulchBlockName;
    key: string;
    placement: RaisedBedPlacement;
    position: [number, number, number];
    scale: [number, number, number];
};

type MulchRenderPatch = RaisedBedMulchRenderPatch<EntityBlockInstance>;

function timestampMs(value: Date | string | null | undefined) {
    if (!value) {
        return null;
    }

    const timestamp =
        value instanceof Date ? value.getTime() : Date.parse(value);

    return Number.isFinite(timestamp) ? timestamp : null;
}

function activePlantCycleStartMs(field: RaisedBedFieldData) {
    const activePlantCycle = field.plantCycles?.find(
        (plantCycle) => plantCycle.active,
    );

    return timestampMs(activePlantCycle?.startedAt);
}

function isOperationAppliedToActivePlantCycle(
    operation: {
        completedAt?: Date | string | null;
        createdAt?: Date | string | null;
    },
    field: RaisedBedFieldData,
) {
    const operationTimestamp = timestampMs(
        operation.completedAt ?? operation.createdAt,
    );
    if (operationTimestamp == null) {
        return true;
    }

    const cycleStartTimestamp =
        activePlantCycleStartMs(field) ?? timestampMs(field.plantSowDate);
    if (cycleStartTimestamp == null) {
        return true;
    }

    return operationTimestamp >= cycleStartTimestamp;
}

function getBlockPlacement(garden: CurrentGardenData, blockId: string) {
    for (const stack of garden.stacks) {
        const blockIndex = stack.blocks.findIndex(
            (candidate) => candidate.id === blockId,
        );
        if (blockIndex < 0) {
            continue;
        }

        const block = stack.blocks[blockIndex];
        if (block) {
            return {
                block,
                stack,
                stackBlockIndex: blockIndex,
            };
        }
    }

    return null;
}

function activeDragTargetMatchesRaisedBedPlacement(
    target: ActiveDragPreviewTarget,
    garden: CurrentGardenData,
) {
    const placement = getBlockPlacement(garden, target.blockId);

    return (
        placement?.block.name === 'Raised_Bed' &&
        placement.stackBlockIndex === target.blockIndex &&
        placement.stack.position.x === target.stackPosition.x &&
        placement.stack.position.z === target.stackPosition.z
    );
}

function activeDragPreviewTouchesRaisedBed(
    preview: ActiveDragPreview | null,
    garden: CurrentGardenData | null | undefined,
) {
    if (!preview || !garden) {
        return false;
    }

    return (
        activeDragTargetMatchesRaisedBedPlacement(preview.source, garden) ||
        preview.targets.some((target) =>
            activeDragTargetMatchesRaisedBedPlacement(target, garden),
        )
    );
}

function getRaisedBedSurfaceY(origin: [number, number, number]) {
    return origin[1] - 0.75;
}

function getPlacementForPositionIndex(
    placements: RaisedBedPlacement[],
    positionIndex: number,
) {
    for (const placement of placements) {
        if (
            positionIndex >= placement.blockOffset &&
            positionIndex < placement.blockOffset + 9
        ) {
            return {
                ...placement,
                localPositionIndex: positionIndex - placement.blockOffset,
            };
        }
    }

    return null;
}

function getGeometrySoilBounds(geometry: BufferGeometry): RaisedBedSoilBounds {
    geometry.computeBoundingBox();
    const boundingBox = geometry.boundingBox;

    if (!boundingBox) {
        return {
            minX: -0.5,
            maxX: 0.5,
            minZ: -0.5,
            maxZ: 0.5,
        };
    }

    return {
        minX: boundingBox.min.x,
        maxX: boundingBox.max.x,
        minZ: boundingBox.min.z,
        maxZ: boundingBox.max.z,
    };
}

function getFieldMulchPatchTargets(
    patches: readonly FieldMulchPatch[],
): MulchPatchTarget[] {
    return patches.map((patch) => ({
        position: patch.position,
        size: [patch.scale[0], patch.scale[2]],
    }));
}

function createMulchRenderInstance({
    cache,
    key,
    placement,
    position,
}: {
    cache: Map<string, EntityBlockInstance>;
    key: string;
    placement: RaisedBedPlacement;
    position: [number, number, number];
}): EntityBlockInstance {
    const cached = cache.get(key);
    if (
        cached &&
        cached.blockIndex === placement.stackBlockIndex &&
        cached.position[0] === position[0] &&
        cached.position[1] === position[1] &&
        cached.position[2] === position[2]
    ) {
        return cached;
    }

    const instance = {
        block:
            cached?.block ??
            ({
                ...placement.block,
                id: key,
                rotation: 0,
            } satisfies Block),
        blockIndex: placement.stackBlockIndex,
        id: key,
        pickupOutlineVisible: false,
        position,
        rotation: 0,
        // The synthetic block ID intentionally opts mulch overlays out of block
        // placement animations; retain a stable stack identity for comparisons.
        stack: cached?.stack ?? {
            ...placement.stack,
            position: new Vector3(
                placement.stack.position.x,
                placement.stack.position.y,
                placement.stack.position.z,
            ),
        },
        stackHeight: position[1],
    } satisfies EntityBlockInstance;
    cache.set(key, instance);
    return instance;
}

// EntityInstancesGeometry treats zero as "use the default lift". A truthy value
// below floating-point resolution preserves the legacy coincident snow overlay.
const legacyMulchSnowLift = Number.MIN_VALUE;

function RaisedBedMulchProfileMetadata({
    batchCount,
    count,
    groupCount,
    objectCount,
}: {
    batchCount: number;
    count: number;
    groupCount: number;
    objectCount: number;
}) {
    useEffect(() => {
        updateGameProfileMetadata({
            raisedBedMulchBatchCount: batchCount,
            raisedBedMulchGroupCount: groupCount,
            raisedBedMulchInstanceCount: count,
            raisedBedMulchObjectCount: objectCount,
            raisedBedMulchOverlayCount: count,
        });
    }, [batchCount, count, groupCount, objectCount]);

    return null;
}

export function RaisedBedMulchOverlays({
    quality,
}: {
    quality?: GameQualityProfile;
}) {
    const { data: currentGarden } = useCurrentGarden();
    const { data: operations } = useOperations();
    const { data: blockData } = useBlockData();
    const { nodes: raisedBedNodes } = useGameGLTF('RaisedBed');
    const renderInstanceCache = useRef(new Map<string, EntityBlockInstance>());
    const qualityProfile = quality ?? resolveGameQualityProfile();
    const detail = resolveMulchPieceDetail(qualityProfile);
    const activeDragPreview = useGameState((state) =>
        activeDragPreviewTouchesRaisedBed(
            state.activeDragPreview,
            currentGarden,
        )
            ? state.activeDragPreview
            : null,
    );
    const snowCoverage = useGameState((state) => state.snowCoverage);
    // Local snow cover (the magic snow block) draws snow whatever the
    // weather; the overlays then mount only where it reaches.
    const localSnowCoverPresent = useLocalSnowCoverPresent();
    const weatherSnowVisible =
        snowCoverage >= qualityProfile.snowOverlayMinCoverage;
    const renderSnow = weatherSnowVisible || localSnowCoverPresent;
    const renderPatches = useMemo(() => {
        if (!currentGarden || !blockData || !operations) {
            return [];
        }

        const mulchVisualByOperationId = resolveMulchVisualByOperationId(
            operations,
            blockData,
        );
        if (mulchVisualByOperationId.size === 0) {
            return [];
        }

        const patches: MulchRenderPatch[] = [];

        for (const raisedBed of currentGarden.raisedBeds) {
            const placements: RaisedBedPlacement[] = [];
            const placement = raisedBed.blockId
                ? getBlockPlacement(currentGarden, raisedBed.blockId)
                : null;
            if (placement) {
                const currentStackHeight = getStackHeight(
                    blockData,
                    placement.stack,
                    placement.block,
                );
                const dragPreviewOffset =
                    getActiveDragPreviewTargetPositionOffset(
                        createActiveDragPreviewTarget({
                            blockId: placement.block.id,
                            blockIndex: placement.stackBlockIndex,
                            stackPosition: placement.stack.position,
                        }),
                        activeDragPreview,
                    );

                for (const segment of getRaisedBedFootprintSegments(
                    placement.block.rotation,
                )) {
                    placements.push({
                        block: placement.block,
                        blockIndex: segment.blockIndex,
                        blockOffset: segment.blockOffset,
                        dirtGeometryName: 'Raised_Bed_U_1',
                        origin: [
                            placement.stack.position.x +
                                segment.offset.x +
                                (dragPreviewOffset?.x ?? 0),
                            currentStackHeight +
                                1 +
                                (dragPreviewOffset?.y ?? 0),
                            placement.stack.position.z +
                                segment.offset.z +
                                (dragPreviewOffset?.z ?? 0),
                        ],
                        rotationQuarterTurns: segment.shapeRotation,
                        stack: placement.stack,
                        stackBlockIndex: placement.stackBlockIndex,
                    });
                }
            }

            if (placements.length === 0) {
                continue;
            }
            const activeRaisedBedMulchReward =
                resolveActiveRaisedBedMulchReward({
                    appliedOperations: raisedBed.appliedOperations ?? [],
                    operations,
                    raisedBedId: raisedBed.id,
                });

            const fullBedAppliedMulch =
                activeRaisedBedMulchReward &&
                mulchVisualByOperationId.get(
                    activeRaisedBedMulchReward.entityId,
                );

            if (fullBedAppliedMulch) {
                const visual = fullBedAppliedMulch;
                const ownerPlacement = placements[0];
                if (
                    visual &&
                    ownerPlacement &&
                    isMulchBlockName(visual.blockName)
                ) {
                    const { position, scale } = getWholeBedMulchPatch(
                        getRaisedBedSoilBounds(
                            getGeometrySoilBounds(
                                raisedBedNodes[ownerPlacement.dirtGeometryName]
                                    .geometry,
                            ),
                            placements,
                        ),
                        getRaisedBedSurfaceY(ownerPlacement.origin),
                    );
                    const key = `raised-bed-mulch-${raisedBed.id}-${visual.blockId}`;
                    patches.push({
                        blockName: visual.blockName,
                        instance: createMulchRenderInstance({
                            cache: renderInstanceCache.current,
                            key,
                            placement: ownerPlacement,
                            position,
                        }),
                        mask: fullMulchPatchConnectionMask,
                        scale,
                    });
                }
                continue;
            }

            const fieldMulchByPositionIndex = new Map<number, MulchBlockName>();
            const appliedFieldMulchRewardsByFieldId =
                resolveActiveFieldMulchRewardsByFieldId({
                    appliedOperations: raisedBed.appliedOperations ?? [],
                    operations,
                    raisedBedId: raisedBed.id,
                });

            for (const reward of appliedMulchOperationsOldestFirst(
                Array.from(appliedFieldMulchRewardsByFieldId.values()),
            )) {
                const visual = mulchVisualByOperationId.get(reward.entityId);
                if (
                    !visual ||
                    !isMulchBlockName(visual.blockName) ||
                    !isFieldMulchApplication(visual.application)
                ) {
                    continue;
                }

                const field = raisedBed.fields.find(
                    (candidate) => candidate.id === reward.raisedBedFieldId,
                );
                if (!field || !isRaisedBedFieldOccupied(field)) {
                    continue;
                }

                if (!isOperationAppliedToActivePlantCycle(reward, field)) {
                    continue;
                }

                fieldMulchByPositionIndex.set(
                    field.positionIndex,
                    visual.blockName,
                );
            }

            const orientation = raisedBed.orientation ?? 'vertical';
            const fieldMulchPatches: FieldMulchPatch[] = [];

            for (const [
                positionIndex,
                blockName,
            ] of fieldMulchByPositionIndex) {
                const placement = getPlacementForPositionIndex(
                    placements,
                    positionIndex,
                );
                if (!placement) {
                    continue;
                }

                fieldMulchPatches.push({
                    blockName,
                    key: `raised-bed-field-mulch-${raisedBed.id}-${positionIndex}-${blockName}`,
                    placement,
                    ...getFieldMulchPatch({
                        blockIndex: placement.blockIndex,
                        localPositionIndex: placement.localPositionIndex,
                        orientation,
                        origin: placement.origin,
                        y: getRaisedBedSurfaceY(placement.origin),
                    }),
                });
            }

            const fieldTargets = getFieldMulchPatchTargets(fieldMulchPatches);
            for (const [patchIndex, patch] of fieldMulchPatches.entries()) {
                const target = fieldTargets[patchIndex];
                const mask = target
                    ? resolveMulchPatchConnectionMask(target, fieldTargets)
                    : fullMulchPatchConnectionMask;

                patches.push({
                    blockName: patch.blockName,
                    instance: createMulchRenderInstance({
                        cache: renderInstanceCache.current,
                        key: patch.key,
                        placement: patch.placement,
                        position: patch.position,
                    }),
                    mask,
                    scale: patch.scale,
                });
            }
        }

        const activePatchKeys = new Set(
            patches.map((patch) => patch.instance.id),
        );
        for (const key of renderInstanceCache.current.keys()) {
            if (!activePatchKeys.has(key)) {
                renderInstanceCache.current.delete(key);
            }
        }

        return patches;
    }, [
        activeDragPreview,
        blockData,
        currentGarden,
        operations,
        raisedBedNodes,
    ]);
    const renderGroups = useMemo(
        () => getRaisedBedMulchRenderGroups(renderPatches),
        [renderPatches],
    );
    const renderBatchCount = useMemo(
        () =>
            renderGroups.reduce(
                (total, group) =>
                    total + chunkMeshInstances(group.instances).length,
                0,
            ),
        [renderGroups],
    );

    return (
        <>
            <RaisedBedMulchProfileMetadata
                batchCount={renderBatchCount}
                count={renderPatches.length}
                groupCount={renderGroups.length}
                objectCount={renderBatchCount * (renderSnow ? 2 : 1)}
            />
            {renderGroups.map((group) => (
                // The mulch model is small and loads on first use: only an
                // applied operation, not a garden block, names the mulch.
                <GardenInitialAssetBoundary key={group.key}>
                    <RaisedBedMulchGroup
                        detail={detail}
                        group={group}
                        renderSnow={renderSnow}
                        // Below the tier's threshold only local cover
                        // shows, as on the rest of the garden.
                        snowOverlayMinCoverage={
                            weatherSnowVisible
                                ? qualityProfile.snowOverlayMinCoverage
                                : Number.POSITIVE_INFINITY
                        }
                    />
                </GardenInitialAssetBoundary>
            ))}
        </>
    );
}

function RaisedBedMulchGroup({
    detail,
    group,
    renderSnow,
    snowOverlayMinCoverage,
}: {
    detail: MulchPieceDetail;
    group: RaisedBedMulchRenderGroup<EntityBlockInstance>;
    renderSnow: boolean;
    snowOverlayMinCoverage: number;
}) {
    const geometry = useMulchPatchGeometry({
        blockName: group.blockName,
        detail: resolveRaisedBedMulchPieceDetail(group, detail),
        mask: group.mask,
        ...resolveRaisedBedMulchPieceOptions(group),
    });

    return (
        <EntityInstancesGeometry
            castShadow
            geometry={geometry}
            instanceKey={`raised-bed-mulch:${group.key}`}
            instances={group.instances}
            materialNode={<MulchPatchMaterial />}
            receiveShadow
            renderSnow={renderSnow}
            scale={group.scale}
            snow={snowPresets.mulch}
            snowLift={legacyMulchSnowLift}
            snowOverlayMinCoverage={snowOverlayMinCoverage}
        />
    );
}
