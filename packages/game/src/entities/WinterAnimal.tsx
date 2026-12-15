import { isWinterIce } from '@gredice/js/winterCollection';
import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
} from 'react';
import { type Group, MathUtils, Vector3 } from 'three';
import type { MovingEntityInteraction } from '../controls/PickableGroup';
import { useBlockData } from '../hooks/useBlockData';
import { idleBreathingSeed } from '../scene/idleBreathing';
import { loadGameGLTF } from '../scene/resources/gameGLTFResources';
import {
    sceneFrameRates,
    useSceneFixedTimeSeconds,
    useSceneFrameElapsedTimeReader,
    useSceneRuntimeVisible,
    useSceneTimeInvalidation,
} from '../scene/SceneTime';
import { useWeatherReducedMotion } from '../scene/weather/useWeatherReducedMotion';
import {
    useSnowFootsteps,
    useStoatSnowFootsteps,
} from '../snow/SnowFootprints';
import type { EntityInstanceProps } from '../types/runtime/EntityInstanceProps';
import {
    getBlockPlacementDropAnimationForBlockId,
    useGameState,
    useGameStateStore,
} from '../useGameState';
import { useStackHeight } from '../utils/getStackHeight';
import { resolveGameAssetModelUrl, useGameGLTF } from '../utils/useGameGLTF';
import { useActorGroundingShadow } from './animals/ActorGroundingShadows';
import { isFreshGardenAvatarPresence } from './animals/animalAvatarFollowing';
import { useFaunaRenderFrame } from './animals/FaunaRuntimeProvider';
import { isBirdNight } from './birds/birdBehavior';
import { EntityPreviewContext } from './helpers/EntityPreviewContext';
import { type PenguinRun, penguinRun, slidePenguin } from './penguinSlide';
import { RetainedEntitySceneContext } from './retainedEntitySceneContext';
import {
    createWinterFlight,
    measureWoodpeckerContacts,
    owlGaze,
    type WoodpeckerContacts,
} from './winterFlight';
import { cameraBearing, foxCurlSide, isCameraCut } from './winterFoxCurl';
import { createWinterRig, type WinterMotion } from './winterRig';
import {
    isWinterDawn,
    planWinterWalk,
    type WinterWalk,
    walkWinterAnimal,
} from './winterWalk';
import {
    poseWinterAnimal,
    type WinterSpecies,
    type WoodpeckerTrunk,
    winterAnimalModelScales,
    winterFlightObstacles,
    winterPerches,
} from './winterWildlife';

const origin = new Vector3();
const up = new Vector3(0, 1, 0);
export const WinterAnimalInteractionContext = createContext<
    MovingEntityInteraction | undefined
>(undefined);
const shadowSpecies = {
    WinterPenguin: 'chicken',
    WinterFox: 'cat',
    WinterStoat: 'stoat',
    WinterRoeDeer: 'goat',
    WinterReindeer: 'goat',
    WinterRobin: 'bird',
    WinterOwl: 'bird',
    WinterWoodpecker: 'bird',
} as const;

export function WinterAnimalMesh({
    id,
    blockId,
    species,
    home = origin,
    rotation = 0,
    ice = false,
    visitor = false,
    lifted = false,
    walk,
    run,
    flight,
    climbTrunks,
}: {
    id: string;
    blockId?: string;
    species: WinterSpecies;
    home?: Vector3;
    rotation?: number;
    ice?: boolean;
    visitor?: boolean;
    lifted?: boolean;
    walk?: WinterWalk;
    run?: PenguinRun;
    flight?: ReturnType<typeof createWinterFlight>;
    climbTrunks?: WoodpeckerTrunk[];
}) {
    const { scene } = useGameGLTF(species);
    const season = useGameState((state) => state.seasonState.season);
    const coat =
        species === 'WinterStoat' && season !== 'winter' ? 'summer' : 'winter';
    const rig = useMemo(
        () => createWinterRig(scene, species, coat, visitor),
        [scene, species, coat, visitor],
    );
    const interaction = useContext(WinterAnimalInteractionContext);
    const preview = useContext(EntityPreviewContext);
    const local = useGameState(
        (state) => state.localSandboxStorageKey !== null,
    );
    const world = useGameState((state) => state.faunaWorld);
    const store = useGameStateStore();
    const reduced = useWeatherReducedMotion();
    const visible = useSceneRuntimeVisible();
    const fixed = useSceneFixedTimeSeconds();
    const active = local && !preview;
    const animate = active && visible && !reduced && fixed === undefined;
    const barkContacts = useRef<WoodpeckerContacts>({});
    useEffect(() => {
        if (!animate || !climbTrunks?.length) return;
        const { appBaseUrl } = store.getState();
        let current = true;
        for (const trunk of climbTrunks) {
            const url = resolveGameAssetModelUrl(appBaseUrl, trunk);
            // Share the supporting prop's GLTF so its next export needs no
            // manually maintained contact curve.
            void loadGameGLTF(url)
                .then(({ scene: bark }) => {
                    if (current)
                        barkContacts.current[trunk] = measureWoodpeckerContacts(
                            scene,
                            bark,
                            trunk,
                        );
                })
                .catch(() => undefined);
        }
        return () => {
            current = false;
        };
    }, [animate, climbTrunks, scene, store]);
    const group = useRef<Group>(null);
    const setGroup = useCallback(
        (actor: Group | null) => {
            group.current = actor;
            if (interaction) interaction.actor = actor;
        },
        [interaction],
    );
    const readTime = useSceneFrameElapsedTimeReader();
    const launch = useRef<number | null>(null);
    const previousFrame = useRef<number | null>(null);
    const nextReport = useRef(0);
    const gaze = useRef(0);
    const bearing = useRef<number | undefined>(undefined);
    const modelScale = winterAnimalModelScales[species];
    const breathSeed = idleBreathingSeed(home.x, home.z);
    const paws = useSnowFootsteps('paw');
    const stoatPaws = useStoatSnowFootsteps();
    const updateShadow = useActorGroundingShadow({
        id: `${id}:${preview}`,
        primaryCasterCount: rig.primaryCasterCount,
        species: shadowSpecies[species],
    });
    const heading = (rotation * Math.PI) / 2;
    useSceneTimeInvalidation(
        'fauna:winter-animal',
        animate,
        sceneFrameRates.ambient,
    );
    const visitSuspended = Boolean(lifted && flight);
    useLayoutEffect(() => {
        // A replaced route always starts at its first safe point.
        launch.current =
            !visitSuspended && (walk || run || flight) && animate
                ? readTime()
                : null;
        previousFrame.current = null;
        nextReport.current = 0;
        if (!active || visitSuspended) return;
        return flight?.release ?? (() => world.removeActor(id));
    }, [
        world,
        id,
        active,
        walk,
        run,
        flight,
        visitSuspended,
        animate,
        readTime,
    ]);
    useFaunaRenderFrame(({ camera }, delta) => {
        const actor = group.current;
        if (!actor || !visible) return;
        const now = readTime();
        const lastFrame = previousFrame.current;
        previousFrame.current = now;
        const state = store.getState();
        const bounce =
            interaction && blockId
                ? getBlockPlacementDropAnimationForBlockId(
                      state.blockPlacementDropAnimations,
                      blockId,
                  )
                : null;
        if (
            interaction &&
            (interaction.pressed ||
                lifted ||
                bounce?.kind === 'pickup' ||
                bounce?.kind === 'tap' ||
                (state.blockEditing?.mode === 'menu' &&
                    state.blockEditing.blockId === blockId))
        ) {
            // Hold the pose through the lift, menu or bounce, and keep the
            // patrol clock from advancing underneath an active interaction.
            if (launch.current !== null && lastFrame !== null)
                launch.current += Math.max(0, now - lastFrame);
            if (lifted) {
                world.removePresence(id);
                nextReport.current = 0;
                updateShadow?.({
                    actorY: actor.position.y,
                    receiverY: home.y,
                    visible: false,
                    x: actor.position.x,
                    z: actor.position.z,
                    yaw: actor.rotation.y,
                });
            }
            return;
        }
        launch.current ??= now;
        const age = Math.max(0, now - launch.current);
        actor.visible = true;
        actor.position.copy(home);
        actor.rotation.set(0, heading, 0, 'YXZ');
        let motion: WinterMotion = {};
        let onPerch = false;
        if (flight && active && (animate || visitor)) {
            const sample = flight(
                actor,
                age,
                !animate,
                now,
                barkContacts.current,
            );
            if (sample === 'away') {
                actor.visible = false;
            } else if (sample) {
                onPerch = true;
                motion = sample;
                if (species === 'WinterOwl' && motion.gaze === undefined) {
                    const avatar = state.gardenAvatarPresence;
                    const target = isFreshGardenAvatarPresence(avatar, now)
                        ? owlGaze(
                              actor.position,
                              actor.rotation.y,
                              avatar.position,
                          )
                        : undefined;
                    gaze.current = MathUtils.damp(
                        gaze.current,
                        target ?? 0.83 * Math.sin(age * 1.35),
                        5,
                        delta,
                    );
                    motion.gaze = gaze.current;
                }
            } else if (visitor) actor.visible = false;
        } else if (walk && animate) {
            motion = walkWinterAnimal(actor, walk, age);
            if (visitor && species === 'WinterRoeDeer') {
                // Let the visitor recede between visits while placed deer
                // remain visible at their home tile.
                const end =
                    0.85 + walk.duration + walk.pause + walk.returnDuration;
                const since = age % (end + 1.6);
                motion.appearance =
                    MathUtils.smoothstep(since, 0, 0.64) *
                    (1 - MathUtils.smoothstep(since, end, end + 0.65));
            }
        } else if (run && animate) {
            motion = slidePenguin(actor, run, age);
            actor.position.applyAxisAngle(up, heading).add(home);
            actor.rotation.y += heading;
        } else if (animate) {
            poseWinterAnimal(actor, species, age, ice);
            actor.position.applyAxisAngle(up, heading).add(home);
            actor.rotation.y += heading;
            if (species === 'WinterFox') {
                motion = {
                    stride:
                        ((age % 6) * Math.PI * 0.135 * 2 * Math.PI) /
                        (3.8 * 0.22),
                    moving: age % 6 < 3.8,
                    rest: Math.max(0, 1 - Math.abs((age % 6) - 4.9)),
                };
            } else if (species === 'WinterPenguin') motion.moving = ice;
            else if (species === 'WinterRobin')
                motion.moving = actor.position.y > home.y;
        }
        if (species === 'WinterFox') {
            // Read the rendered camera: a reset to a saved view does not
            // always update `worldRotation`.
            const from = cameraBearing(camera);
            motion.curl = foxCurlSide(from, actor.rotation.y);
            motion.cut = isCameraCut(bearing.current, from);
            bearing.current = from ?? bearing.current;
        }
        const appearance = motion.appearance ?? 1;
        actor.scale.setScalar(modelScale * appearance);
        actor.visible &&= appearance > 0;
        if (animate) rig.pose(age, motion, breathSeed);
        else rig.reset();
        const { x, y, z } = actor.position;
        const yaw = actor.rotation.y;
        const offset = 0.31 * modelScale * Math.sin(actor.rotation.x);
        updateShadow?.({
            actorY: y,
            modelScale: actor.scale.x,
            opacityScale: appearance,
            receiverY: home.y,
            visible: actor.visible && !onPerch && !lifted && !preview,
            x: x + Math.sin(yaw) * offset,
            z: z + Math.cos(yaw) * offset,
            yaw,
        });
        if (active && actor.visible && now >= nextReport.current) {
            world.reportPresence({
                id,
                species,
                position: actor.position,
                behavior: onPerch
                    ? motion.flight
                        ? 'flight'
                        : 'perch'
                    : motion.moving
                      ? 'walk'
                      : 'idle',
                updatedAt: now,
            });
            nextReport.current = now + 0.2;
        } else if (active && !actor.visible && nextReport.current !== 0) {
            world.removePresence(id);
            nextReport.current = 0;
        }
        if (animate && species === 'WinterFox')
            paws({ x, y: home.y, z, time: now, grounded: !!motion.moving });
        if (animate && species === 'WinterStoat')
            stoatPaws(walk, motion.stoat, now);
    });
    return (
        <group
            name={id}
            ref={setGroup}
            position={home}
            rotation-y={heading}
            scale={modelScale}
            visible={!visitor}
        >
            <primitive object={rig.scene} dispose={null} />
        </group>
    );
}

export function WinterAnimal({
    stack,
    block,
    rotation,
    species,
}: EntityInstanceProps & { species: WinterSpecies }) {
    const stacks = useContext(RetainedEntitySceneContext);
    const height = useStackHeight(stack, block);
    const { data } = useBlockData();
    const isLifted = useGameState(
        (state) => state.pickupBlock?.id === block.id,
    );
    const lifted = useGameState((state) =>
        state.pickupBlock?.id === block.id ? undefined : state.pickupBlock?.id,
    );
    const world = useGameState((state) => state.faunaWorld);
    const night = useGameState((state) => isBirdNight(state.timeOfDay));
    const dawn = useGameState((state) => isWinterDawn(state.timeOfDay));
    const id = `${species}:${block.id}`;
    const home = useMemo(
        () => stack.position.clone().setY(height),
        [stack.position, height],
    );
    const run = useMemo(
        () =>
            species === 'WinterPenguin'
                ? penguinRun(stacks, data, stack, rotation, lifted)
                : undefined,
        [species, stacks, data, stack, rotation, lifted],
    );
    const walk = useMemo(
        () =>
            data && (dawn || species !== 'WinterRoeDeer')
                ? planWinterWalk(species, stacks, data, stack, rotation, lifted)
                : undefined,
        [species, stacks, data, stack, rotation, lifted, dawn],
    );
    const availablePerches = useMemo(() => {
        if (
            !data ||
            (species !== 'WinterRobin' &&
                species !== 'WinterOwl' &&
                species !== 'WinterWoodpecker')
        )
            return;
        return winterPerches(stacks, data, night, species, undefined, block.id);
    }, [data, species, stacks, night, block.id]);
    // Keep a bird's visit running when a different animal is lifted. Only
    // a lift in a column with a usable perch can invalidate this visit.
    const liftedColumnTop =
        lifted && availablePerches?.length
            ? stacks
                  .find(({ blocks }) => blocks.some(({ id }) => id === lifted))
                  ?.blocks.at(-1)?.id
            : undefined;
    const liftedPerch = availablePerches?.find(
        (perch) => perch.blockId === liftedColumnTop,
    );
    const flight = useMemo(() => {
        if (!data || !availablePerches) return;
        const perches = liftedPerch
            ? availablePerches.filter((perch) => perch !== liftedPerch)
            : availablePerches;
        if (perches.length)
            return {
                sample: createWinterFlight(
                    perches,
                    winterFlightObstacles(stacks, data, block.id),
                    world,
                    id,
                ),
                trunks: Array.from(
                    new Set(
                        perches.flatMap(({ trunk }) => (trunk ? [trunk] : [])),
                    ),
                ),
            };
    }, [data, stacks, availablePerches, liftedPerch, world, id, block.id]);
    return (
        <WinterAnimalMesh
            id={id}
            blockId={block.id}
            home={home}
            species={species}
            rotation={rotation}
            walk={walk}
            flight={flight?.sample}
            climbTrunks={flight?.trunks}
            run={run}
            lifted={isLifted}
            ice={isWinterIce(stack.blocks.at(-2)?.name)}
        />
    );
}
