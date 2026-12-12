import type { BlockData } from '@gredice/client';
import { useThree } from '@react-three/fiber';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Group, Material } from 'three';
import { MathUtils, Vector3 } from 'three';
import { useGameFlags } from '../../GameFlagsContext';
import { useBlockData } from '../../hooks/useBlockData';
import { useWeatherNow } from '../../hooks/useWeatherNow';
import {
    sceneFrameRates,
    useSceneDeadline,
    useSceneFixedStepWork,
    useSceneRenderRequest,
    useSceneTimeInvalidation,
} from '../../scene/SceneTime';
import { isWebGpuRenderer } from '../../scene/sceneRenderer';
import type { Stack } from '../../types/Stack';
import {
    type AnimalDebugEntry,
    type GameState,
    useGameState,
} from '../../useGameState';
import { useGameGLTF } from '../../utils/useGameGLTF';
import { useActorGroundingShadow } from '../animals/ActorGroundingShadows';
import { configureActorMeshShadows } from '../animals/actorMeshShadows';
import {
    useFaunaFrame,
    useFaunaRenderFrame,
} from '../animals/FaunaRuntimeProvider';
import { useFaunaActorCulling } from '../animals/useFaunaActorCulling';
import { requestPathfinding } from '../pathfinding/pathfindingClient';
import { usePathfindingTask } from '../pathfinding/usePathfinding';
import {
    chooseSlugBehavior,
    getSlugAnimationTargets,
    reconcileSlugPopulation,
    type SlugBehavior,
    type SlugPopulationEntry,
    type SlugPopulationState,
    slugActorScale,
    slugArrivalDurationMs,
    slugCreepSpeedBlocksPerSecond,
    slugDepartureDurationMs,
} from './slugBehavior';
import {
    createSlugHabitatCandidates,
    createSlugSpawnPlan,
    getSlugPostRainWetness,
    hashSlugSeed,
    quantizeSlugSurfaceWetness,
    type SlugHabitatCandidate,
    type SlugRainHistory,
    type SlugRaisedBed,
    type SlugWeather,
    slugPostRainWindowMs,
    updateSlugRainHistory,
} from './slugEcology';
import { prepareSlugMesh, type SlugVisibility } from './slugFade';
import type { SlugPathCell, SlugPathResult } from './slugPathfinding';
import {
    createSlugRig,
    poseSlugRig,
    type SlugAnimationBlend,
    type SlugRig,
} from './slugRig';

type SlugWeatherOverride = Partial<NonNullable<GameState['weather']>>;

type SlugGarden = {
    id?: number | string;
    raisedBeds?: SlugRaisedBed[] | null;
    stacks: Stack[];
};

type MovingSlugState = {
    behavior: 'creep' | 'seek-damp';
    path: SlugPathCell[];
    pathfinding: SlugPathResult;
    phase: 'moving';
    target: SlugHabitatCandidate;
    waypointIndex: number;
};

type SettledSlugState = {
    behavior: 'feed' | 'pause';
    dwellUntil: number;
    pathfinding: SlugPathResult | null;
    phase: 'settled';
    target: SlugHabitatCandidate;
};

type SlugRuntimeState = MovingSlugState | SettledSlugState;

const clearSlugWeather = {
    rainy: 0,
    snowy: 0,
    temperature: null,
} satisfies SlugWeather;
const slugTurnDamping = 5.5;
const slugDecisionSeedStep = 0x9e3779b9;

function getLifecycleProgress(entry: SlugPopulationEntry, nowMs: number) {
    const duration =
        entry.lifecycle === 'departing'
            ? slugDepartureDurationMs
            : slugArrivalDurationMs;
    return MathUtils.clamp(
        (nowMs - entry.lifecycleStartedAtMs) / duration,
        0,
        1,
    );
}

function facePoint(group: Group, point: SlugPathCell, delta: number) {
    const dx = point.x - group.position.x;
    const dz = point.z - group.position.z;
    if (Math.hypot(dx, dz) <= 0.0001) {
        return;
    }
    group.rotation.y = MathUtils.damp(
        group.rotation.y,
        Math.atan2(dx, dz),
        slugTurnDamping,
        delta,
    );
}

function settledState(
    target: SlugHabitatCandidate,
    now: number,
    behavior: 'feed' | 'pause' = 'pause',
    dwellSeconds = 4,
    pathfinding: SlugPathResult | null = null,
): SettledSlugState {
    return {
        behavior,
        dwellUntil: now + dwellSeconds,
        pathfinding,
        phase: 'settled',
        target,
    };
}

async function decideNextState({
    current,
    decisionSequence,
    habitat,
    now,
    seed,
    signal,
}: {
    current: SlugHabitatCandidate;
    decisionSequence: number;
    habitat: SlugHabitatCandidate[];
    now: number;
    seed: number;
    signal: AbortSignal;
}): Promise<SlugRuntimeState> {
    const decision = chooseSlugBehavior({
        current,
        habitat,
        seed: (seed + decisionSequence * slugDecisionSeedStep) >>> 0,
    });
    if (decision.behavior === 'feed' || decision.behavior === 'pause') {
        return settledState(
            decision.target,
            now,
            decision.behavior,
            decision.dwellSeconds,
        );
    }

    const pathfinding = await requestPathfinding(
        'slug',
        {
            habitat,
            start: current,
            target: decision.target,
        },
        signal,
    );
    if (pathfinding?.status !== 'path' || pathfinding.points.length < 2) {
        return settledState(current, now, 'pause', 5, pathfinding ?? null);
    }
    return {
        behavior: decision.behavior,
        path: pathfinding.points,
        pathfinding,
        phase: 'moving',
        target: decision.target,
        waypointIndex: 1,
    };
}

function closestHabitatCell(
    position: Pick<Vector3, 'x' | 'z'>,
    habitat: SlugHabitatCandidate[],
) {
    return habitat.reduce<SlugHabitatCandidate | null>((closest, candidate) => {
        if (!closest) {
            return candidate;
        }
        return Math.hypot(candidate.x - position.x, candidate.z - position.z) <
            Math.hypot(closest.x - position.x, closest.z - position.z)
            ? candidate
            : closest;
    }, null);
}

async function createDebugState({
    behavior,
    current,
    habitat,
    now,
    signal,
}: {
    behavior: string;
    current: SlugHabitatCandidate;
    habitat: SlugHabitatCandidate[];
    now: number;
    signal: AbortSignal;
}): Promise<SlugRuntimeState | null> {
    if (behavior === 'pause' || behavior === 'feed') {
        return settledState(current, now, behavior, 120);
    }
    if (behavior !== 'creep' && behavior !== 'seek-damp') {
        return null;
    }
    const candidates = habitat
        .filter((candidate) => candidate.id !== current.id)
        .sort((left, right) =>
            behavior === 'seek-damp'
                ? right.moisture - left.moisture ||
                  left.id.localeCompare(right.id)
                : left.id.localeCompare(right.id),
        );
    const result = await requestPathfinding(
        'slugToCandidate',
        { candidates, habitat, start: current },
        signal,
        'interaction',
    );
    if (result) {
        const target = candidates.find(({ id }) => id === result.target.id);
        if (target)
            return {
                behavior,
                path: result.path.points,
                pathfinding: result.path,
                phase: 'moving',
                target,
                waypointIndex: 1,
            };
    }
    return settledState(current, now, 'pause', 8);
}

function updateRig({
    blend,
    behavior,
    delta,
    now,
    rig,
    seed,
}: {
    behavior: SlugBehavior;
    blend: SlugAnimationBlend;
    delta: number;
    now: number;
    rig: SlugRig;
    seed: number;
}) {
    const targets = getSlugAnimationTargets({
        behavior,
        lifecycle: 'active',
        lifecycleProgress: 1,
    });
    blend.bodyWave = MathUtils.damp(
        blend.bodyWave,
        targets.bodyWave,
        3.8,
        delta,
    );
    blend.feeding = MathUtils.damp(blend.feeding, targets.feeding, 4.2, delta);
    blend.feelers = MathUtils.damp(blend.feelers, targets.feelers, 3.4, delta);
    poseSlugRig(rig, { blend, now, seed });
}

function createSlugDebugEntry({
    entry,
    group,
    now,
    runtime,
}: {
    entry: SlugPopulationEntry;
    group: Group;
    now: number;
    runtime: SlugRuntimeState;
}): AnimalDebugEntry {
    return {
        activity: runtime.phase,
        behavior: runtime.behavior,
        debugBehaviors: ['creep', 'seek-damp', 'pause', 'feed'],
        id: entry.spawn.id,
        label: 'Puž golać',
        pathfinding: runtime.pathfinding
            ? {
                  blockedCellCount: 0,
                  distance: runtime.pathfinding.distance,
                  nextWaypoint:
                      runtime.phase === 'moving'
                          ? runtime.path[runtime.waypointIndex]
                          : undefined,
                  status: runtime.pathfinding.status,
                  targetCell: {
                      x: runtime.target.x,
                      z: runtime.target.z,
                  },
                  visitedCellCount: runtime.pathfinding.visitedCellCount,
                  waypointCount: runtime.pathfinding.points.length,
              }
            : undefined,
        phase: entry.lifecycle,
        position: {
            x: group.position.x,
            y: group.position.y,
            z: group.position.z,
        },
        species: 'Slug',
        targetId: runtime.target.id,
        updatedAt: now,
    };
}

function SlugActor({
    entry,
    habitat,
}: {
    entry: SlugPopulationEntry;
    habitat: SlugHabitatCandidate[];
}) {
    const gltf = useGameGLTF('Slug');
    const webgpu = useThree((state) => isWebGpuRenderer(state.renderer));
    const { enableDebugHudFlag = false } = useGameFlags();
    const groupRef = useRef<Group>(null);
    const runtimeRef = useRef<SlugRuntimeState | null>(null);
    const pathTask = usePathfindingTask(habitat);
    const decisionSequenceRef = useRef(0);
    const lastDebugUpdateRef = useRef(0);
    const lastDebugCommandSequenceRef = useRef(0);
    const animationBlendRef = useRef<SlugAnimationBlend>({
        bodyWave: 0,
        feeding: 0,
        feelers: 0,
    });
    const faunaWorld = useGameState((state) => state.faunaWorld);
    const animalDebugCommand = useGameState(
        (state) => state.animalDebugCommand,
    );
    const model = useMemo(() => {
        const scene = gltf.scene.clone(true);
        const materials: Material[] = [];
        const visibility: SlugVisibility = { value: 1 };
        const { primaryCasterCount } = configureActorMeshShadows(
            scene,
            (mesh) => prepareSlugMesh(mesh, materials, visibility, webgpu),
        );
        return {
            materials,
            primaryCasterCount,
            rig: createSlugRig(scene),
            scene,
            visibility,
        };
    }, [gltf.scene, webgpu]);
    useFaunaActorCulling(model.scene);
    const updateGroundingShadow = useActorGroundingShadow({
        id: entry.spawn.id,
        primaryCasterCount: model.primaryCasterCount,
        species: 'slug',
    });

    useEffect(() => {
        const group = groupRef.current;
        if (!group || runtimeRef.current) {
            return;
        }
        group.position.set(
            entry.spawn.candidate.x,
            entry.spawn.candidate.y,
            entry.spawn.candidate.z,
        );
        group.rotation.y = (entry.spawn.seed / 4294967296) * Math.PI * 2;
        runtimeRef.current = settledState(entry.spawn.candidate, 0, 'pause', 2);
    }, [entry.spawn.candidate, entry.spawn.seed]);

    useEffect(() => {
        if (!enableDebugHudFlag) {
            faunaWorld.removeDebug(entry.spawn.id);
        }
        return () => faunaWorld.removeDebug(entry.spawn.id);
    }, [enableDebugHudFlag, entry.spawn.id, faunaWorld]);

    useEffect(
        () => () => {
            for (const material of model.materials) {
                material.dispose();
            }
        },
        [model.materials],
    );

    function applyState(
        state: SlugRuntimeState | null,
        appliedAt: number,
        plannedAt: number,
    ) {
        if (!state) return;
        if (state.phase === 'settled')
            state.dwellUntil += appliedAt - plannedAt;
        runtimeRef.current = state;
    }

    useFaunaFrame(({ elapsed: frameElapsed }, delta) => {
        const group = groupRef.current;
        const now = frameElapsed;
        pathTask.apply(now);
        let runtime = runtimeRef.current;
        if (!group || !runtime) {
            return;
        }
        const terrainChange = pathTask.consumeTerrainChange();
        if (terrainChange && runtime.phase === 'moving') {
            const { behavior, target } = runtime;
            const start = habitat.find(
                (cell) =>
                    cell.x === Math.round(group.position.x) &&
                    cell.z === Math.round(group.position.z),
            );
            const destination = habitat.find((cell) => cell.id === target.id);
            runtime = settledState(start ?? target, now);
            runtimeRef.current = runtime;
            if (
                !terrainChange.interrupted &&
                entry.lifecycle === 'active' &&
                start &&
                destination
            ) {
                pathTask.start(
                    (signal) =>
                        requestPathfinding(
                            'slug',
                            { habitat, start, target: destination },
                            signal,
                        ),
                    (pathfinding) => {
                        if (pathfinding?.status === 'path') {
                            runtimeRef.current = {
                                behavior,
                                path: pathfinding.points,
                                pathfinding,
                                phase: 'moving',
                                target: destination,
                                waypointIndex: 1,
                            };
                        }
                    },
                );
            }
        }
        const nowMs = Date.now();
        const lifecycleProgress = getLifecycleProgress(entry, nowMs);
        const animationTargets = getSlugAnimationTargets({
            behavior: runtime.behavior,
            lifecycle: entry.lifecycle,
            lifecycleProgress,
        });
        const visibleScale =
            slugActorScale * (0.72 + animationTargets.visibility * 0.28);
        group.scale.setScalar(visibleScale);
        group.visible = animationTargets.visibility > 0.01;
        model.visibility.value = animationTargets.visibility;

        if (
            animalDebugCommand &&
            animalDebugCommand.sequence !==
                lastDebugCommandSequenceRef.current &&
            animalDebugCommand.species === 'Slug'
        ) {
            lastDebugCommandSequenceRef.current = animalDebugCommand.sequence;
            if (
                !animalDebugCommand.targetId ||
                animalDebugCommand.targetId === entry.spawn.id
            ) {
                const current = closestHabitatCell(group.position, habitat);
                if (current)
                    pathTask.start(
                        (signal) =>
                            createDebugState({
                                behavior: animalDebugCommand.behavior,
                                current,
                                habitat,
                                now,
                                signal,
                            }),
                        (state, appliedAt) => applyState(state, appliedAt, now),
                    );
            }
        }

        if (!pathTask.pending && entry.lifecycle === 'active') {
            if (runtime.phase === 'moving') {
                const waypoint = runtime.path[runtime.waypointIndex];
                if (!waypoint) {
                    runtime = settledState(
                        runtime.target,
                        now,
                        runtime.target.suitablePlantNearby ? 'feed' : 'pause',
                        runtime.target.suitablePlantNearby ? 7 : 5,
                        runtime.pathfinding,
                    );
                    runtimeRef.current = runtime;
                } else {
                    const target = new Vector3(
                        waypoint.x,
                        waypoint.y,
                        waypoint.z,
                    );
                    facePoint(group, waypoint, delta);
                    const distance = group.position.distanceTo(target);
                    const step = slugCreepSpeedBlocksPerSecond * delta;
                    if (distance <= step + 0.001) {
                        group.position.copy(target);
                        runtime.waypointIndex += 1;
                    } else {
                        group.position.lerp(target, step / distance);
                    }
                }
            } else if (now >= runtime.dwellUntil) {
                decisionSequenceRef.current += 1;
                const current = runtime.target;
                const decisionSequence = decisionSequenceRef.current;
                pathTask.start(
                    (signal) =>
                        decideNextState({
                            current,
                            decisionSequence,
                            habitat,
                            now,
                            seed: entry.spawn.seed,
                            signal,
                        }),
                    (state, appliedAt) => applyState(state, appliedAt, now),
                );
            }
        }

        if (enableDebugHudFlag && now - lastDebugUpdateRef.current >= 0.5) {
            lastDebugUpdateRef.current = now;
            faunaWorld.reportDebug(
                createSlugDebugEntry({ entry, group, now, runtime }),
            );
        }
    }, groupRef);

    useFaunaRenderFrame(({ elapsed: frameElapsed }, delta) => {
        const group = groupRef.current;
        const runtime = runtimeRef.current;
        if (!group || !runtime) return;
        const now = frameElapsed;
        updateRig({
            behavior: runtime.behavior,
            blend: animationBlendRef.current,
            delta,
            now,
            rig: model.rig,
            seed: entry.spawn.seed,
        });
        updateGroundingShadow?.({
            actorY: group.position.y,
            receiverY: group.position.y,
            visible: group.visible,
            x: group.position.x,
            yaw: group.rotation.y,
            z: group.position.z,
        });
    });

    return (
        <group
            ref={groupRef}
            name={`EnvironmentSlug:${entry.spawn.id}`}
            raycast={() => undefined}
        >
            <primitive object={model.scene} />
        </group>
    );
}

function resolveSlugWeather({
    gameWeather,
    weatherDisabled,
    weatherNow,
    weatherOverride,
}: {
    gameWeather: GameState['weather'];
    weatherDisabled: boolean;
    weatherNow: SlugWeather | null | undefined;
    weatherOverride: SlugWeatherOverride | undefined;
}) {
    if (weatherDisabled) {
        return clearSlugWeather;
    }
    return {
        ...clearSlugWeather,
        ...weatherNow,
        ...gameWeather,
        ...weatherOverride,
    };
}

const emptySlugPopulation: SlugPopulationState = {
    cooldownUntilById: {},
    entries: [],
};
const emptySlugRainHistory: SlugRainHistory = {
    lastRainEndedAtMs: null,
    qualifyingRainObserved: false,
    rainActive: false,
};

function slugPopulationStatesEqual(
    left: SlugPopulationState,
    right: SlugPopulationState,
) {
    const leftCooldowns = Object.entries(left.cooldownUntilById);
    const rightCooldowns = Object.entries(right.cooldownUntilById);
    return (
        leftCooldowns.length === rightCooldowns.length &&
        leftCooldowns.every(
            ([id, deadline]) => right.cooldownUntilById[id] === deadline,
        ) &&
        left.entries.length === right.entries.length &&
        left.entries.every((entry, index) => {
            const other = right.entries[index];
            return (
                other !== undefined &&
                entry.lifecycle === other.lifecycle &&
                entry.lifecycleStartedAtMs === other.lifecycleStartedAtMs &&
                entry.spawn === other.spawn
            );
        })
    );
}

export function Slugs({
    farmId,
    garden,
    spawnSeed,
    weather,
    weatherDisabled = false,
}: {
    farmId?: number | null;
    garden: SlugGarden | null | undefined;
    spawnSeed?: string | number;
    weather?: SlugWeatherOverride;
    weatherDisabled?: boolean;
}) {
    const { data: blockData } = useBlockData() as {
        data: BlockData[] | undefined;
    };
    const gameWeather = useGameState((state) => state.weather);
    const recentWetness = useGameState((state) => state.rainSurfaceIntensity);
    const { data: weatherNow } = useWeatherNow(
        !weatherDisabled && !weather,
        farmId,
    );
    const slugWeather = useMemo(
        () =>
            resolveSlugWeather({
                gameWeather,
                weatherDisabled,
                weatherNow,
                weatherOverride: weather,
            }),
        [gameWeather, weather, weatherDisabled, weatherNow],
    );
    const observedRainIntensity = quantizeSlugSurfaceWetness(
        Math.max(recentWetness, slugWeather.rainy ?? 0),
    );
    const [rainHistory, setRainHistory] =
        useState<SlugRainHistory>(emptySlugRainHistory);
    useEffect(() => {
        if (weatherDisabled) {
            setRainHistory(emptySlugRainHistory);
            return;
        }
        setRainHistory((previous) =>
            updateSlugRainHistory({
                nowMs: Date.now(),
                previous,
                rainIntensity: observedRainIntensity,
            }),
        );
    }, [observedRainIntensity, weatherDisabled]);
    const rainHistoryDeadlineMs = useMemo(() => {
        const rainEndedAt = rainHistory.lastRainEndedAtMs;
        return rainEndedAt === null
            ? null
            : globalThis.performance.now() +
                  Math.max(
                      1,
                      rainEndedAt + slugPostRainWindowMs - Date.now() + 1,
                  );
    }, [rainHistory.lastRainEndedAtMs]);
    useSceneDeadline({
        callback: () => {
            const rainEndedAt = rainHistory.lastRainEndedAtMs;
            if (rainEndedAt === null) {
                return;
            }
            setRainHistory((current) =>
                current.lastRainEndedAtMs === rainEndedAt
                    ? { ...current, lastRainEndedAtMs: null }
                    : current,
            );
        },
        deadlineMs: rainHistoryDeadlineMs,
        owner: 'fauna:slugs:post-rain-window',
    });
    const postRainSurfaceWetness = weatherDisabled
        ? 0
        : getSlugPostRainWetness({
              history: rainHistory,
              nowMs: Date.now(),
              rainIntensity: observedRainIntensity,
          });
    const habitat = useMemo(
        () =>
            createSlugHabitatCandidates({
                blockData,
                raisedBeds: garden?.raisedBeds,
                recentWetness: postRainSurfaceWetness,
                stacks: garden?.stacks,
                weather: slugWeather,
            }),
        [
            blockData,
            garden?.raisedBeds,
            garden?.stacks,
            postRainSurfaceWetness,
            slugWeather,
        ],
    );
    const plan = useMemo(
        () =>
            createSlugSpawnPlan({
                candidates: habitat,
                seed:
                    spawnSeed ??
                    hashSlugSeed(`garden:${garden?.id ?? 'unassigned'}`),
            }),
        [garden?.id, habitat, spawnSeed],
    );
    const [population, setPopulation] =
        useState<SlugPopulationState>(emptySlugPopulation);
    const requestRender = useSceneRenderRequest();
    const reconcilePopulation = useCallback(() => {
        setPopulation((previous) => {
            const next = reconcileSlugPopulation({
                nowMs: Date.now(),
                plan,
                previous,
            });
            return slugPopulationStatesEqual(previous, next) ? previous : next;
        });
    }, [plan]);

    useEffect(() => {
        reconcilePopulation();
    }, [reconcilePopulation]);
    const populationTransitionActive = population.entries.some(
        (entry) => entry.lifecycle !== 'active',
    );
    useSceneFixedStepWork({
        callback: reconcilePopulation,
        enabled: populationTransitionActive,
        maxDeltaMs: 500,
        owner: 'fauna:slugs:population',
        stepsPerSecond: 2,
    });
    const populationCooldownDeadlineMs = useMemo(() => {
        let nextCooldownAtMs = Number.POSITIVE_INFINITY;
        for (const spawn of plan) {
            if (
                population.entries.some(
                    (entry) =>
                        entry.spawn.id === spawn.id &&
                        entry.lifecycle !== 'departing',
                )
            ) {
                continue;
            }
            const cooldownUntilMs = population.cooldownUntilById[spawn.id] ?? 0;
            if (cooldownUntilMs > 0) {
                nextCooldownAtMs = Math.min(nextCooldownAtMs, cooldownUntilMs);
            }
        }
        return Number.isFinite(nextCooldownAtMs)
            ? globalThis.performance.now() +
                  Math.max(1, nextCooldownAtMs - Date.now() + 1)
            : null;
    }, [plan, population]);
    useSceneDeadline({
        callback: reconcilePopulation,
        deadlineMs: populationCooldownDeadlineMs,
        owner: 'fauna:slugs:population-cooldown',
    });
    const activeSlugCount = population.entries.length;
    useEffect(() => {
        requestRender(
            activeSlugCount > 0
                ? 'fauna:slugs:population-active'
                : 'fauna:slugs:population-empty',
        );
    }, [activeSlugCount, requestRender]);
    useSceneTimeInvalidation(
        'fauna:slugs',
        population.entries.length > 0,
        sceneFrameRates.ambient,
    );

    return (
        <group name="EnvironmentSlugs">
            {population.entries.map((entry) => (
                <SlugActor
                    key={entry.spawn.id}
                    entry={entry}
                    habitat={habitat}
                />
            ))}
        </group>
    );
}
