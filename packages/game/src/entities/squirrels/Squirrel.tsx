import type { ThreeEvent } from '@react-three/fiber';
import {
    useCallback,
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
} from 'react';
import {
    type AnimationAction,
    type Group,
    LoopRepeat,
    MathUtils,
    type Mesh,
    Vector3,
} from 'three';
import { isDraggedClick } from '../../controls/deferredClick';
import { useGameFlags } from '../../GameFlagsContext';
import {
    useSceneDeadline,
    useSceneFixedTimeSeconds,
    useSceneResume,
    useSceneRuntimeVisible,
} from '../../scene/SceneTime';
import { type AnimalDebugEntry, useGameState } from '../../useGameState';
import { useGameGLTF } from '../../utils/useGameGLTF';
import { useActorGroundingShadow } from '../animals/ActorGroundingShadows';
import {
    ActorSpeechBubble,
    useActorHoverSpeech,
} from '../animals/ActorSpeechBubble';
import {
    type AnimalDebugPathPoint,
    AnimalPathDebugIndicator,
    AnimalTargetDebugMarker,
} from '../animals/AnimalDebugIndicators';
import {
    type ActorAnimationRig,
    createActorAnimationRig,
} from '../animals/actorAnimationRig';
import { configureActorMeshShadows } from '../animals/actorMeshShadows';
import { squirrelSpeechMessages } from '../animals/actorSpeechMessages';
import { isFreshGardenAvatarPresence } from '../animals/animalAvatarFollowing';
import { getAnimalMovementYAt } from '../animals/animalMovementTerrain';
import { animalPresenceUpdateIntervalSeconds } from '../animals/animalPresence';
import {
    useFaunaAnimationFrame,
    useFaunaFrame,
    useFaunaRenderFrame,
} from '../animals/FaunaRuntimeProvider';
import { rigidFaunaDetails } from '../animals/rigidFaunaBatches';
import { useFaunaActorCulling } from '../animals/useFaunaActorCulling';
import {
    type PathfindingPlan,
    runLocalPathfindingPlan,
    runPathfindingPlan,
} from '../pathfinding/pathfindingPlan';
import {
    usePathfindingResult,
    usePathfindingTask,
} from '../pathfinding/usePathfinding';
import {
    getSquirrelDwellSeconds,
    getSquirrelMovementRange,
    pickSquirrelRoutineBehavior,
    type SquirrelBehavior,
    type SquirrelRoutineBehavior,
} from './squirrelBehavior';
import { sampleSquirrelCache } from './squirrelCaching';
import type { SquirrelHabitat, SquirrelTarget } from './squirrelHabitat';
import {
    pathHorizontalDistance,
    pathPositionAtDistance,
} from './squirrelMovement';
import { createSquirrelNut } from './squirrelNut';
import {
    findSquirrelPathToCandidate,
    type SquirrelPathResult,
} from './squirrelPathfinding';
import {
    createSquirrelRandom,
    getSquirrelVisitDurationSeconds,
} from './squirrelSpawning';

type SquirrelMovingBehavior = Extract<
    SquirrelBehavior,
    'scamper' | 'bound' | 'flee'
>;
type SquirrelSettledBehavior = Extract<
    SquirrelBehavior,
    'sit' | 'forage' | 'pause'
>;

type MovingSquirrelState = {
    behavior: SquirrelMovingBehavior;
    despawnOnArrival: boolean;
    duration: number;
    from: Vector3;
    path: Vector3[];
    pathDistance: number;
    pathfinding: SquirrelPathResult;
    phase: 'moving';
    startedAt: number;
    target: SquirrelTarget;
};

type SettledSquirrelState = {
    behavior: SquirrelSettledBehavior;
    dwellUntil: number;
    phase: 'settled';
    target: SquirrelTarget;
};

type ExitingSquirrelState = {
    behavior: 'flee';
    destination: Vector3;
    from: Vector3;
    phase: 'exiting';
    startedAt: number;
    target: SquirrelTarget;
};

type SquirrelRuntimeState =
    | MovingSquirrelState
    | SettledSquirrelState
    | ExitingSquirrelState;

type SquirrelAnimationName =
    | 'Squirrel_Scamper'
    | 'Squirrel_Bound'
    | 'Squirrel_Sit'
    | 'Squirrel_Forage'
    | 'Squirrel_Pause'
    | 'Squirrel_Flee';

export const squirrelActorScale = 0.2;
const squirrelSpeechBubbleOffsetY = 0.48;
const squirrelAvatarFleeDistance = 2.2;
const squirrelFleeReactionCooldownSeconds = 4;
const squirrelTreeExitSeconds = 0.34;
const squirrelTreeExitTrunkClearance = 0.24;
const squirrelTurnDamping = 12;
const squirrelPathDebugColor = '#ea580c';
const fullTurn = Math.PI * 2;

const squirrelDebugBehaviors = [
    'scamper',
    'bound',
    'sit',
    'forage',
    'pause',
    'flee',
] satisfies SquirrelBehavior[];

const animationByBehavior = {
    scamper: 'Squirrel_Scamper',
    bound: 'Squirrel_Bound',
    sit: 'Squirrel_Sit',
    forage: 'Squirrel_Forage',
    pause: 'Squirrel_Pause',
    flee: 'Squirrel_Flee',
} satisfies Record<SquirrelBehavior, SquirrelAnimationName>;

function horizontalDistance(
    left: Pick<Vector3, 'x' | 'z'>,
    right: Pick<Vector3, 'x' | 'z'>,
) {
    return Math.hypot(left.x - right.x, left.z - right.z);
}

function facePosition(group: Group, target: Vector3, delta: number) {
    const x = target.x - group.position.x;
    const z = target.z - group.position.z;
    if (Math.hypot(x, z) <= 0.001) {
        return;
    }

    const targetYaw = Math.atan2(x, z);
    const difference =
        MathUtils.euclideanModulo(
            targetYaw - group.rotation.y + Math.PI,
            fullTurn,
        ) - Math.PI;
    group.rotation.y +=
        difference * (1 - Math.exp(-squirrelTurnDamping * delta));
}

function squirrelMovementSpeed(behavior: SquirrelMovingBehavior) {
    if (behavior === 'flee') {
        return 2.05;
    }
    if (behavior === 'bound') {
        return 1.42;
    }
    return 1.02;
}

type SquirrelMovementCandidate = {
    target: SquirrelTarget;
    despawnOnArrival?: boolean;
};

function* planSquirrelMovement({
    behavior,
    candidates,
    from,
    habitat,
    now,
}: {
    behavior: SquirrelMovingBehavior;
    candidates: SquirrelMovementCandidate[];
    from: Vector3;
    habitat: SquirrelHabitat;
    now: number;
}): PathfindingPlan<'squirrelToCandidate', MovingSquirrelState | null> {
    if (candidates.length === 0) return null;
    const result = yield {
        blockedCells: habitat.blockedCells,
        candidates: candidates.map(({ target }) => target.position),
        from,
        surfaces: habitat.groundSurfaces,
    };
    if (!result) return null;
    const candidate = candidates[result.index];
    if (!candidate) return null;
    const path = result.path.points.map(
        (point) => new Vector3(point.x, point.y, point.z),
    );
    const pathDistance = pathHorizontalDistance(path);
    return {
        behavior,
        despawnOnArrival: candidate.despawnOnArrival ?? false,
        duration: MathUtils.clamp(
            pathDistance / squirrelMovementSpeed(behavior),
            behavior === 'flee' ? 0.28 : 0.45,
            behavior === 'flee' ? 4 : 6,
        ),
        from,
        path,
        pathDistance,
        pathfinding: result.path,
        phase: 'moving',
        startedAt: now,
        target: candidate.target,
    };
}

function createSettledState({
    behavior,
    now,
    random,
    target,
}: {
    behavior: SquirrelSettledBehavior;
    now: number;
    random: () => number;
    target: SquirrelTarget;
}): SettledSquirrelState {
    return {
        behavior,
        dwellUntil: now + getSquirrelDwellSeconds({ behavior, random }),
        phase: 'settled',
        target,
    };
}

function createExitingState({
    from,
    habitat,
    now,
    target,
}: {
    from: Vector3;
    habitat: SquirrelHabitat;
    now: number;
    target: SquirrelTarget;
}): ExitingSquirrelState {
    const treeDirection = target.position
        .clone()
        .sub(habitat.treePosition)
        .setY(0);
    if (treeDirection.lengthSq() <= 0.0001) {
        treeDirection.set(0, 0, 1);
    }
    treeDirection.setLength(squirrelTreeExitTrunkClearance);
    const destination = habitat.treePosition
        .clone()
        .add(treeDirection)
        .setY(target.position.y);

    return {
        behavior: 'flee',
        destination,
        from: from.clone(),
        phase: 'exiting',
        startedAt: now,
        target,
    };
}

function* planScheduledDeparture({
    from,
    habitat,
    now,
}: {
    from: Vector3;
    habitat: SquirrelHabitat;
    now: number;
}) {
    if (horizontalDistance(from, habitat.spawnTarget.position) <= 0.02) {
        return createExitingState({
            from,
            habitat,
            now,
            target: habitat.spawnTarget,
        });
    }
    return (
        (yield* planSquirrelMovement({
            behavior: 'flee',
            candidates: [
                { target: habitat.spawnTarget, despawnOnArrival: true },
            ],
            from: from.clone(),
            habitat,
            now,
        })) ?? {
            behavior: 'flee',
            destination: from.clone(),
            from: from.clone(),
            phase: 'exiting',
            startedAt: now,
            target: habitat.spawnTarget,
        }
    );
}

export function createScheduledDepartureState(
    input: Parameters<typeof planScheduledDeparture>[0],
) {
    return runLocalPathfindingPlan(
        planScheduledDeparture(input),
        findSquirrelPathToCandidate,
    );
}

function chooseSettledBehavior(random: () => number): SquirrelSettledBehavior {
    const value = random();
    if (value < 0.45) {
        return 'forage';
    }
    if (value < 0.78) {
        return 'sit';
    }
    return 'pause';
}

function shuffledTargets(targets: SquirrelTarget[], random: () => number) {
    return targets
        .map((target) => ({ rank: random(), target }))
        .sort(
            (left, right) =>
                left.rank - right.rank ||
                left.target.id.localeCompare(right.target.id),
        )
        .map(({ target }) => target);
}

function planRoutineMovement({
    behavior,
    currentTarget,
    from,
    habitat,
    now,
    random,
}: {
    behavior: Extract<SquirrelRoutineBehavior, 'scamper' | 'bound'>;
    currentTarget: SquirrelTarget;
    from: Vector3;
    habitat: SquirrelHabitat;
    now: number;
    random: () => number;
}) {
    const range = getSquirrelMovementRange(behavior);
    const candidates = habitat.roamTargets.filter(
        (target) =>
            target.id !== currentTarget.id &&
            horizontalDistance(from, target.position) <= range,
    );

    return planSquirrelMovement({
        behavior,
        candidates: shuffledTargets(candidates, random).map((target) => ({
            target,
        })),
        from,
        habitat,
        now,
    });
}

function planSquirrelFlee({
    avatarPosition,
    from,
    habitat,
    now,
}: {
    avatarPosition: Vector3;
    from: Vector3;
    habitat: SquirrelHabitat;
    now: number;
}) {
    const currentDistance = horizontalDistance(from, avatarPosition);
    const ranked = (targets: SquirrelTarget[], gain: number) =>
        targets
            .filter(
                (target) =>
                    horizontalDistance(target.position, avatarPosition) >=
                    currentDistance + gain,
            )
            .sort(
                (left, right) =>
                    horizontalDistance(right.position, avatarPosition) -
                        horizontalDistance(left.position, avatarPosition) ||
                    left.id.localeCompare(right.id),
            );
    return planSquirrelMovement({
        behavior: 'flee',
        candidates: [
            ...ranked(habitat.escapeTargets, 0.15).map((target) => ({
                target,
                despawnOnArrival: true,
            })),
            ...ranked(habitat.roamTargets, 0.25).map((target) => ({ target })),
        ],
        from,
        habitat,
        now,
    });
}

export function chooseSquirrelFleeState(
    input: Parameters<typeof planSquirrelFlee>[0],
) {
    return runLocalPathfindingPlan(
        planSquirrelFlee(input),
        findSquirrelPathToCandidate,
    );
}

function createDebugEntry({
    group,
    habitat,
    now,
    runtime,
}: {
    group: Group;
    habitat: SquirrelHabitat;
    now: number;
    runtime: SquirrelRuntimeState;
}): AnimalDebugEntry {
    const moving = runtime.phase === 'moving' ? runtime : null;
    const nextWaypoint = moving?.path[1];
    return {
        activity: runtime.phase === 'exiting' ? 'tree-exit' : runtime.behavior,
        behavior: runtime.behavior,
        debugBehaviors: squirrelDebugBehaviors,
        id: habitat.id,
        label: 'Vjeverica',
        pathfinding: moving
            ? {
                  blockedCellCount: moving.pathfinding.blockedCellCount,
                  distance: moving.pathfinding.distance,
                  nextWaypoint: nextWaypoint
                      ? {
                            x: nextWaypoint.x,
                            y: nextWaypoint.y,
                            z: nextWaypoint.z,
                        }
                      : undefined,
                  status: moving.pathfinding.status,
                  targetCell: moving.pathfinding.targetCell,
                  visitedCellCount: moving.pathfinding.visitedCellCount,
                  waypointCount: moving.path.length,
              }
            : undefined,
        phase: runtime.phase,
        position: {
            x: Number(group.position.x.toFixed(3)),
            y: Number(group.position.y.toFixed(3)),
            z: Number(group.position.z.toFixed(3)),
        },
        species: 'Squirrel',
        targetId: runtime.target.id,
        updatedAt: now,
    };
}

function animationTimeScale(
    runtime: SquirrelRuntimeState | null,
    action: AnimationAction | null | undefined,
) {
    if (runtime?.phase !== 'moving') {
        return 1;
    }
    const clipDuration = action?.getClip().duration ?? 1;
    const speed = squirrelMovementSpeed(runtime.behavior);
    return MathUtils.clamp(speed * clipDuration * 0.9, 0.72, 1.85);
}

export function Squirrel({
    cachingEnabled,
    reducedMotion,
    habitat,
    onDespawn,
    spawnSequence,
}: {
    cachingEnabled: boolean;
    reducedMotion: boolean;
    habitat: SquirrelHabitat;
    onDespawn: (habitatId: string) => void;
    spawnSequence: number;
}) {
    const gltf = useGameGLTF('Squirrel');
    const { enableDebugHudFlag = false } = useGameFlags();
    const fixedTime = useSceneFixedTimeSeconds();
    const visible = useSceneRuntimeVisible();
    const elapsedRef = useRef(0);
    const lastSharedTimeRef = useRef<number | null>(null);
    useSceneResume(
        useCallback(() => {
            lastSharedTimeRef.current = null;
        }, []),
    );
    const cacheInput = useMemo(
        () => (cachingEnabled ? { habitat, sequence: spawnSequence } : null),
        [cachingEnabled, habitat, spawnSequence],
    );
    const plannedCache = usePathfindingResult('squirrelCache', cacheInput);
    const cachePlan = useMemo(() => {
        if (!plannedCache) return null;
        return {
            ...plannedCache,
            path: plannedCache.path.map(({ x, y, z }) => new Vector3(x, y, z)),
            target: {
                ...plannedCache.target,
                position: new Vector3(
                    plannedCache.target.position.x,
                    plannedCache.target.position.y,
                    plannedCache.target.position.z,
                ),
            },
        };
    }, [plannedCache]);
    const cacheStartedAtRef = useRef<number | null>(null);
    const cacheFinishedRef = useRef(false);
    const groupRef = useRef<Group>(null);
    const targetDebugRef = useRef<Group>(null);
    const randomRef = useRef(
        createSquirrelRandom(habitat.seed + spawnSequence * 7919),
    );
    const runtimeRef = useRef<SquirrelRuntimeState | null>(null);
    const pathTask = usePathfindingTask(habitat);
    const activeAnimationRef = useRef<SquirrelAnimationName>('Squirrel_Pause');
    const lastDebugUpdateRef = useRef(0);
    const lastPresenceUpdateRef = useRef(0);
    const lastDebugCommandSequenceRef = useRef(0);
    const lastFleeAtRef = useRef(Number.NEGATIVE_INFINITY);
    // Lifetime is independent of pose animation: reduced motion releases the
    // render lease, but the existing visit must still enter its cooldown.
    const [visitDeadlineMs] = useState(
        () =>
            performance.now() +
            getSquirrelVisitDurationSeconds({
                habitatSeed: habitat.seed,
                spawnSequence,
            }) *
                1000,
    );
    const despawnedRef = useRef(false);
    useSceneDeadline({
        owner: `fauna:squirrel:${habitat.id}:visit`,
        deadlineMs:
            reducedMotion && fixedTime === undefined ? visitDeadlineMs : null,
        callback: () => {
            if (despawnedRef.current) return;
            despawnedRef.current = true;
            if (groupRef.current) groupRef.current.visible = false;
            onDespawn(habitat.id);
        },
    });
    const pathDebugKeyRef = useRef('');
    const [pathDebugPoints, setPathDebugPoints] = useState<
        AnimalDebugPathPoint[]
    >([]);
    const { message: speechMessage, showMessage: showSpeechMessage } =
        useActorHoverSpeech(squirrelSpeechMessages);
    const animalPathfindingDebugVisible = useGameState(
        (state) => state.animalPathfindingDebugVisible,
    );
    const animalTargetsDebugVisible = useGameState(
        (state) => state.animalTargetsDebugVisible,
    );
    const animalDebugCommand = useGameState(
        (state) => state.animalDebugCommand,
    );
    const gardenAvatarPresence = useGameState(
        (state) => state.gardenAvatarPresence,
    );
    const faunaWorld = useGameState((state) => state.faunaWorld);

    const squirrelModel = useMemo(() => {
        const clone = gltf.scene.clone(true);
        const { primaryCasterCount } = configureActorMeshShadows(
            clone,
            (object: Mesh) => {
                object.receiveShadow = true;
            },
        );
        return {
            primaryCasterCount,
            scene: clone,
            nut: createSquirrelNut(clone),
        };
    }, [gltf.scene]);
    useFaunaActorCulling(
        squirrelModel.scene,
        rigidFaunaDetails(gltf.scene, 'Squirrel'),
    );
    // Mixer and actions are created and disposed together so StrictMode's
    // effect replay never leaves actions bound to an uncached root.
    const animationRigRef = useRef<ActorAnimationRig | null>(null);
    useLayoutEffect(() => {
        const animationRig = createActorAnimationRig(
            squirrelModel.scene,
            gltf.animations,
        );
        animationRigRef.current = animationRig;
        return () => {
            animationRigRef.current = null;
            animationRig.dispose();
        };
    }, [gltf.animations, squirrelModel.scene]);
    useEffect(() => {
        if (squirrelModel.nut)
            squirrelModel.scene
                .getObjectByName('Squirrel_HeadPivot')
                ?.add(squirrelModel.nut.mesh);
        return () => {
            squirrelModel.nut?.dispose();
        };
    }, [squirrelModel]);
    const updateGroundingShadow = useActorGroundingShadow({
        id: `squirrel:${habitat.id}`,
        primaryCasterCount: squirrelModel.primaryCasterCount,
        species: 'squirrel',
    });

    const setAnimation = (animation: SquirrelAnimationName) => {
        const animationRig = animationRigRef.current;
        if (!animationRig) return;
        const { actions, mixer } = animationRig;
        const action = actions.get(animation);
        if (activeAnimationRef.current !== animation || !action?.isRunning()) {
            if (fixedTime !== undefined || reducedMotion) mixer.stopAllAction();
            else actions.get(activeAnimationRef.current)?.fadeOut(0.16);
            activeAnimationRef.current = animation;
            action
                ?.reset()
                .setLoop(LoopRepeat, Number.POSITIVE_INFINITY)
                .play();
            if (fixedTime === undefined && !reducedMotion) action?.fadeIn(0.16);
        }
        if (action)
            action.timeScale = animationTimeScale(runtimeRef.current, action);
    };

    useEffect(() => {
        const group = groupRef.current;
        if (!group || runtimeRef.current) {
            return;
        }
        group.position.copy(habitat.spawnTarget.position);
        group.rotation.y = Math.atan2(
            habitat.treePosition.x - group.position.x,
            habitat.treePosition.z - group.position.z,
        );
    }, [habitat.spawnTarget.position, habitat.treePosition]);

    useEffect(() => {
        if (!enableDebugHudFlag) {
            faunaWorld.removeDebug(habitat.id);
        }
        return () => faunaWorld.removeDebug(habitat.id);
    }, [enableDebugHudFlag, habitat.id, faunaWorld]);

    useEffect(
        () => () => faunaWorld.removePresence(habitat.id),
        [habitat.id, faunaWorld],
    );

    useEffect(() => {
        if (!animalTargetsDebugVisible && targetDebugRef.current) {
            targetDebugRef.current.visible = false;
        }
    }, [animalTargetsDebugVisible]);

    useEffect(() => {
        if (!animalPathfindingDebugVisible) {
            pathDebugKeyRef.current = '';
            setPathDebugPoints([]);
        }
    }, [animalPathfindingDebugVisible]);

    const syncDebugIndicators = (runtime: SquirrelRuntimeState | null) => {
        const targetDebug = targetDebugRef.current;
        if (targetDebug) {
            targetDebug.visible = animalTargetsDebugVisible && runtime !== null;
            if (targetDebug.visible && runtime) {
                targetDebug.position.copy(runtime.target.position);
            }
        }

        const key =
            animalPathfindingDebugVisible && runtime?.phase === 'moving'
                ? runtime.path
                      .map(
                          (point) =>
                              `${point.x.toFixed(3)}:${point.y.toFixed(3)}:${point.z.toFixed(3)}`,
                      )
                      .join('|')
                : '';
        if (pathDebugKeyRef.current === key) {
            return;
        }
        pathDebugKeyRef.current = key;
        setPathDebugPoints(
            key && runtime?.phase === 'moving'
                ? runtime.path.map((point) => [point.x, point.y, point.z])
                : [],
        );
    };

    function handlePointerDown(event: ThreeEvent<PointerEvent>) {
        event.stopPropagation();
    }

    function handlePointerOver(event: ThreeEvent<PointerEvent>) {
        event.stopPropagation();
        showSpeechMessage();
    }

    function requestMovement(
        plan: PathfindingPlan<
            'squirrelToCandidate',
            MovingSquirrelState | ExitingSquirrelState | null
        >,
        priority: 'background' | 'interaction',
        fallback?: SquirrelTarget,
    ) {
        pathTask.start(
            (signal) =>
                runPathfindingPlan(
                    'squirrelToCandidate',
                    plan,
                    signal,
                    priority,
                ),
            (movement, now) => {
                if (movement) {
                    cacheFinishedRef.current = true;
                    runtimeRef.current = { ...movement, startedAt: now };
                    if (movement.behavior === 'flee')
                        lastFleeAtRef.current = now;
                } else {
                    const position = groupRef.current?.position;
                    const target =
                        fallback ??
                        (runtimeRef.current?.phase === 'moving' && position
                            ? {
                                  id: `stop:${habitat.id}`,
                                  position: position.clone(),
                              }
                            : undefined);
                    if (target)
                        runtimeRef.current = createSettledState({
                            behavior: 'pause',
                            now,
                            random: randomRef.current,
                            target,
                        });
                }
            },
        );
    }

    function handleClick(event: ThreeEvent<MouseEvent>) {
        event.stopPropagation();
        if (isDraggedClick(event)) return;
        const group = groupRef.current;
        const runtime = runtimeRef.current;
        if (
            !group ||
            !runtime ||
            runtime.phase === 'exiting' ||
            fixedTime !== undefined ||
            reducedMotion
        ) {
            return;
        }
        requestMovement(
            planRoutineMovement({
                behavior: 'bound',
                currentTarget: runtime.target,
                from: group.position.clone(),
                habitat,
                now: elapsedRef.current,
                random: randomRef.current,
            }),
            'interaction',
        );
    }

    useFaunaFrame(
        ({ elapsed: frameElapsed }, delta) => {
            const group = groupRef.current;
            if (!group || despawnedRef.current || !visible) {
                return;
            }
            const sharedTime = fixedTime ?? frameElapsed;
            const lastTime = lastSharedTimeRef.current;
            lastSharedTimeRef.current = sharedTime;
            if (!reducedMotion)
                elapsedRef.current +=
                    lastTime === null ? 0 : Math.max(0, sharedTime - lastTime);
            const now = fixedTime ?? elapsedRef.current;
            pathTask.apply(now);
            const random = randomRef.current;
            let runtime = runtimeRef.current;

            if (!runtime) {
                runtime = createSettledState({
                    behavior: 'pause',
                    now,
                    random,
                    target: habitat.spawnTarget,
                });
                runtimeRef.current = runtime;
                cacheFinishedRef.current = !cachingEnabled;
                group.position.copy(habitat.spawnTarget.position);
            }

            const terrainChange = pathTask.consumeTerrainChange();
            if (terrainChange && runtime.phase === 'moving') {
                const { behavior, despawnOnArrival, target } = runtime;
                const currentTarget = [
                    ...habitat.roamTargets,
                    ...habitat.escapeTargets,
                ].find((candidate) => candidate.id === target.id);
                const from = group.position.clone();
                runtime = createSettledState({
                    behavior: 'pause',
                    now,
                    random,
                    target: { id: `stop:${habitat.id}`, position: from },
                });
                runtimeRef.current = runtime;
                if (!terrainChange.interrupted && currentTarget)
                    requestMovement(
                        planSquirrelMovement({
                            behavior,
                            candidates: [
                                { target: currentTarget, despawnOnArrival },
                            ],
                            from,
                            habitat,
                            now,
                        }),
                        behavior === 'flee' ? 'interaction' : 'background',
                    );
            }

            if (
                animalDebugCommand &&
                animalDebugCommand.sequence !==
                    lastDebugCommandSequenceRef.current &&
                animalDebugCommand.species === 'Squirrel'
            ) {
                lastDebugCommandSequenceRef.current =
                    animalDebugCommand.sequence;
                if (
                    !animalDebugCommand.targetId ||
                    animalDebugCommand.targetId === habitat.id
                ) {
                    cacheFinishedRef.current = true;
                    const behavior = squirrelDebugBehaviors.find(
                        (candidate) =>
                            candidate === animalDebugCommand.behavior,
                    );
                    if (behavior === 'flee') {
                        // The departure route also covers a squirrel still
                        // standing on its spawn spot (no path to run), so the
                        // command always ends the visit instead of being lost.
                        requestMovement(
                            planScheduledDeparture({
                                from: group.position.clone(),
                                habitat,
                                now,
                            }),
                            'interaction',
                        );
                    } else if (behavior === 'scamper' || behavior === 'bound') {
                        requestMovement(
                            planRoutineMovement({
                                behavior,
                                currentTarget: runtime.target,
                                from: group.position.clone(),
                                habitat,
                                now,
                                random,
                            }),
                            'interaction',
                        );
                    } else if (
                        behavior === 'sit' ||
                        behavior === 'forage' ||
                        behavior === 'pause'
                    ) {
                        pathTask.cancel();
                        runtime = createSettledState({
                            behavior,
                            now,
                            random,
                            target: runtime.target,
                        });
                    }
                    runtimeRef.current = runtime;
                }
            }

            if (
                !pathTask.pending &&
                runtime.phase !== 'exiting' &&
                runtime.behavior !== 'flee' &&
                fixedTime === undefined &&
                performance.now() >= visitDeadlineMs
            ) {
                requestMovement(
                    planScheduledDeparture({
                        from: group.position.clone(),
                        habitat,
                        now,
                    }),
                    'background',
                );
            }

            if (
                !pathTask.pending &&
                runtime.phase !== 'exiting' &&
                runtime.behavior !== 'flee' &&
                now - lastFleeAtRef.current >=
                    squirrelFleeReactionCooldownSeconds &&
                isFreshGardenAvatarPresence(gardenAvatarPresence, sharedTime)
            ) {
                const avatarPosition = new Vector3(
                    gardenAvatarPresence.position.x,
                    gardenAvatarPresence.position.y,
                    gardenAvatarPresence.position.z,
                );
                if (
                    horizontalDistance(group.position, avatarPosition) <=
                    squirrelAvatarFleeDistance
                ) {
                    requestMovement(
                        planSquirrelFlee({
                            avatarPosition,
                            from: group.position.clone(),
                            habitat,
                            now,
                        }),
                        'interaction',
                    );
                    lastFleeAtRef.current = now;
                }
            }

            if (pathTask.pending) {
                if (runtime.phase === 'moving') runtime.startedAt += delta;
                return;
            }

            if (!cachingEnabled && cacheStartedAtRef.current !== null)
                cacheFinishedRef.current = true;
            if (runtime.behavior === 'flee') cacheFinishedRef.current = true;
            if (
                cachingEnabled &&
                cachePlan &&
                (!cacheFinishedRef.current || fixedTime !== undefined)
            ) {
                cacheStartedAtRef.current ??= fixedTime === undefined ? now : 0;
            }
            const cacheSample =
                cachePlan &&
                cachingEnabled &&
                (!cacheFinishedRef.current || fixedTime !== undefined) &&
                cacheStartedAtRef.current !== null
                    ? sampleSquirrelCache(
                          cachePlan,
                          now - cacheStartedAtRef.current,
                      )
                    : null;
            if (squirrelModel.nut) {
                squirrelModel.nut.mesh.visible =
                    (cacheSample?.nutScale ?? 0) > 0;
                squirrelModel.nut.mesh.scale.setScalar(
                    cacheSample?.nutScale ?? 1,
                );
            }
            group.userData.cachePhase = cacheSample?.phase ?? 'none';
            if (cacheSample && cachePlan) {
                group.position.copy(cacheSample.position);
                group.position.y = getAnimalMovementYAt(
                    group.position,
                    habitat.groundSurfaces,
                );
                // A closed-form heading also reproduces turns in frozen captures.
                const direction = cacheSample.lookAt
                    .clone()
                    .sub(cacheSample.position);
                if (direction.lengthSq() > 0.000001) {
                    if (fixedTime === undefined)
                        facePosition(group, cacheSample.lookAt, delta);
                    else
                        group.rotation.y = Math.atan2(direction.x, direction.z);
                } else {
                    const last = cachePlan.path.at(-1);
                    const previous = cachePlan.path.at(-2);
                    if (last && previous)
                        group.rotation.y = Math.atan2(
                            last.x - previous.x,
                            last.z - previous.z,
                        );
                }
                runtime =
                    cacheSample.behavior === 'scamper'
                        ? {
                              behavior: 'scamper',
                              phase: 'moving',
                              despawnOnArrival: false,
                              duration: cachePlan.carrySeconds,
                              from: habitat.spawnTarget.position,
                              path: cachePlan.path,
                              pathDistance: cachePlan.distance,
                              pathfinding: cachePlan.pathfinding,
                              startedAt:
                                  (cacheStartedAtRef.current ?? 0) +
                                  cachePlan.forageSeconds,
                              target: cachePlan.target,
                          }
                        : {
                              behavior: cacheSample.behavior,
                              phase: 'settled',
                              dwellUntil:
                                  (cacheStartedAtRef.current ?? now) +
                                  cachePlan.duration,
                              target:
                                  cacheSample.phase === 'forage'
                                      ? habitat.spawnTarget
                                      : cachePlan.target,
                          };
                runtimeRef.current = runtime;
                setAnimation(animationByBehavior[cacheSample.behavior]);
                if (cacheSample.complete) cacheFinishedRef.current = true;
            } else if (reducedMotion || fixedTime !== undefined) {
                // Reduced motion and frozen non-cache poses never advance the actor.
                setAnimation('Squirrel_Pause');
            } else if (runtime.phase === 'moving') {
                const progress = MathUtils.clamp(
                    (now - runtime.startedAt) / runtime.duration,
                    0,
                    1,
                );
                const distance = runtime.pathDistance * progress;
                const position = pathPositionAtDistance(runtime.path, distance);
                position.y = getAnimalMovementYAt(
                    position,
                    habitat.groundSurfaces,
                );
                group.position.copy(position);
                const lookAhead = pathPositionAtDistance(
                    runtime.path,
                    Math.min(runtime.pathDistance, distance + 0.18),
                );
                facePosition(group, lookAhead, delta);
                setAnimation(animationByBehavior[runtime.behavior]);

                if (progress >= 1) {
                    if (runtime.despawnOnArrival) {
                        runtime = createExitingState({
                            from: group.position,
                            habitat,
                            now,
                            target: runtime.target,
                        });
                    } else {
                        runtime = createSettledState({
                            behavior: chooseSettledBehavior(random),
                            now,
                            random,
                            target: runtime.target,
                        });
                    }
                    runtimeRef.current = runtime;
                }
            } else if (runtime.phase === 'exiting') {
                const progress = MathUtils.clamp(
                    (now - runtime.startedAt) / squirrelTreeExitSeconds,
                    0,
                    1,
                );
                group.position.lerpVectors(
                    runtime.from,
                    runtime.destination,
                    progress,
                );
                group.scale.setScalar(squirrelActorScale * (1 - progress));
                setAnimation('Squirrel_Flee');
                if (progress >= 1) {
                    group.visible = false;
                    despawnedRef.current = true;
                    onDespawn(habitat.id);
                    return;
                }
            } else {
                setAnimation(animationByBehavior[runtime.behavior]);
                if (
                    now >= runtime.dwellUntil &&
                    (!cachingEnabled ||
                        plannedCache !== undefined ||
                        cacheFinishedRef.current)
                ) {
                    const behavior = pickSquirrelRoutineBehavior(random);
                    if (behavior === 'scamper' || behavior === 'bound') {
                        cacheFinishedRef.current = true;
                        requestMovement(
                            planRoutineMovement({
                                behavior,
                                currentTarget: runtime.target,
                                from: group.position.clone(),
                                habitat,
                                now,
                                random,
                            }),
                            'background',
                            runtime.target,
                        );
                    } else {
                        runtime = createSettledState({
                            behavior,
                            now,
                            random,
                            target: runtime.target,
                        });
                    }
                    runtimeRef.current = runtime;
                }
            }

            if (
                now - lastPresenceUpdateRef.current >=
                animalPresenceUpdateIntervalSeconds
            ) {
                lastPresenceUpdateRef.current = now;
                faunaWorld.reportPresence({
                    behavior: runtime.behavior,
                    id: habitat.id,
                    position: {
                        x: Number(group.position.x.toFixed(3)),
                        y: Number(group.position.y.toFixed(3)),
                        z: Number(group.position.z.toFixed(3)),
                    },
                    species: 'Squirrel',
                    updatedAt: sharedTime,
                });
            }

            if (enableDebugHudFlag && now - lastDebugUpdateRef.current >= 0.5) {
                lastDebugUpdateRef.current = now;
                faunaWorld.reportDebug({
                    ...createDebugEntry({
                        group,
                        habitat,
                        now: sharedTime,
                        runtime,
                    }),
                    ...(cacheSample
                        ? {
                              activity: `nut-${cacheSample.phase}`,
                              behavior: cacheSample.behavior,
                          }
                        : {}),
                });
            }
        },
        // Closed-form frozen poses must not retain a mount-dependent blend.
        fixedTime !== undefined || reducedMotion ? undefined : groupRef,
    );

    useFaunaAnimationFrame((_, delta) => {
        if (despawnedRef.current || !visible || !runtimeRef.current) return;
        const mixer = animationRigRef.current?.mixer;
        if (fixedTime !== undefined || reducedMotion)
            mixer?.setTime(reducedMotion ? 0 : (fixedTime ?? 0));
        else mixer?.update(Math.min(delta, 0.1));
    });

    useFaunaRenderFrame(() => {
        const group = groupRef.current;
        const runtime = runtimeRef.current;
        if (!group || !runtime || despawnedRef.current || !visible) return;
        syncDebugIndicators(runtime);

        if (updateGroundingShadow) {
            updateGroundingShadow({
                actorY: group.position.y,
                receiverY: getAnimalMovementYAt(
                    group.position,
                    habitat.groundSurfaces,
                ),
                visible: group.visible && runtime.phase !== 'exiting',
                x: group.position.x,
                yaw: group.rotation.y,
                z: group.position.z,
            });
        }
    });

    return (
        <>
            {/* biome-ignore lint/a11y/noStaticElementInteractions: Three.js actor is intentionally interactive */}
            <group
                ref={groupRef}
                name="Squirrel:Actor"
                onClick={handleClick}
                onPointerDown={handlePointerDown}
                onPointerOver={handlePointerOver}
                scale={squirrelActorScale}
            >
                <primitive object={squirrelModel.scene} />
            </group>
            {speechMessage ? (
                <ActorSpeechBubble
                    actorRef={groupRef}
                    message={speechMessage}
                    offsetY={squirrelSpeechBubbleOffsetY}
                />
            ) : null}
            <AnimalTargetDebugMarker
                ref={targetDebugRef}
                color={squirrelPathDebugColor}
            />
            <AnimalPathDebugIndicator
                color={squirrelPathDebugColor}
                points={pathDebugPoints}
                visible={animalPathfindingDebugVisible}
            />
        </>
    );
}
