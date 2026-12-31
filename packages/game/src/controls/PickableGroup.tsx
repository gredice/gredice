'use client';

import { recycleArtwork } from '@gredice/ui/GameIcons';
import { Billboard, useTexture } from '@react-three/drei/legacy';
import { type ThreeEvent, useThree } from '@react-three/fiber';
import {
    type PropsWithChildren,
    Suspense,
    useCallback,
    useContext,
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
} from 'react';
import {
    Box3,
    type Group,
    Plane,
    Raycaster,
    SRGBColorSpace,
    Vector2,
    Vector3,
    type Vector3Tuple,
} from 'three';
import { useGameAnalytics } from '../analytics/GameAnalyticsContext';
import { useSnowContacts } from '../audio/SnowContactsProvider';
import type {
    BlockMovePointer,
    BlockOptionsVisualAnchor,
} from '../blockOptions/blockEditingState';
import {
    type ActiveDragPreviewTarget,
    activeDragPreviewTargetMatches,
    createActiveDragPreviewTarget,
    findActiveDragPreviewTargetOffset,
} from '../dragPreviewIdentity';
import { blockPickupOutlineStyle } from '../entities/helpers/blockPickupOutlineStyle';
import { HoverOutline } from '../entities/helpers/HoverOutline';
import type { CurrentGarden } from '../hooks/useCurrentGarden';
import { isPointOverItemsHudDropTarget } from '../itemsHudDropTarget';
import { useIsLocalHudPreview } from '../localPreview';
import {
    resolveBlockParticleType,
    useParticles,
} from '../particles/ParticleSystem';
import { animated, useSpring } from '../scene/sceneSpring';
import type { EntityInstanceProps } from '../types/runtime/EntityInstanceProps';
import {
    type ActiveDragPreview,
    GameStateContext,
    useGameState,
} from '../useGameState';
import { getBlockDataByName, getStackHeight } from '../utils/getStackHeight';
import {
    triggerPickHaptic,
    triggerPlaceHaptic,
    triggerSelectionHaptic,
} from '../utils/haptics';
import { findRaisedBedByBlockId } from '../utils/raisedBedBlocks';
import { useBlockInteractionTargetRegistration } from './BlockInteractionRegistry';
import {
    areBlockInteractionsSuppressed,
    suppressBlockInteractions,
} from './blockInteractionSuppression';
import {
    centeredPickupAnchorOffset,
    computeMenuMoveAnchorOffset,
    type PickupAnchorOffset,
    resolveMenuMoveStartPoint,
} from './blockMoveAnchor';
import {
    type CarryStartRelease,
    installCarryPointerAdoption,
    resolveCarryPointerRoot,
} from './blockMoveCarry';
import { isDraggedClick } from './deferredClick';
import { isDragEdgeAutopanArmed } from './dragEdgeAutopan';
import {
    EntityInteractionActionsContext,
    EntityInteractionActionsProvider,
    useEntityInteractionActions,
} from './EntityInteractionActions';
import {
    createPickupPlacementPreviewResolver,
    type MovingSegment,
    type PickupPlacementPreviewResolver,
    type ResolvedPlacementPreview,
} from './PickupPlacementResolver';
import { PlacementFootprintIndicator } from './PlacementFootprintIndicator';
import {
    arePickupReleaseOptionsEnabled,
    getBlockEditingHighlightBlockId,
    type PickupSessionOrigin,
    resolvePickupReleaseIntent,
} from './pickupReleaseIntent';
import { resolvePickupHudDropAction } from './pickupRemovalDropAction';
import {
    createPickupSelectionMoveRequests,
    createPickupSelectionMovingSegments,
} from './pickupSelection';
import { useHoveredBlockStore } from './useHoveredBlockStore';

const groundPlane = new Plane(new Vector3(0, 1, 0), 0);
const pickupHintDelayMs = 120;
const pickupHoldDelayMs = 320;
const mouseMoveCancelDistance = 6;
const touchMoveCancelDistance = 12;
const pickupHintLift = 0.04;
const pickupLift = 0.1;
const suppressClickAfterDragMs = 450;
const placementSnapSearchRadius = 5;
const animalPickupDisturbanceRadius = 1.8;
/** Pointer id of a move started from the keyboard (no pointer is down). */
const keyboardMovePointerId = -1;
/** Names the group of the block the options pop-up is about (browser specs). */
const editingOutlineObjectName = 'BlockOptions:EditingOutline:entity';

export type MovingEntityInteraction = {
    actor: Group | null;
    pressed: boolean;
    bounceAnchor: Vector3 | null;
};

type MovingPickupAnchor = {
    position: Vector3;
    offsetFromHome: Vector3;
    topY: number;
};

type PickableGroupProps = PropsWithChildren<
    Pick<EntityInstanceProps, 'stack' | 'block'> & {
        /**
         * A handle for a block that another entity renders (a sheep for its
         * fold): a hold still lifts and moves the block, but only the
         * block's own group takes Pomakni from the options pop-up and shows
         * its editing outline.
         */
        blockProxy?: boolean;
        interactionTargetKey?: string;
        movingEntityInteraction?: MovingEntityInteraction;
        noControl?: boolean;
        renderPickupOutline?: boolean;
    }
>;

type PointerSession = {
    /** A hold on the block, or Pomakni in the options pop-up. */
    origin: PickupSessionOrigin;
    /** Carry mode: lifted, waiting for the pointer that picks the cell. */
    awaitingPointer: boolean;
    pointerId: number;
    pointerType: string;
    startClientX: number;
    startClientY: number;
    lastClientX: number;
    lastClientY: number;
    pickupClientX: number | null;
    pickupClientY: number | null;
    pickupAnchorOffset: PickupAnchorOffset;
    movingAnchor?: MovingPickupAnchor;
    hasDraggedAfterPickup: boolean;
    activated: boolean;
    cancelled: boolean;
    hintVisible: boolean;
    hintTimer: number | null;
    holdTimer: number | null;
    dragAutopanFrame: number | null;
    dragAutopanPreviousTime: number | null;
    /**
     * Edge autopan may run. A hold starts armed; Pomakni and a carry
     * adoption arm only once the pointer leaves, or pushes further into,
     * the edge band it started in (`isDragEdgeAutopanArmed`).
     */
    dragAutopanArmed: boolean;
    latestPreview: ResolvedPlacementPreview | null;
};

export function RecycleIndicator() {
    const recycleTexture = useTexture(
        typeof recycleArtwork === 'string'
            ? recycleArtwork
            : recycleArtwork.src,
    );
    return (
        <Billboard follow={true} lockX={false} lockY={false} lockZ={false}>
            <animated.mesh position={[0, 0, 0]} scale={[1, 1, 1]}>
                <planeGeometry />
                <meshBasicMaterial
                    transparent
                    map={recycleTexture}
                    map-colorSpace={SRGBColorSpace}
                    depthTest={false}
                    toneMapped={false}
                />
            </animated.mesh>
        </Billboard>
    );
}

function pointerMoveCancelDistance(pointerType: string) {
    return pointerType === 'touch'
        ? touchMoveCancelDistance
        : mouseMoveCancelDistance;
}

function pointerDistance(session: PointerSession, x: number, y: number) {
    return Math.hypot(x - session.startClientX, y - session.startClientY);
}

function activeDragPreviewAffectsTarget(
    preview: ActiveDragPreview | null | undefined,
    target: ActiveDragPreviewTarget,
) {
    return (
        activeDragPreviewTargetMatches(preview?.source, target) ||
        Boolean(findActiveDragPreviewTargetOffset(preview?.targets, target))
    );
}

export function getMovingPickupAnchor(
    actor: Group | null | undefined,
    home: Vector3,
): MovingPickupAnchor | undefined {
    if (!actor?.visible || actor.scale.x <= 0) return;
    const offsetFromHome = actor.position.clone().sub(home);
    if (offsetFromHome.lengthSq() < 1e-8) return;

    actor.updateWorldMatrix(true, true);
    return {
        position: actor.getWorldPosition(new Vector3()),
        offsetFromHome,
        topY: new Box3().setFromObject(actor).max.y,
    };
}

function getPickupVisualAnchor(
    anchor: MovingPickupAnchor | undefined,
    lift = 0,
): BlockOptionsVisualAnchor | undefined {
    if (!anchor) return;
    const { x, y, z } = anchor.position;
    return { x, y: y + lift, z, topY: anchor.topY + lift };
}

export function getPickupSpringPose(
    x: number,
    y: number,
    z: number,
    anchor?: MovingPickupAnchor,
): { internalPosition: Vector3Tuple; visualOffset: Vector3Tuple } {
    const offset = anchor?.offsetFromHome;
    return {
        internalPosition: [x, y, z],
        visualOffset: offset ? [-offset.x, -offset.y, -offset.z] : [0, 0, 0],
    };
}

const pickupRestPose = { ...getPickupSpringPose(0, 0, 0), scale: 1 };

const placementPreviewEpsilon = 0.0001;

function placementPreviewNumbersEqual(left: number, right: number) {
    return Math.abs(left - right) <= placementPreviewEpsilon;
}

function placementPreviewTargetsEqual(
    left: ResolvedPlacementPreview['targetOffsets'],
    right: ResolvedPlacementPreview['targetOffsets'],
) {
    if (left.length !== right.length) {
        return false;
    }

    return left.every((leftTarget, index) => {
        const rightTarget = right[index];
        return (
            Boolean(rightTarget) &&
            activeDragPreviewTargetMatches(leftTarget, rightTarget) &&
            placementPreviewNumbersEqual(
                leftTarget.hoverHeight,
                rightTarget?.hoverHeight ?? Number.NaN,
            )
        );
    });
}

function resolvedPlacementPreviewsEqual(
    left: ResolvedPlacementPreview | null | undefined,
    right: ResolvedPlacementPreview | null | undefined,
) {
    if (left === right) {
        return true;
    }
    if (!left || !right) {
        return false;
    }

    return (
        placementPreviewNumbersEqual(left.relative.x, right.relative.x) &&
        placementPreviewNumbersEqual(left.relative.z, right.relative.z) &&
        placementPreviewNumbersEqual(
            left.previewHoverHeight,
            right.previewHoverHeight,
        ) &&
        left.hoveredGardenBoxBlockId === right.hoveredGardenBoxBlockId &&
        left.canStoreInGardenBox === right.canStoreInGardenBox &&
        left.nextIsOverRecycler === right.nextIsOverRecycler &&
        left.nextIsBlocked === right.nextIsBlocked &&
        placementPreviewTargetsEqual(left.targetOffsets, right.targetOffsets)
    );
}

export function PickableGroup(props: PickableGroupProps) {
    const actions = useContext(EntityInteractionActionsContext);
    const group = <PickableGroupContent {...props} />;
    return actions ? (
        group
    ) : (
        <EntityInteractionActionsProvider>
            {group}
        </EntityInteractionActionsProvider>
    );
}

function PickableGroupContent({
    blockProxy = false,
    children,
    interactionTargetKey,
    movingEntityInteraction,
    stack,
    block,
    noControl,
    renderPickupOutline = true,
}: PickableGroupProps) {
    const [dragSprings, dragSpringsApi] = useSpring(() => ({
        from: pickupRestPose,
        config: {
            mass: 0.1,
            tension: 200,
            friction: 10,
        },
    }));
    const { spawn } = useParticles();
    const {
        blocksData,
        deleteBlocks,
        getCurrentGarden,
        moveBlock,
        recycleBlock,
        storeBlockInGardenBox,
    } = useEntityInteractionActions();
    const gameStateStore = useContext(GameStateContext);
    const closeup = useGameState((state) => state.view === 'closeup');
    const camera = useThree((state) => state.camera);
    const gl = useThree((state) => state.gl);
    const getThree = useThree((state) => state.get);
    const { domElement } = gl;
    const dragState = useRef({
        pt: new Vector3(),
        dest: new Vector3(),
        relative: new Vector3(),
        projected: new Vector3(),
    });
    const raycaster = useRef(new Raycaster());
    const pointerVector = useRef(new Vector2());
    const currentStackHeight = getStackHeight(blocksData, stack, block);

    const snowContacts = useSnowContacts();
    const effectsAudioMixer = useGameState((state) => state.audio.effects);
    const gameCamera = useGameState((state) => state.gameCamera);
    const setIsDragging = useGameState((state) => state.setIsDragging);
    const pickupSound = effectsAudioMixer.useSoundEffect(
        'https://cdn.gredice.com/sounds/effects/Pick Grass 01.mp3',
    );
    const dropSound = effectsAudioMixer.useSoundEffect(
        'https://cdn.gredice.com/sounds/effects/Drop Grass 01.mp3',
    );

    const setPickupBlock = useGameState((state) => state.setPickupBlock);
    const setPickupSelectionTargets = useGameState(
        (state) => state.setPickupSelectionTargets,
    );
    const clearPickupSelectionTargets = useGameState(
        (state) => state.clearPickupSelectionTargets,
    );
    const disturbAnimals = useGameState((state) => state.disturbAnimals);
    const bounceBlock = useGameState((state) => state.bounceBlock);
    const setActiveDragPreview = useGameState(
        (state) => state.setActiveDragPreview,
    );
    const setStationaryPickupOutlineTarget = useGameState(
        (state) => state.setStationaryPickupOutlineTarget,
    );
    const setItemsHudDropTargetActive = useGameState(
        (state) => state.setItemsHudDropTargetActive,
    );
    const isLocalHudPreview = useIsLocalHudPreview();
    const localSandboxStorageKey = useGameState(
        (state) => state.localSandboxStorageKey,
    );
    // The options pop-up, remove dialog or Expand is about this block (D19).
    const isEditingTarget = useGameState(
        (state) =>
            !blockProxy &&
            getBlockEditingHighlightBlockId(state.blockEditing) === block.id,
    );
    const { track } = useGameAnalytics();

    const [isBlocked, setIsBlocked] = useState(false);
    const [isOverRecycler, setIsOverRecycler] = useState(false);
    const [pickupOutlineVisible, setPickupOutlineVisible] = useState(false);

    const blockIndex = stack.blocks.indexOf(block);
    const activePreviewTarget = useMemo(
        () =>
            createActiveDragPreviewTarget({
                blockId: block.id,
                blockIndex,
                stackPosition: {
                    x: stack.position.x,
                    z: stack.position.z,
                },
            }),
        [block.id, blockIndex, stack.position.x, stack.position.z],
    );
    const activeDragPreview = useGameState((state) =>
        activeDragPreviewAffectsTarget(
            state.activeDragPreview,
            activePreviewTarget,
        )
            ? state.activeDragPreview
            : null,
    );
    const isPreviewSource = activeDragPreviewTargetMatches(
        activeDragPreview?.source,
        activePreviewTarget,
    );
    const sourcePickupSelectionTargets = useGameState((state) =>
        isPreviewSource ? state.pickupSelectionTargets : null,
    );
    const activePreviewTargetOffset = findActiveDragPreviewTargetOffset(
        activeDragPreview?.targets,
        activePreviewTarget,
    );
    const isPreviewTarget = Boolean(activePreviewTargetOffset);
    const wasPreviewTarget = useRef(false);
    const shouldResetTargetOnPreviewEnd = useRef(false);
    const previousStackPosition = useRef({
        x: stack.position.x,
        z: stack.position.z,
    });
    const pointerSession = useRef<PointerSession | null>(null);
    const pointerSessionCleanup = useRef<(() => void) | null>(null);
    const refreshPlacementPreviewFromSessionRef = useRef<
        ((session: PointerSession) => void) | null
    >(null);
    const startMenuMoveRef = useRef<
        ((blockId: string, pointer: BlockMovePointer | null) => boolean) | null
    >(null);

    const stopDragAutopan = useCallback((session: PointerSession) => {
        if (session.dragAutopanFrame !== null) {
            window.cancelAnimationFrame(session.dragAutopanFrame);
            session.dragAutopanFrame = null;
        }
        session.dragAutopanPreviousTime = null;
    }, []);

    useEffect(() => {
        const hasStackPositionChanged =
            previousStackPosition.current.x !== stack.position.x ||
            previousStackPosition.current.z !== stack.position.z;

        if (hasStackPositionChanged || (closeup && wasPreviewTarget.current)) {
            dragSpringsApi.set(pickupRestPose);
            setIsBlocked(false);
            setIsOverRecycler(false);
        }

        previousStackPosition.current = {
            x: stack.position.x,
            z: stack.position.z,
        };
    }, [closeup, dragSpringsApi, stack.position.x, stack.position.z]);

    useEffect(() => {
        if (isPreviewSource) {
            return;
        }

        if (activePreviewTargetOffset && activeDragPreview) {
            wasPreviewTarget.current = true;
            shouldResetTargetOnPreviewEnd.current =
                activeDragPreview.isBlocked ||
                (Math.abs(activeDragPreview.relative.x) <= 0.0001 &&
                    Math.abs(activeDragPreview.relative.z) <= 0.0001);
            dragSpringsApi.start({
                ...getPickupSpringPose(
                    activeDragPreview.relative.x,
                    activePreviewTargetOffset.hoverHeight + pickupLift,
                    activeDragPreview.relative.z,
                ),
            });
            return;
        }

        if (!activeDragPreview && wasPreviewTarget.current) {
            wasPreviewTarget.current = false;
            if (shouldResetTargetOnPreviewEnd.current) {
                dragSpringsApi.start(pickupRestPose);
            }
            shouldResetTargetOnPreviewEnd.current = false;
        }
    }, [
        activeDragPreview,
        activePreviewTargetOffset,
        isPreviewSource,
        dragSpringsApi,
    ]);

    useLayoutEffect(() => {
        if (renderPickupOutline || !pickupOutlineVisible) {
            return;
        }

        setStationaryPickupOutlineTarget(activePreviewTarget);
        return () => setStationaryPickupOutlineTarget(null);
    }, [
        activePreviewTarget,
        pickupOutlineVisible,
        renderPickupOutline,
        setStationaryPickupOutlineTarget,
    ]);

    useLayoutEffect(() => {
        if (closeup) return;
        return () => {
            const session = pointerSession.current;
            if (!session) {
                return;
            }

            pointerSession.current = null;
            if (movingEntityInteraction)
                movingEntityInteraction.pressed = false;
            if (session.hintTimer) {
                window.clearTimeout(session.hintTimer);
            }
            if (session.holdTimer) {
                window.clearTimeout(session.holdTimer);
            }
            stopDragAutopan(session);
            pointerSessionCleanup.current?.();
            pointerSessionCleanup.current = null;
            setPickupOutlineVisible(false);
            // The hint lifts the block before activation. A retained group
            // will no longer get pointerup to put it back.
            dragSpringsApi.set(pickupRestPose);
            if (!session.activated) {
                return;
            }

            setIsBlocked(false);
            setIsOverRecycler(false);
            // The drag cannot finish without this group, so let go of the
            // block: a pickup left in the store blocks hover, rotation and
            // every later pickup.
            suppressBlockInteractions(suppressClickAfterDragMs);
            const gameState = gameStateStore?.getState();
            gameState?.setActiveDragPreview(null);
            gameState?.setPickupBlock(null);
            gameState?.clearPickupSelectionTargets();
            gameState?.setItemsHudDropTargetActive(false);
        };
    }, [
        closeup,
        gameStateStore,
        dragSpringsApi,
        movingEntityInteraction,
        stopDragAutopan,
    ]);

    // Pomakni in the options pop-up hands its pointer to this group, which
    // starts the pickup synchronously inside the button's pointerdown (D18).
    // Proxies stay out: the first receiver for a block id wins, and a sheep
    // would lift instead of its fold.
    useEffect(() => {
        if (!gameStateStore || noControl || blockProxy || closeup) {
            return;
        }

        return gameStateStore
            .getState()
            .registerBlockMoveReceiver(
                ({ blockId, pointer }) =>
                    startMenuMoveRef.current?.(blockId, pointer) ?? false,
            );
    }, [blockProxy, closeup, gameStateStore, noControl]);

    function getMovingSegments(
        garden: CurrentGarden | null | undefined = getCurrentGarden(),
    ): MovingSegment[] {
        if (!garden || blockIndex < 0) {
            return [];
        }

        const sourceBlocks = stack.blocks.slice(blockIndex);
        if (sourceBlocks.length === 0) {
            return [];
        }

        const raisedBed = findRaisedBedByBlockId(garden, block.id);
        const canRecycle = garden
            ? (raisedBed?.status ?? 'new') === 'new'
            : false;
        const canRecycleSelection = canRecycle && sourceBlocks.length === 1;

        return createPickupSelectionMovingSegments({
            blockData: blocksData,
            canRecyclePrimarySegment: canRecycleSelection,
            primaryTarget: activePreviewTarget,
            selectedTargets:
                gameStateStore?.getState().pickupSelectionTargets ?? [],
            stacks: garden.stacks,
        });
    }

    function createPlacementPreviewResolver(
        garden: CurrentGarden | null | undefined = getCurrentGarden(),
    ) {
        if (!garden || !blocksData || blockIndex < 0) {
            return null;
        }

        const movingSegments = getMovingSegments(garden);
        if (movingSegments.length === 0) {
            return null;
        }
        return createPickupPlacementPreviewResolver({
            blockData: blocksData,
            gardenIsSandbox: garden.isSandbox,
            localSandboxStorageKey,
            movingSegments,
            stacks: garden.stacks,
        });
    }

    function getPlacementCandidateDestinations(seedDestination: {
        x: number;
        z: number;
    }) {
        const candidates = new Map<string, { x: number; z: number }>();
        const addCandidate = (x: number, z: number) => {
            candidates.set(`${x}|${z}`, { x, z });
        };

        for (
            let x = seedDestination.x - placementSnapSearchRadius;
            x <= seedDestination.x + placementSnapSearchRadius;
            x++
        ) {
            for (
                let z = seedDestination.z - placementSnapSearchRadius;
                z <= seedDestination.z + placementSnapSearchRadius;
                z++
            ) {
                addCandidate(x, z);
            }
        }

        addCandidate(stack.position.x, stack.position.z);

        return candidates.values();
    }

    function getProjectedPointerDistanceSquared({
        x,
        y,
        z,
        clientX,
        clientY,
        rect,
    }: {
        x: number;
        y: number;
        z: number;
        clientX: number;
        clientY: number;
        rect: DOMRect;
    }) {
        const projected = dragState.current.projected
            .set(x, y, z)
            .project(camera);
        if (projected.z < -1 || projected.z > 1) {
            return Number.POSITIVE_INFINITY;
        }

        const screenX = rect.left + ((projected.x + 1) / 2) * rect.width;
        const screenY = rect.top + ((1 - projected.y) / 2) * rect.height;
        return (screenX - clientX) ** 2 + (screenY - clientY) ** 2;
    }

    function resolvePlacementPreviewAtDestination(
        destination: {
            x: number;
            z: number;
        },
        resolver?: PickupPlacementPreviewResolver | null,
    ) {
        const { relative } = dragState.current;
        relative.set(
            destination.x - stack.position.x,
            0,
            destination.z - stack.position.z,
        );
        return (
            (resolver ?? createPlacementPreviewResolver())?.resolveForRelative(
                relative,
            ) ?? null
        );
    }

    function resolvePlacementPreview(
        clientX: number,
        clientY: number,
        pickupAnchorOffset: PickupAnchorOffset,
    ): ResolvedPlacementPreview | null {
        const garden = getCurrentGarden();
        if (!garden || !blocksData || blockIndex < 0) {
            return null;
        }

        const rect = domElement.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) {
            return null;
        }
        const resolver = createPlacementPreviewResolver(garden);
        if (!resolver) {
            return null;
        }

        const { pt, dest } = dragState.current;
        pt.set(
            ((clientX - rect.left) / rect.width) * 2 - 1,
            ((rect.top - clientY) / rect.height) * 2 + 1,
            0,
        );

        pointerVector.current.set(pt.x, pt.y);
        raycaster.current.setFromCamera(pointerVector.current, camera);
        const isIntersecting = raycaster.current.ray.intersectPlane(
            groundPlane,
            pt,
        );
        if (!isIntersecting) {
            return null;
        }

        dest.set(
            pt.x - pickupAnchorOffset.x,
            0,
            pt.z - pickupAnchorOffset.z,
        ).round();

        let closestPreview: ResolvedPlacementPreview | null = null;
        let closestDistanceSquared = Number.POSITIVE_INFINITY;

        for (const candidateDestination of getPlacementCandidateDestinations({
            x: dest.x,
            z: dest.z,
        })) {
            const preview = resolvePlacementPreviewAtDestination(
                candidateDestination,
                resolver,
            );
            if (!preview) {
                continue;
            }

            const distanceSquared = getProjectedPointerDistanceSquared({
                x: candidateDestination.x + pickupAnchorOffset.x,
                y:
                    (currentStackHeight ?? 0) +
                    preview.previewHoverHeight +
                    pickupLift +
                    pickupAnchorOffset.y,
                z: candidateDestination.z + pickupAnchorOffset.z,
                clientX,
                clientY,
                rect,
            });

            if (distanceSquared < closestDistanceSquared) {
                closestDistanceSquared = distanceSquared;
                closestPreview = preview;
            }
        }

        return closestPreview;
    }

    function clearSessionTimers(session: PointerSession) {
        if (session.hintTimer) {
            window.clearTimeout(session.hintTimer);
            session.hintTimer = null;
        }
        if (session.holdTimer) {
            window.clearTimeout(session.holdTimer);
            session.holdTimer = null;
        }
    }

    function cleanupPointerSessionListeners() {
        pointerSessionCleanup.current?.();
        pointerSessionCleanup.current = null;
    }

    function resetPickupVisualState() {
        setActiveDragPreview(null);
        clearPickupInteractionState();
    }

    function clearPickupInteractionState() {
        setIsBlocked(false);
        setIsOverRecycler(false);
        setPickupOutlineVisible(false);
        setPickupBlock(null);
        clearPickupSelectionTargets();
        setItemsHudDropTargetActive(false);
    }

    function createActivePreviewResetQueue() {
        let resetQueued = false;

        const clearAfterSceneCommit = () => {
            const previewToClear =
                gameStateStore?.getState().activeDragPreview ?? null;

            // Keep the drag preview through one paint so React Query's optimistic stack update can commit first.
            window.requestAnimationFrame(() => {
                window.requestAnimationFrame(() => {
                    if (
                        previewToClear &&
                        gameStateStore?.getState().activeDragPreview !==
                            previewToClear
                    ) {
                        return;
                    }

                    setActiveDragPreview(null);
                });
            });
        };

        return {
            queue: () => {
                if (resetQueued) {
                    return;
                }

                resetQueued = true;
                clearAfterSceneCommit();
            },
            resetIfUnqueued: () => {
                if (!resetQueued) {
                    setActiveDragPreview(null);
                }
            },
        };
    }

    function cancelPointerSession(resetSpring: boolean) {
        const session = pointerSession.current;
        if (!session) {
            return;
        }

        session.cancelled = true;
        clearSessionTimers(session);
        stopDragAutopan(session);
        pointerSession.current = null;
        if (movingEntityInteraction) movingEntityInteraction.pressed = false;
        cleanupPointerSessionListeners();
        setPickupOutlineVisible(false);
        setItemsHudDropTargetActive(false);
        if (resetSpring) {
            dragSpringsApi.start(pickupRestPose);
        }
    }

    function refreshPlacementPreviewFromSession(session: PointerSession) {
        if (
            session.movingAnchor &&
            !session.hasDraggedAfterPickup &&
            !session.awaitingPointer
        )
            return;
        const preview = resolvePlacementPreview(
            session.lastClientX,
            session.lastClientY,
            session.pickupAnchorOffset,
        );
        if (!preview) {
            return;
        }

        if (resolvedPlacementPreviewsEqual(session.latestPreview, preview)) {
            return;
        }

        session.latestPreview = preview;
        applyActivePreview(preview, session.movingAnchor);
    }
    refreshPlacementPreviewFromSessionRef.current =
        refreshPlacementPreviewFromSession;

    useEffect(() => {
        const session = pointerSession.current;
        if (!isPreviewSource || !sourcePickupSelectionTargets || !session) {
            return;
        }

        refreshPlacementPreviewFromSessionRef.current?.(session);
    }, [isPreviewSource, sourcePickupSelectionTargets]);

    /**
     * Starts the edge autopan once the session is armed for it: at once for
     * a hold, and for Pomakni or a carry tap only after the pointer leaves,
     * or pushes further into, the edge band it started in.
     */
    function armDragAutopan(session: PointerSession) {
        if (!session.dragAutopanArmed) {
            session.dragAutopanArmed = isDragEdgeAutopanArmed({
                pointer: {
                    clientX: session.lastClientX,
                    clientY: session.lastClientY,
                },
                start: {
                    clientX: session.pickupClientX ?? session.startClientX,
                    clientY: session.pickupClientY ?? session.startClientY,
                },
                viewport: domElement.getBoundingClientRect(),
            });
        }
        if (session.dragAutopanArmed) {
            startDragAutopan(session);
        }
    }

    function startDragAutopan(session: PointerSession) {
        if (session.dragAutopanFrame !== null || !gameCamera) {
            return;
        }

        const tick = (timestamp: number) => {
            const activeSession = pointerSession.current;
            if (
                activeSession !== session ||
                activeSession.cancelled ||
                !activeSession.activated
            ) {
                stopDragAutopan(session);
                return;
            }

            const pointer = {
                clientX: activeSession.lastClientX,
                clientY: activeSession.lastClientY,
            };
            if (
                isPointOverItemsHudDropTarget(pointer.clientX, pointer.clientY)
            ) {
                activeSession.dragAutopanPreviousTime = timestamp;
                activeSession.dragAutopanFrame =
                    window.requestAnimationFrame(tick);
                return;
            }

            const previousTime =
                activeSession.dragAutopanPreviousTime ?? timestamp;
            activeSession.dragAutopanPreviousTime = timestamp;
            const frameDeltaSeconds = Math.max(
                0,
                (timestamp - previousTime) / 1000,
            );
            const didPan = gameCamera.panByDragEdge(pointer, frameDeltaSeconds);

            if (didPan) {
                refreshPlacementPreviewFromSession(activeSession);
            }

            activeSession.dragAutopanFrame = window.requestAnimationFrame(tick);
        };

        session.dragAutopanFrame = window.requestAnimationFrame(tick);
    }

    function applyActivePreview(
        preview: ResolvedPlacementPreview,
        movingAnchor?: MovingPickupAnchor,
    ) {
        setIsOverRecycler((current) =>
            current === preview.nextIsOverRecycler
                ? current
                : preview.nextIsOverRecycler,
        );
        setIsBlocked((current) =>
            current === preview.nextIsBlocked ? current : preview.nextIsBlocked,
        );
        setActiveDragPreview({
            source: activePreviewTarget,
            targets: preview.targetOffsets,
            hoveredGardenBoxBlockId: preview.hoveredGardenBoxBlockId,
            relative: {
                x: preview.relative.x,
                z: preview.relative.z,
            },
            isBlocked: preview.nextIsBlocked,
            isOverRecycler: preview.nextIsOverRecycler,
        });
        dragSpringsApi.start({
            ...getPickupSpringPose(
                preview.relative.x,
                preview.previewHoverHeight + pickupLift,
                preview.relative.z,
                movingAnchor,
            ),
            scale: pointerSession.current?.movingAnchor ? 1 : 1.02,
        });
        if (movingAnchor) {
            const state = gameStateStore?.getState();
            const carry = state?.blockEditing;
            if (
                state &&
                carry?.mode === 'carry' &&
                carry.blockId === block.id
            ) {
                const y =
                    currentStackHeight +
                    preview.previewHoverHeight +
                    pickupLift;
                state.setBlockEditingCarry({
                    pointerType: carry.pointerType,
                    visualAnchor: {
                        x: stack.position.x + preview.relative.x,
                        y,
                        z: stack.position.z + preview.relative.z,
                        topY: y + movingAnchor.topY - movingAnchor.position.y,
                    },
                });
            }
        }
    }

    function readMovingAnchor(): MovingPickupAnchor | undefined {
        if (!movingEntityInteraction) return;
        return getMovingPickupAnchor(
            movingEntityInteraction.actor,
            stack.position.clone().setY(currentStackHeight),
        );
    }

    function playInteractionBounce(kind: 'pickup' | 'tap') {
        if (movingEntityInteraction)
            movingEntityInteraction.bounceAnchor =
                movingEntityInteraction.actor?.position.clone() ?? null;
        bounceBlock(block.id, kind);
    }

    function activatePickup() {
        const session = pointerSession.current;
        if (!session || session.cancelled || session.activated) {
            return;
        }

        const preview = resolvePlacementPreviewAtDestination({
            x: stack.position.x,
            z: stack.position.z,
        });
        if (!preview) {
            cancelPointerSession(true);
            return;
        }

        session.activated = true;
        session.pickupClientX = session.lastClientX;
        session.pickupClientY = session.lastClientY;
        session.hasDraggedAfterPickup = false;
        session.latestPreview = session.movingAnchor ? null : preview;
        setIsDragging(false);
        setPickupOutlineVisible(true);
        setPickupBlock(block);
        setPickupSelectionTargets([activePreviewTarget]);
        useHoveredBlockStore.getState().setHoveredBlock(null);
        const origin =
            session.movingAnchor?.position ??
            stack.position.clone().setY(currentStackHeight);
        disturbAnimals({
            sourceBlockId: block.id,
            sourceBlockName: block.name,
            position: { x: origin.x, y: origin.y, z: origin.z },
            radius: animalPickupDisturbanceRadius,
        });
        pickupSound.play();
        snowContacts?.block(
            block.name,
            session.movingAnchor?.position ?? stack.position,
        );
        triggerPickHaptic(isLocalHudPreview);
        spawn(resolveBlockParticleType(block.name), origin, 4);
        playInteractionBounce('pickup');
        applyActivePreview(preview);
    }

    async function finishPickup(
        preview: ResolvedPlacementPreview | null,
        {
            hudDropRequested,
            movingAnchor,
        }: {
            hudDropRequested: boolean;
            movingAnchor?: MovingPickupAnchor;
        },
    ) {
        const garden = getCurrentGarden();
        const raisedBed = findRaisedBedByBlockId(garden, block.id);
        const movingSegments = getMovingSegments(garden);
        const hudDropAction = hudDropRequested
            ? resolvePickupHudDropAction({
                  forceDelete: Boolean(garden?.isSandbox),
                  movingSegments,
              })
            : null;
        const blockIdsToDelete =
            hudDropAction?.type === 'delete' ? hudDropAction.blockIds : [];

        if (blockIdsToDelete.length > 0) {
            resetPickupVisualState();
            dragSpringsApi.start({
                ...(preview
                    ? getPickupSpringPose(
                          preview.relative.x,
                          preview.previewHoverHeight + 0.2,
                          preview.relative.z,
                          movingAnchor,
                      )
                    : getPickupSpringPose(0, pickupLift, 0)),
                scale: movingAnchor ? 1 : 0.1,
            });
            dropSound.play();
            snowContacts?.block(block.name, stack.position);
            triggerPlaceHaptic(isLocalHudPreview);
            try {
                await deleteBlocks({
                    blockIds: blockIdsToDelete,
                });
            } finally {
                dragSpringsApi.start(pickupRestPose);
            }
            return;
        }

        if (hudDropAction?.type === 'recycle') {
            clearPickupInteractionState();
            const activePreviewReset = createActivePreviewResetQueue();
            dragSpringsApi.start({
                ...(preview
                    ? getPickupSpringPose(
                          preview.relative.x,
                          -1.5,
                          preview.relative.z,
                          movingAnchor,
                      )
                    : getPickupSpringPose(0, -1.5, 0)),
                scale: movingAnchor ? 1 : 0.1,
            });
            triggerPlaceHaptic(isLocalHudPreview);
            await recycleBlock({
                position: stack.position,
                blockId: block.id,
                blockIndex,
                raisedBedId: raisedBed?.id,
                onOptimisticUpdate: activePreviewReset.queue,
            }).finally(activePreviewReset.resetIfUnqueued);
            return;
        }

        if (hudDropRequested) {
            resetPickupVisualState();
            dragSpringsApi.start(pickupRestPose);
            return;
        }

        if (!preview || preview.nextIsBlocked) {
            resetPickupVisualState();
            dragSpringsApi.start(pickupRestPose);
            return;
        }

        const relative = preview.relative;
        const hasMoved =
            Math.abs(relative.x) > 0.0001 || Math.abs(relative.z) > 0.0001;

        if (
            !hasMoved &&
            !preview.canStoreInGardenBox &&
            !preview.nextIsOverRecycler
        ) {
            resetPickupVisualState();
            dragSpringsApi.start(pickupRestPose);
            return;
        }

        const previewDropPosition = stack.position
            .clone()
            .add(relative)
            .setY(preview.previewHoverHeight + currentStackHeight);

        if (preview.canStoreInGardenBox && preview.hoveredGardenBoxBlockId) {
            clearPickupInteractionState();
            const activePreviewReset = createActivePreviewResetQueue();
            dragSpringsApi.start({
                ...getPickupSpringPose(
                    relative.x,
                    preview.previewHoverHeight + 0.2,
                    relative.z,
                    movingAnchor,
                ),
                scale: movingAnchor ? 1 : 0.1,
            });
            dropSound.play();
            snowContacts?.block(
                block.name,
                stack.position,
                previewDropPosition,
            );
            triggerPlaceHaptic(isLocalHudPreview);
            spawn(resolveBlockParticleType(block.name), previewDropPosition, 8);
            const blockDataForInventory = getBlockDataByName(
                blocksData,
                block.name,
            );

            await storeBlockInGardenBox({
                sourcePosition: {
                    x: stack.position.x,
                    z: stack.position.z,
                },
                blockIndex,
                sourceBlockId: block.id,
                blockName: block.name,
                blockEntityId: blockDataForInventory?.id.toString(),
                blockLabel:
                    blockDataForInventory?.information?.label ?? block.name,
                gardenBoxBlockId: preview.hoveredGardenBoxBlockId,
                onOptimisticUpdate: activePreviewReset.queue,
            }).finally(activePreviewReset.resetIfUnqueued);
            return;
        }

        if (preview.nextIsOverRecycler) {
            clearPickupInteractionState();
            const activePreviewReset = createActivePreviewResetQueue();
            dragSpringsApi.start({
                ...getPickupSpringPose(
                    relative.x,
                    -1.5,
                    relative.z,
                    movingAnchor,
                ),
                scale: movingAnchor ? 1 : 0.1,
            });
            triggerPlaceHaptic(isLocalHudPreview);
            await recycleBlock({
                position: stack.position,
                blockId: block.id,
                blockIndex,
                raisedBedId: raisedBed?.id,
                onOptimisticUpdate: activePreviewReset.queue,
            }).finally(activePreviewReset.resetIfUnqueued);
            return;
        }

        const moveRequests = createPickupSelectionMoveRequests(
            movingSegments,
            relative,
        );
        const [primaryMoveRequest, ...additionalBlockMoves] = moveRequests;
        if (!primaryMoveRequest) {
            resetPickupVisualState();
            dragSpringsApi.start(pickupRestPose);
            return;
        }

        clearPickupInteractionState();
        const activePreviewReset = createActivePreviewResetQueue();
        dragSpringsApi.start({
            ...getPickupSpringPose(
                relative.x,
                preview.previewHoverHeight,
                relative.z,
                movingAnchor,
            ),
            scale: 1,
        });
        dropSound.play();
        snowContacts?.block(block.name, stack.position, previewDropPosition);
        triggerPlaceHaptic(isLocalHudPreview);
        spawn(resolveBlockParticleType(block.name), previewDropPosition, 8);
        for (const segment of movingSegments) {
            for (const movedBlock of segment.blocks) {
                bounceBlock(movedBlock.id, 'land');
            }
        }

        await moveBlock({
            ...primaryMoveRequest,
            additionalBlocks: additionalBlockMoves,
            onOptimisticUpdate: activePreviewReset.queue,
        }).finally(activePreviewReset.resetIfUnqueued);
    }

    function handleWindowPointerMove(event: PointerEvent) {
        const session = pointerSession.current;
        if (
            !session ||
            event.pointerId !== session.pointerId ||
            // Carry: mouse hover moves the preview through the carry
            // listener; it must not count as a drag or start autopan.
            session.awaitingPointer
        ) {
            return;
        }

        session.lastClientX = event.clientX;
        session.lastClientY = event.clientY;

        if (!session.activated) {
            if (
                pointerDistance(session, event.clientX, event.clientY) >
                pointerMoveCancelDistance(session.pointerType)
            ) {
                cancelPointerSession(session.hintVisible);
            }
            return;
        }

        event.preventDefault();
        if (!session.hasDraggedAfterPickup) {
            const pickupClientX = session.pickupClientX ?? session.startClientX;
            const pickupClientY = session.pickupClientY ?? session.startClientY;

            if (
                Math.hypot(
                    event.clientX - pickupClientX,
                    event.clientY - pickupClientY,
                ) <= pointerMoveCancelDistance(session.pointerType)
            ) {
                return;
            }

            session.hasDraggedAfterPickup = true;
        }
        armDragAutopan(session);

        setItemsHudDropTargetActive(
            isPointOverItemsHudDropTarget(event.clientX, event.clientY),
        );

        refreshPlacementPreviewFromSession(session);
    }

    function handleWindowPointerUp(event: PointerEvent) {
        const session = pointerSession.current;
        if (
            !session ||
            event.pointerId !== session.pointerId ||
            session.awaitingPointer
        ) {
            return;
        }

        clearSessionTimers(session);
        stopDragAutopan(session);

        if (!session.activated) {
            cleanupPointerSessionListeners();
            pointerSession.current = null;
            if (movingEntityInteraction)
                movingEntityInteraction.pressed = false;
            if (session.hintVisible) {
                dragSpringsApi.start(pickupRestPose);
            }
            setPickupOutlineVisible(false);
            return;
        }

        event.preventDefault();
        suppressBlockInteractions(suppressClickAfterDragMs);
        const gameState = gameStateStore?.getState();
        const hudDropRequested = isPointOverItemsHudDropTarget(
            session.lastClientX,
            session.lastClientY,
        );
        // Decided from what the pointer did, not from the re-resolved cell
        // (D1): a still release never moves the block.
        const intent = resolvePickupReleaseIntent({
            origin: session.origin,
            hasDraggedAfterPickup: session.hasDraggedAfterPickup,
            hudDropRequested,
            selectionCount: gameState?.pickupSelectionTargets.length ?? 1,
            optionsEnabled:
                Boolean(gameState) &&
                arePickupReleaseOptionsEnabled({
                    editingMode: gameState?.blockEditing?.mode,
                    hasBlockData: Boolean(blocksData),
                    hasGarden: Boolean(getCurrentGarden()),
                    hasOptionsUi: Boolean(gameState?.isBlockOptionsUiMounted()),
                }),
        });
        if (intent === 'carry') {
            enterCarryMode(session, {
                clientX: event.clientX,
                clientY: event.clientY,
                timeStamp: event.timeStamp,
            });
            return;
        }

        cleanupPointerSessionListeners();
        pointerSession.current = null;
        if (movingEntityInteraction) movingEntityInteraction.pressed = false;
        if (intent === 'options' || intent === 'settle') {
            resetPickupVisualState();
            dragSpringsApi.start(pickupRestPose);
            if (intent === 'options') {
                gameState?.openBlockOptions({
                    blockId: block.id,
                    blockName: block.name,
                    pointerType: session.pointerType,
                    visualAnchor: getPickupVisualAnchor(session.movingAnchor),
                });
            }
            return;
        }

        const preview =
            resolvePlacementPreview(
                session.lastClientX,
                session.lastClientY,
                session.pickupAnchorOffset,
            ) ?? session.latestPreview;
        void finishPickup(preview, {
            hudDropRequested,
            movingAnchor: session.movingAnchor,
        });
        if (session.origin === 'menu') {
            gameState?.closeBlockEditing();
        }
    }

    function handleWindowPointerCancel(event: PointerEvent) {
        const session = pointerSession.current;
        if (
            !session ||
            event.pointerId !== session.pointerId ||
            session.awaitingPointer
        ) {
            return;
        }

        suppressBlockInteractions(suppressClickAfterDragMs);
        resetPickupVisualState();
        cancelPointerSession(true);
    }

    function handlePickupPointerEnter(event: ThreeEvent<PointerEvent>) {
        if (blockIndex < 0 || !event.nativeEvent.shiftKey || !gameStateStore) {
            return false;
        }

        const gameState = gameStateStore.getState();
        const preview = gameState.activeDragPreview;
        if (
            !preview ||
            activeDragPreviewAffectsTarget(preview, activePreviewTarget)
        ) {
            return false;
        }

        const added = gameState.addPickupSelectionTarget(activePreviewTarget);
        if (!added) {
            return false;
        }

        event.stopPropagation();
        triggerSelectionHaptic(isLocalHudPreview);
        return true;
    }

    function handlePointerDown(event: ThreeEvent<PointerEvent>) {
        if (event.button === 0 && handlePickupPointerEnter(event)) {
            return;
        }

        if (
            event.button !== 0 ||
            pointerSession.current ||
            areBlockInteractionsSuppressed() ||
            // Expand owns canvas presses (corner taps, pans), D6.
            gameStateStore?.getState().blockEditing?.mode === 'expand' ||
            !getCurrentGarden() ||
            !blocksData ||
            blockIndex < 0
        ) {
            return;
        }

        event.stopPropagation();

        const nativeEvent = event.nativeEvent;
        const movingAnchor = readMovingAnchor();
        const anchor = movingAnchor?.position ?? stack.position;
        const pickupAnchorOffset = {
            x: event.point.x - anchor.x,
            y:
                event.point.y -
                (movingAnchor?.position.y ?? currentStackHeight ?? 0),
            z: event.point.z - anchor.z,
        };
        const session: PointerSession = {
            origin: 'hold',
            awaitingPointer: false,
            pointerId: nativeEvent.pointerId,
            pointerType: nativeEvent.pointerType,
            startClientX: nativeEvent.clientX,
            startClientY: nativeEvent.clientY,
            lastClientX: nativeEvent.clientX,
            lastClientY: nativeEvent.clientY,
            pickupClientX: null,
            pickupClientY: null,
            pickupAnchorOffset,
            movingAnchor,
            hasDraggedAfterPickup: false,
            activated: false,
            cancelled: false,
            hintVisible: false,
            hintTimer: null,
            holdTimer: null,
            dragAutopanFrame: null,
            dragAutopanPreviousTime: null,
            dragAutopanArmed: true,
            latestPreview: null,
        };
        pointerSession.current = session;
        if (movingEntityInteraction) movingEntityInteraction.pressed = true;

        session.hintTimer = window.setTimeout(() => {
            const activeSession = pointerSession.current;
            if (
                activeSession !== session ||
                activeSession.cancelled ||
                activeSession.activated
            ) {
                return;
            }

            activeSession.hintVisible = true;
            setPickupOutlineVisible(true);
            dragSpringsApi.start({
                ...getPickupSpringPose(0, pickupHintLift, 0),
                scale: session.movingAnchor ? 1 : 1.01,
            });
        }, pickupHintDelayMs);

        session.holdTimer = window.setTimeout(
            activatePickup,
            pickupHoldDelayMs,
        );

        addPointerSessionListeners();
    }

    function addPointerSessionListeners() {
        window.addEventListener('pointermove', handleWindowPointerMove, {
            passive: false,
        });
        window.addEventListener('pointerup', handleWindowPointerUp);
        window.addEventListener('pointercancel', handleWindowPointerCancel);
        pointerSessionCleanup.current = () => {
            window.removeEventListener('pointermove', handleWindowPointerMove);
            window.removeEventListener('pointerup', handleWindowPointerUp);
            window.removeEventListener(
                'pointercancel',
                handleWindowPointerCancel,
            );
        };
    }

    /**
     * Pomakni in the options pop-up: lifts this block for the pointer that
     * pressed the button, synchronously, so the button's own pointerup
     * already reaches this session (D18). Without a pointer (keyboard) the
     * block goes straight to carry mode. Returns whether it claimed the move.
     */
    function startMenuMove(blockId: string, pointer: BlockMovePointer | null) {
        if (
            blockId !== block.id ||
            pointerSession.current ||
            !gameStateStore ||
            !getCurrentGarden() ||
            !blocksData ||
            blockIndex < 0
        ) {
            return false;
        }

        const rect = domElement.getBoundingClientRect();
        const movingAnchor = readMovingAnchor();
        const anchor = movingAnchor?.position ?? stack.position;
        const planeHeight =
            (movingAnchor?.position.y ?? currentStackHeight ?? 0) + pickupLift;
        const pickupAnchorOffset = computeMenuMoveAnchorOffset({
            camera,
            planeHeight,
            pointer,
            rect,
            stackPosition: anchor,
        });
        // A keyboard move starts at the block's own screen point, so the
        // refresh after activation keeps it on its cell (§2.6 D3).
        const { clientX, clientY } = resolveMenuMoveStartPoint({
            camera,
            planeHeight,
            pointer,
            rect,
            stackPosition: anchor,
        });
        const session: PointerSession = {
            origin: 'menu',
            awaitingPointer: false,
            pointerId: pointer?.pointerId ?? keyboardMovePointerId,
            pointerType: pointer?.pointerType ?? 'keyboard',
            startClientX: clientX,
            startClientY: clientY,
            lastClientX: clientX,
            lastClientY: clientY,
            pickupClientX: null,
            pickupClientY: null,
            pickupAnchorOffset,
            movingAnchor,
            hasDraggedAfterPickup: false,
            activated: false,
            cancelled: false,
            hintVisible: false,
            hintTimer: null,
            holdTimer: null,
            dragAutopanFrame: null,
            dragAutopanPreviousTime: null,
            dragAutopanArmed: false,
            latestPreview: null,
        };
        pointerSession.current = session;
        if (movingEntityInteraction) movingEntityInteraction.pressed = true;
        addPointerSessionListeners();
        activatePickup();
        if (!session.activated || pointerSession.current !== session) {
            // No valid preview: activatePickup already ended the session.
            return false;
        }

        if (!pointer) {
            enterCarryMode(session, null);
        }
        track('game_block_move_started', {
            block_name: block.name,
            mode: pointer ? 'drag' : 'carry',
        });
        return true;
    }
    startMenuMoveRef.current = startMenuMove;

    /**
     * Keeps the block lifted after Pomakni was released without dragging,
     * until a tap or click picks its cell (adopt), a press elsewhere or
     * Escape cancels, or the group unmounts.
     * `start` is the Pomakni release (null from the keyboard): a press
     * repeating it right away is a double-click on Pomakni, not a cell.
     */
    function enterCarryMode(
        session: PointerSession,
        start: CarryStartRelease | null,
    ) {
        session.awaitingPointer = true;
        session.hasDraggedAfterPickup = false;
        // The block goes where the player taps, not under the button.
        session.pickupAnchorOffset = { ...centeredPickupAnchorOffset };
        stopDragAutopan(session);
        setItemsHudDropTargetActive(false);

        const isAwaiting = () =>
            pointerSession.current === session &&
            session.awaitingPointer &&
            !session.cancelled;
        const uninstallCarry = installCarryPointerAdoption({
            // drei `Html` overlays (animal bubbles) live in r3f's event
            // source, beside the canvas's own container.
            getR3fRoot: () =>
                resolveCarryPointerRoot(
                    getThree().events.connected,
                    domElement,
                ),
            isAwaiting,
            isOverHudDropTarget: isPointOverItemsHudDropTarget,
            onAdopt: (event) => adoptCarryPointer(session, event),
            onCancel: () => cancelCarry(session),
            onEscape: () => cancelCarry(session),
            onHover: (event) => followCarryHover(session, event),
            start,
        });
        const cleanupSessionListeners = pointerSessionCleanup.current;
        pointerSessionCleanup.current = () => {
            cleanupSessionListeners?.();
            uninstallCarry();
        };
        gameStateStore?.getState().setBlockEditingCarry({
            pointerType: session.pointerType,
            visualAnchor: getPickupVisualAnchor(
                session.movingAnchor,
                pickupLift,
            ),
        });
    }

    function adoptCarryPointer(session: PointerSession, event: PointerEvent) {
        session.pointerId = event.pointerId;
        session.pointerType = event.pointerType;
        session.lastClientX = event.clientX;
        session.lastClientY = event.clientY;
        session.pickupClientX = event.clientX;
        session.pickupClientY = event.clientY;
        // The press itself picks the cell: its release drops there.
        session.hasDraggedAfterPickup = true;
        session.awaitingPointer = false;
        setItemsHudDropTargetActive(
            isPointOverItemsHudDropTarget(event.clientX, event.clientY),
        );
        // A still tap in an edge band must not pan the ground away from
        // the tapped cell; the pan waits until the pointer arms it.
        session.dragAutopanArmed = false;
        refreshPlacementPreviewFromSession(session);
    }

    function followCarryHover(session: PointerSession, event: PointerEvent) {
        session.lastClientX = event.clientX;
        session.lastClientY = event.clientY;
        setItemsHudDropTargetActive(
            isPointOverItemsHudDropTarget(event.clientX, event.clientY),
        );
        refreshPlacementPreviewFromSession(session);
    }

    function cancelCarry(session: PointerSession) {
        if (pointerSession.current !== session) {
            return;
        }

        resetPickupVisualState();
        cancelPointerSession(true);
        gameStateStore?.getState().closeBlockEditing();
    }

    function handleClick(event: ThreeEvent<MouseEvent>) {
        if (
            areBlockInteractionsSuppressed() ||
            gameStateStore?.getState().blockEditing?.mode === 'expand'
        ) {
            event.stopPropagation();
            return;
        }
        if (isDraggedClick(event)) return;
        // Terrain stays put so the floor keeps reading as one surface.
        if (!block.name.startsWith('Block_')) {
            playInteractionBounce('tap');
        }
    }

    useBlockInteractionTargetRegistration(
        noControl || closeup ? undefined : interactionTargetKey,
        {
            block,
            blockIndex,
            stack,
        },
        {
            onClick: handleClick,
            onPickupPointerEnter: handlePickupPointerEnter,
            onPointerDown: handlePointerDown,
        },
    );

    const isGroupedPreviewBlocked =
        isPreviewTarget && (activeDragPreview?.isBlocked ?? false);
    const showBlockedIndicator = isBlocked || isGroupedPreviewBlocked;
    const blockedScaleSprings = useSpring({
        initial: {
            scale: showBlockedIndicator ? 1 : 0,
            opacity: showBlockedIndicator ? 1 : 0,
        },
        scale: showBlockedIndicator ? 1 : 0,
        opacity: showBlockedIndicator ? 1 : 0,
        config: {
            tension: 350,
        },
    });
    const showPickupOutline =
        pickupOutlineVisible || isPreviewTarget || isEditingTarget;
    const blockEntity = getBlockDataByName(blocksData, block.name);
    const indicatorPosition: [number, number, number] = [
        stack.position.x,
        currentStackHeight,
        stack.position.z,
    ];
    const recyclePosition: [number, number, number] = [
        stack.position.x,
        currentStackHeight + 0.2,
        stack.position.z,
    ];

    if (noControl) {
        return <>{children}</>;
    }

    const pickupOutlineContent = renderPickupOutline ? (
        <HoverOutline {...blockPickupOutlineStyle} hovered={showPickupOutline}>
            {children}
        </HoverOutline>
    ) : (
        children
    );
    const dragPosition = dragSprings.internalPosition as unknown as [
        number,
        number,
        number,
    ];
    const visualOffset = dragSprings.visualOffset as unknown as [
        number,
        number,
        number,
    ];
    const blockedIndicator = showBlockedIndicator ? (
        <animated.group
            name={`Interaction:PickupBlocked:${block.id}`}
            scale={blockedScaleSprings.scale}
            position={indicatorPosition}
        >
            <PlacementFootprintIndicator
                blockData={blockEntity}
                color={0xff0000}
                opacity={1}
                rotation={block.rotation}
            />
        </animated.group>
    ) : null;
    const recycleIndicator = isOverRecycler ? (
        <Suspense>
            <animated.group
                name={`Interaction:PickupRecycler:${block.id}`}
                position={recyclePosition}
            >
                <RecycleIndicator />
            </animated.group>
        </Suspense>
    ) : null;

    if (interactionTargetKey) {
        return (
            <>
                {pickupOutlineContent}
                {(blockedIndicator || recycleIndicator) && (
                    <animated.group
                        position={dragPosition}
                        scale={dragSprings.scale}
                    >
                        {blockedIndicator}
                        {recycleIndicator}
                    </animated.group>
                )}
            </>
        );
    }

    return (
        <animated.group
            name={isEditingTarget ? editingOutlineObjectName : ''}
            position={dragPosition}
            scale={dragSprings.scale}
            onPointerEnter={closeup ? undefined : handlePickupPointerEnter}
            onPointerDown={closeup ? undefined : handlePointerDown}
            onClick={closeup ? undefined : handleClick}
        >
            {blockedIndicator}
            {movingEntityInteraction ? (
                <animated.group position={visualOffset}>
                    {pickupOutlineContent}
                </animated.group>
            ) : (
                pickupOutlineContent
            )}
            {recycleIndicator}
        </animated.group>
    );
}
