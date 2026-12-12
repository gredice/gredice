import {
    getHorseAppearanceVariantDefinition,
    resolveHorseAppearanceVariant,
} from '@gredice/js/entityAppearanceVariants';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { AnimationAction, Group, Material } from 'three';
import {
    LoopOnce,
    LoopRepeat,
    MathUtils,
    type Mesh,
    MeshStandardMaterial,
    Vector3,
} from 'three';
import { useBlockData } from '../../hooks/useBlockData';
import {
    sceneFrameRates,
    useSceneTimeInvalidation,
} from '../../scene/SceneTime';
import type { EntityInstanceProps } from '../../types/runtime/EntityInstanceProps';
import { useGameState, useGameStateStore } from '../../useGameState';
import { useStackHeight } from '../../utils/getStackHeight';
import { useGameGLTF } from '../../utils/useGameGLTF';
import { useActorGroundingShadow } from '../animals/ActorGroundingShadows';
import { configureActorMeshShadows } from '../animals/actorMeshShadows';
import { isFreshGardenAvatarPresence } from '../animals/animalAvatarFollowing';
import {
    type AnimalMovementCell,
    createAnimalBlockedCells,
    createAnimalMovementSurfaces,
    getAnimalMovementSurfaceAt,
    getAnimalMovementYAt,
} from '../animals/animalMovementTerrain';
import { animalPresenceUpdateIntervalSeconds } from '../animals/animalPresence';
import {
    useFaunaFrame,
    useFaunaRenderFrame,
} from '../animals/FaunaRuntimeProvider';
import { rigidFaunaDetails } from '../animals/rigidFaunaBatches';
import { useFaunaActorCulling } from '../animals/useFaunaActorCulling';
import { useFaunaAnimations } from '../animals/useFaunaAnimations';
import type { CatPathPoint } from '../cats/catPathfinding';
import { requestPathfinding } from '../pathfinding/pathfindingClient';
import { usePathfindingTask } from '../pathfinding/usePathfinding';
import {
    createPersistentPetHomeBlockedCells,
    getPersistentPetHomePlacement,
} from '../persistentPets/persistentPetHomes';
import { getHorseMaterialTint } from './horseAppearance';
import {
    createHorseNavigationBlockedCells,
    createHorseRandom,
    getHorseDwellSeconds,
    getHorseMovementAnimation,
    getHorseSettledAnimation,
    type HorseAnimationName,
    type HorseMovement,
    type HorseSettledBehavior,
    horseAvatarAttentionDistance,
    horseAvatarPersonalSpaceDistance,
    horseRoamRange,
    horseTrotSpeed,
    horseWalkSpeed,
    pickHorseSettledBehavior,
} from './horseBehavior';

type SettledHorseState = {
    behavior: HorseSettledBehavior;
    dwellUntil: number;
    lookAt: Vector3 | null;
    phase: 'settled';
};

type MovingHorseState = {
    from: Vector3;
    movement: HorseMovement;
    phase: 'moving';
    startedAt: number;
    to: Vector3;
};

type HorseRuntimeState = MovingHorseState | SettledHorseState;

const horseGroundLift = 0.025;
const horseNavigationRadius = horseRoamRange + 2.5;
const horseObstacleClearanceCells = 1;
const horseTurnDamping = 5.2;
const horseLookAheadDistance = 0.18;
const horseRetreatAttentionSeconds = 0.55;
const horseRetreatCooldownSeconds = 4;
const horseWalkCycleDistance = 1.45;
const horseTrotCycleDistance = 1.82;
const fullTurn = Math.PI * 2;

function horizontalDistance(
    left: Pick<Vector3, 'x' | 'z'>,
    right: Pick<Vector3, 'x' | 'z'>,
) {
    return Math.hypot(left.x - right.x, left.z - right.z);
}

function normalizeAngle(angle: number) {
    return MathUtils.euclideanModulo(angle + Math.PI, fullTurn) - Math.PI;
}

function facePosition(group: Group, target: Vector3, delta: number) {
    const dx = target.x - group.position.x;
    const dz = target.z - group.position.z;
    if (Math.hypot(dx, dz) <= 0.001) return;
    const targetYaw = Math.atan2(dx, dz);
    const deltaYaw = normalizeAngle(targetYaw - group.rotation.y);
    group.rotation.y = normalizeAngle(
        group.rotation.y + MathUtils.damp(0, deltaYaw, horseTurnDamping, delta),
    );
}

function pathPositionAtDistance(path: CatPathPoint[], distance: number) {
    const first = path[0];
    if (!first) return new Vector3();
    let remaining = Math.max(0, distance);

    for (let index = 1; index < path.length; index++) {
        const from = path[index - 1];
        const to = path[index];
        if (!from || !to) continue;
        const segmentDistance = Math.hypot(to.x - from.x, to.z - from.z);
        if (remaining <= segmentDistance) {
            const progress =
                segmentDistance <= 0 ? 1 : remaining / segmentDistance;
            return new Vector3(
                MathUtils.lerp(from.x, to.x, progress),
                MathUtils.lerp(from.y, to.y, progress),
                MathUtils.lerp(from.z, to.z, progress),
            );
        }
        remaining -= segmentDistance;
    }

    const last = path.at(-1) ?? first;
    return new Vector3(last.x, last.y, last.z);
}

function cellKey(cell: AnimalMovementCell) {
    return `${Math.round(cell.x)}:${Math.round(cell.z)}`;
}

function createSettledState({
    behavior,
    lookAt = null,
    now,
    random,
}: {
    behavior: HorseSettledBehavior;
    lookAt?: Vector3 | null;
    now: number;
    random: () => number;
}): SettledHorseState {
    return {
        behavior,
        dwellUntil: now + getHorseDwellSeconds(behavior, random),
        lookAt,
        phase: 'settled',
    };
}

function getHorseAnimation(runtime: HorseRuntimeState): HorseAnimationName {
    return runtime.phase === 'moving'
        ? getHorseMovementAnimation(runtime.movement.gait)
        : getHorseSettledAnimation(runtime.behavior);
}

function getAnimationTimeScale(
    action: AnimationAction,
    runtime: HorseRuntimeState | null,
) {
    if (runtime?.phase !== 'moving') return 1;
    const speed =
        runtime.movement.gait === 'trot' ? horseTrotSpeed : horseWalkSpeed;
    const cycleDistance =
        runtime.movement.gait === 'trot'
            ? horseTrotCycleDistance
            : horseWalkCycleDistance;
    return MathUtils.clamp(
        (speed * action.getClip().duration) / cycleDistance,
        0.55,
        1.6,
    );
}

function horseMaterialColor(
    materialName: string,
    meshName: string,
    appearance: ReturnType<typeof getHorseAppearanceVariantDefinition>,
) {
    return getHorseMaterialTint({ appearance, materialName, meshName });
}

function cloneHorseMaterial(
    material: Material,
    meshName: string,
    appearance: ReturnType<typeof getHorseAppearanceVariantDefinition>,
) {
    const clone = material.clone();
    const tint = horseMaterialColor(material.name, meshName, appearance);
    if (tint && clone instanceof MeshStandardMaterial) {
        clone.color.set(tint.color).multiplyScalar(tint.darken ?? 1);
        clone.metalness = 0;
        // Fur stays matte; the muzzle (and the blush in its colour) keeps
        // the face kit's authored 0.45 gloss (GAME_ART.md "Animals").
        if (material.name !== 'Material.Horse.Muzzle') {
            clone.roughness = Math.max(clone.roughness, 0.82);
        }
    }
    return clone;
}

function prepareHorseMesh(
    mesh: Mesh,
    appearance: ReturnType<typeof getHorseAppearanceVariantDefinition>,
) {
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    mesh.material = Array.isArray(mesh.material)
        ? mesh.material.map((material) =>
              cloneHorseMaterial(material, mesh.name, appearance),
          )
        : cloneHorseMaterial(mesh.material, mesh.name, appearance);
}

function rankRoamCandidates(
    candidates: CatPathPoint[],
    from: Vector3,
    random: () => number,
) {
    if (candidates.length === 0) return [];
    const startIndex = Math.floor(random() * candidates.length);
    return [
        ...candidates.slice(startIndex),
        ...candidates.slice(0, startIndex),
    ].filter((candidate) => horizontalDistance(from, candidate) >= 1.25);
}

export function Horse({
    block,
    rotation,
    stack,
    stacks,
    variant,
}: EntityInstanceProps) {
    const gltf = useGameGLTF('Horse');
    const { data: blockData } = useBlockData();
    const gameStateStore = useGameStateStore();
    const anchorHeight = useStackHeight(stack, block);
    const groupRef = useRef<Group>(null);
    const runtimeRef = useRef<HorseRuntimeState | null>(null);
    const randomRef = useRef(createHorseRandom(block.id));
    const closeAvatarSinceRef = useRef<number | null>(null);
    const retreatCooldownUntilRef = useRef(Number.NEGATIVE_INFINITY);
    const lastPresenceUpdateRef = useRef(0);
    const activeAnimationRef = useRef<HorseAnimationName>('Horse_Idle');
    const [activeAnimation, setActiveAnimation] =
        useState<HorseAnimationName>('Horse_Idle');
    const faunaWorld = useGameState((state) => state.faunaWorld);
    const appearanceVariant = resolveHorseAppearanceVariant(variant, block.id);
    const appearance = getHorseAppearanceVariantDefinition(appearanceVariant);
    const homePlacement =
        block.name === 'HorseStable'
            ? getPersistentPetHomePlacement({
                  blockName: 'HorseStable',
                  rotation,
                  x: stack.position.x,
                  z: stack.position.z,
              })
            : null;

    const navigation = useMemo(() => {
        const surfaces = createAnimalMovementSurfaces({
            blockData,
            groundLift: horseGroundLift,
            stacks,
            swimDepth: 0,
        });
        const anchor = homePlacement?.center ?? {
            x: stack.position.x,
            z: stack.position.z,
        };
        const blockedCells = createHorseNavigationBlockedCells({
            blockedCells:
                block.name === 'HorseStable'
                    ? createPersistentPetHomeBlockedCells({
                          block,
                          blockData,
                          blockWater: true,
                          clearanceCells: horseObstacleClearanceCells,
                          stack,
                          stacks,
                      })
                    : createAnimalBlockedCells(stacks, {
                          blockData,
                          blockWater: true,
                          clearanceCells: horseObstacleClearanceCells,
                          ignoredBlockIds: [block.id],
                      }),
            center: anchor,
            radius: horseNavigationRadius,
            surfaces,
        });
        const blockedKeys = new Set(blockedCells.map(cellKey));
        const candidates = surfaces
            .filter(
                (surface) =>
                    surface.kind === 'ground' &&
                    !blockedKeys.has(cellKey(surface)) &&
                    Math.hypot(surface.x - anchor.x, surface.z - anchor.z) <=
                        horseRoamRange,
            )
            .map((surface) => ({
                x: surface.x,
                y: surface.y,
                z: surface.z,
            }));
        const homeAnchor = homePlacement?.doorway ?? anchor;
        const anchorSurface = getAnimalMovementSurfaceAt(homeAnchor, surfaces);
        const home = new Vector3(
            homeAnchor.x,
            anchorSurface?.kind === 'ground'
                ? Math.max(horseGroundLift, anchorSurface.y)
                : anchorHeight + horseGroundLift,
            homeAnchor.z,
        );
        return { blockedCells, candidates, home, surfaces };
    }, [
        anchorHeight,
        block,
        block.id,
        blockData,
        homePlacement?.center,
        homePlacement?.doorway,
        stack,
        stack.position.x,
        stack.position.z,
        stacks,
    ]);

    const model = useMemo(() => {
        const scene = gltf.scene.clone(true);
        const { primaryCasterCount } = configureActorMeshShadows(
            scene,
            (mesh) => prepareHorseMesh(mesh, appearance),
        );
        return { primaryCasterCount, scene };
    }, [appearance, gltf.scene]);
    useFaunaActorCulling(model.scene, rigidFaunaDetails(gltf.scene, 'Horse'));
    const { actions } = useFaunaAnimations(gltf.animations, model.scene);
    const updateActorGroundingShadow = useActorGroundingShadow({
        id: `horse:${block.id}`,
        primaryCasterCount: model.primaryCasterCount,
        species: 'horse',
    });
    useSceneTimeInvalidation('fauna:horses', true, sceneFrameRates.ambient);
    const homeX = navigation.home.x;
    const homeY = navigation.home.y;
    const homeZ = navigation.home.z;

    useLayoutEffect(() => {
        const group = groupRef.current;
        runtimeRef.current = null;
        randomRef.current = createHorseRandom(block.id);
        closeAvatarSinceRef.current = null;
        if (group) {
            group.position.set(homeX, homeY, homeZ);
            group.rotation.y =
                homePlacement?.facingYaw ?? rotation * (Math.PI / 2);
        }
    }, [block.id, homePlacement?.facingYaw, homeX, homeY, homeZ, rotation]);

    useEffect(() => {
        const action = actions[activeAnimation];
        if (!action) return;
        const oneShot = activeAnimation === 'Horse_TailSwish';
        action.clampWhenFinished = oneShot;
        action.setLoop(oneShot ? LoopOnce : LoopRepeat, oneShot ? 1 : Infinity);
        action.timeScale = getAnimationTimeScale(action, runtimeRef.current);
        action.reset().fadeIn(0.24).play();
        return () => {
            action.fadeOut(0.24);
        };
    }, [actions, activeAnimation]);

    useEffect(
        () => () => faunaWorld.removePresence(`horse:${block.id}`),
        [block.id, faunaWorld],
    );

    const pathTask = usePathfindingTask(navigation);

    function planMovement(
        from: Vector3,
        candidates: CatPathPoint[],
        reason: HorseMovement['reason'],
        avatar?: AnimalMovementCell,
    ) {
        const origin = from.clone();
        pathTask.start(
            (signal) =>
                requestPathfinding(
                    'horse',
                    {
                        avatar,
                        blockedCells: navigation.blockedCells,
                        candidates,
                        from: origin,
                        reason,
                        surfaces: navigation.surfaces,
                    },
                    signal,
                    reason === 'roam' ? 'background' : 'interaction',
                ),
            (result, now) => {
                if (result) {
                    const { movement, to } = result;
                    runtimeRef.current = {
                        from: origin,
                        movement,
                        phase: 'moving',
                        startedAt: now,
                        to: new Vector3(to.x, to.y, to.z),
                    };
                } else if (reason === 'roam') {
                    const random = randomRef.current;
                    runtimeRef.current = createSettledState({
                        behavior: pickHorseSettledBehavior({
                            avatarDistance: null,
                            random,
                        }),
                        now,
                        random,
                    });
                }
            },
        );
    }

    useFaunaFrame(({ elapsed: frameElapsed }, delta) => {
        const group = groupRef.current;
        if (!group) return;
        const now = frameElapsed;
        const random = randomRef.current;
        const state = gameStateStore.getState();

        if (state.pickupBlock?.id === block.id) {
            pathTask.cancel();
            runtimeRef.current = null;
            group.position.copy(navigation.home);
            return;
        }

        pathTask.apply(now);
        let runtime = runtimeRef.current;
        if (!runtime) {
            runtime = createSettledState({
                behavior: 'idle',
                now,
                random,
            });
            runtimeRef.current = runtime;
            group.position.copy(navigation.home);
        }

        const terrainChange = pathTask.consumeTerrainChange();
        if (terrainChange && runtime.phase === 'moving') {
            const { movement, to } = runtime;
            runtime = createSettledState({ behavior: 'idle', now, random });
            runtimeRef.current = runtime;
            const candidate = navigation.candidates.find(
                (point) => point.x === to.x && point.z === to.z,
            );
            if (!terrainChange.interrupted && candidate)
                planMovement(group.position, [candidate], movement.reason);
        }

        const avatarPresence = state.gardenAvatarPresence;
        const hasFreshAvatar = isFreshGardenAvatarPresence(avatarPresence, now);
        const avatarPosition = hasFreshAvatar
            ? new Vector3(
                  avatarPresence.position.x,
                  avatarPresence.position.y,
                  avatarPresence.position.z,
              )
            : null;
        const avatarDistance = avatarPosition
            ? horizontalDistance(group.position, avatarPosition)
            : null;

        if (
            avatarPosition &&
            avatarDistance !== null &&
            avatarDistance <= horseAvatarPersonalSpaceDistance
        ) {
            closeAvatarSinceRef.current ??= now;
            const hasObservedAvatar =
                now - closeAvatarSinceRef.current >=
                horseRetreatAttentionSeconds;
            if (
                hasObservedAvatar &&
                now >= retreatCooldownUntilRef.current &&
                !(
                    runtime.phase === 'moving' &&
                    runtime.movement.reason === 'avatar-step-away'
                )
            ) {
                planMovement(
                    group.position,
                    navigation.candidates,
                    'avatar-step-away',
                    avatarPosition,
                );
                retreatCooldownUntilRef.current =
                    now + horseRetreatCooldownSeconds;
            } else if (runtime.phase !== 'moving') {
                runtime = createSettledState({
                    behavior: 'attentive',
                    lookAt: avatarPosition,
                    now,
                    random,
                });
                runtimeRef.current = runtime;
            }
        } else {
            closeAvatarSinceRef.current = null;
            if (
                avatarPosition &&
                avatarDistance !== null &&
                avatarDistance <= horseAvatarAttentionDistance &&
                runtime.phase !== 'moving'
            ) {
                runtime = createSettledState({
                    behavior: 'attentive',
                    lookAt: avatarPosition,
                    now,
                    random,
                });
                runtimeRef.current = runtime;
            }
        }

        if (pathTask.pending) {
            if (runtime.phase === 'moving') runtime.startedAt += delta;
            return;
        }

        if (runtime.phase === 'moving') {
            const progress = MathUtils.clamp(
                (now - runtime.startedAt) / runtime.movement.duration,
                0,
                1,
            );
            const distance = runtime.movement.pathDistance * progress;
            const position = pathPositionAtDistance(
                runtime.movement.path,
                distance,
            );
            position.y = getAnimalMovementYAt(position, navigation.surfaces);
            group.position.copy(position);
            facePosition(
                group,
                pathPositionAtDistance(
                    runtime.movement.path,
                    Math.min(
                        runtime.movement.pathDistance,
                        distance + horseLookAheadDistance,
                    ),
                ),
                delta,
            );
            if (progress >= 1) {
                group.position.copy(runtime.to);
                runtime = createSettledState({
                    behavior: pickHorseSettledBehavior({
                        avatarDistance,
                        random,
                    }),
                    lookAt: avatarPosition,
                    now,
                    random,
                });
                runtimeRef.current = runtime;
            }
        } else {
            if (runtime.lookAt) facePosition(group, runtime.lookAt, delta);
            const avatarHoldingAttention =
                avatarDistance !== null &&
                avatarDistance <= horseAvatarAttentionDistance;
            if (!avatarHoldingAttention && now >= runtime.dwellUntil) {
                const shouldRoam = random() < 0.38;
                const candidates = shouldRoam
                    ? rankRoamCandidates(
                          navigation.candidates,
                          group.position,
                          random,
                      )
                    : [];
                if (candidates.length > 0) {
                    planMovement(group.position, candidates, 'roam');
                } else {
                    runtime = createSettledState({
                        behavior: pickHorseSettledBehavior({
                            avatarDistance: null,
                            random,
                        }),
                        now,
                        random,
                    });
                    runtimeRef.current = runtime;
                }
            }
        }

        const nextAnimation = getHorseAnimation(runtime);
        if (nextAnimation !== activeAnimationRef.current) {
            activeAnimationRef.current = nextAnimation;
            setActiveAnimation(nextAnimation);
        }

        if (
            now - lastPresenceUpdateRef.current >=
            animalPresenceUpdateIntervalSeconds
        ) {
            lastPresenceUpdateRef.current = now;
            faunaWorld.reportPresence({
                behavior:
                    runtime.phase === 'moving'
                        ? runtime.movement.gait
                        : runtime.behavior,
                id: `horse:${block.id}`,
                position: {
                    x: group.position.x,
                    y: group.position.y,
                    z: group.position.z,
                },
                species: 'Horse',
                updatedAt: now,
            });
        }
    }, groupRef);

    useFaunaRenderFrame(() => {
        const group = groupRef.current;
        if (!group) return;
        updateActorGroundingShadow?.({
            actorY: group.position.y,
            receiverY: getAnimalMovementYAt(
                group.position,
                navigation.surfaces,
            ),
            visible: group.visible && model.scene.visible,
            x: group.position.x,
            yaw: group.rotation.y,
            z: group.position.z,
        });
    });

    return (
        <group ref={groupRef} name={`Horse:${block.id}`}>
            <primitive object={model.scene} />
        </group>
    );
}
