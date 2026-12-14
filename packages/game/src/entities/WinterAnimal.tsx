import { isWinterIce } from '@gredice/js/winterCollection';
import { useContext, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { type Group, MathUtils, Vector3 } from 'three';
import { useBlockData } from '../hooks/useBlockData';
import {
    sceneFrameRates,
    useSceneFixedTimeSeconds,
    useSceneFrameElapsedTimeReader,
    useSceneRuntimeVisible,
    useSceneTimeInvalidation,
} from '../scene/SceneTime';
import { useWeatherReducedMotion } from '../scene/weather/useWeatherReducedMotion';
import { useSnowFootsteps } from '../snow/SnowFootprints';
import type { EntityInstanceProps } from '../types/runtime/EntityInstanceProps';
import { useGameState, useGameStateStore } from '../useGameState';
import { useStackHeight } from '../utils/getStackHeight';
import { useGameGLTF } from '../utils/useGameGLTF';
import { useActorGroundingShadow } from './animals/ActorGroundingShadows';
import { isFreshGardenAvatarPresence } from './animals/animalAvatarFollowing';
import { useFaunaRenderFrame } from './animals/FaunaRuntimeProvider';
import { isBirdNight } from './birds/birdBehavior';
import { EntityPreviewContext } from './helpers/EntityPreviewContext';
import { type PenguinRun, penguinRun, slidePenguin } from './penguinSlide';
import { RetainedEntitySceneContext } from './retainedEntitySceneContext';
import { createWinterFlight, owlGaze } from './winterFlight';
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
    winterFlightObstacles,
    winterPerches,
} from './winterWildlife';

const origin = new Vector3();
const up = new Vector3(0, 1, 0);
const shadowSpecies = {
    WinterPenguin: 'chicken',
    WinterFox: 'cat',
    WinterStoat: 'cat',
    WinterRoeDeer: 'goat',
    WinterReindeer: 'goat',
    WinterRobin: 'bird',
    WinterOwl: 'bird',
    WinterWoodpecker: 'bird',
} as const;

export function WinterAnimalMesh({
    id,
    species,
    home = origin,
    rotation = 0,
    ice = false,
    visitor = false,
    lifted = false,
    walk,
    run,
    flight,
}: {
    id: string;
    species: WinterSpecies;
    home?: Vector3;
    rotation?: number;
    ice?: boolean;
    visitor?: boolean;
    lifted?: boolean;
    walk?: WinterWalk;
    run?: PenguinRun;
    flight?: ReturnType<typeof createWinterFlight>;
}) {
    const { scene } = useGameGLTF(species);
    const season = useGameState((state) => state.seasonState.season);
    const coat =
        species === 'WinterStoat' && season !== 'winter' ? 'summer' : 'winter';
    const rig = useMemo(
        () => createWinterRig(scene, species, coat, visitor),
        [scene, species, coat, visitor],
    );
    useEffect(() => rig.dispose, [rig]);
    const preview = useContext(EntityPreviewContext);
    const local = useGameState(
        (state) => state.localSandboxStorageKey !== null,
    );
    const world = useGameState((state) => state.faunaWorld);
    const store = useGameStateStore();
    const reduced = useWeatherReducedMotion();
    const visible = useSceneRuntimeVisible();
    const fixed = useSceneFixedTimeSeconds();
    const active = local && !preview && !lifted;
    const animate = active && visible && !reduced && fixed === undefined;
    const group = useRef<Group>(null);
    const readTime = useSceneFrameElapsedTimeReader();
    const launch = useRef<number | null>(null);
    const nextReport = useRef(0);
    const gaze = useRef(0);
    const paws = useSnowFootsteps('paw');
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
    useLayoutEffect(() => {
        // A replaced route always starts at its first safe point.
        launch.current = (walk || run || flight) && animate ? readTime() : null;
        nextReport.current = 0;
        if (!active) return;
        return () => world.removeActor(id);
    }, [world, id, active, walk, run, flight, animate, readTime]);
    useFaunaRenderFrame((_, delta) => {
        const actor = group.current;
        if (!actor || !visible) return;
        const now = readTime();
        launch.current ??= now;
        const age = Math.max(0, now - launch.current);
        actor.visible = true;
        actor.position.copy(home);
        actor.rotation.set(0, heading, 0, 'YXZ');
        actor.scale.setScalar(1);
        let motion: WinterMotion = {};
        let onPerch = false;
        if (flight && active && (animate || visitor)) {
            const sample = flight(actor, age, !animate, now);
            if (sample === 'away') {
                actor.visible = false;
            } else if (sample) {
                onPerch = true;
                motion = sample;
                if (species === 'WinterOwl' && motion.gaze === undefined) {
                    const avatar = store.getState().gardenAvatarPresence;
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
                actor.scale.setScalar(
                    MathUtils.smoothstep(since, 0, 0.64) *
                        (1 - MathUtils.smoothstep(since, end, end + 0.65)),
                );
                actor.visible = actor.scale.x > 0;
            }
        } else if (run && animate) {
            slidePenguin(actor, run, age);
            actor.position.applyAxisAngle(up, heading).add(home);
            actor.rotation.y += heading;
            motion.dive = actor.rotation.x / 1.22;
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
            }
        }
        if (animate) rig.pose(age, motion);
        else rig.reset();
        const { x, y, z } = actor.position;
        const yaw = actor.rotation.y;
        const offset = 0.31 * Math.sin(actor.rotation.x);
        updateShadow?.({
            actorY: y,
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
        } else if (active && !actor.visible && world.hasActor(id)) {
            world.removeActor(id);
            nextReport.current = 0;
        }
        if (animate && species === 'WinterFox')
            paws({ x, y: home.y, z, time: now, grounded: !!motion.moving });
    });
    return (
        <group
            name={id}
            ref={group}
            position={home}
            rotation-y={heading}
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
    const lifted = useGameState((state) => state.pickupBlock?.id);
    const world = useGameState((state) => state.faunaWorld);
    const night = useGameState((state) => isBirdNight(state.timeOfDay));
    const dawn = useGameState((state) => isWinterDawn(state.timeOfDay));
    const id = `${species}:${block.id}`;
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
    const flight = useMemo(() => {
        if (
            !data ||
            (species !== 'WinterRobin' &&
                species !== 'WinterOwl' &&
                species !== 'WinterWoodpecker')
        )
            return;
        const perches = winterPerches(
            stacks,
            data,
            night,
            species,
            lifted,
            block.id,
        );
        if (perches.length)
            return createWinterFlight(
                perches,
                winterFlightObstacles(stacks, data, block.id),
                world,
                id,
            );
    }, [data, species, stacks, night, lifted, world, id, block.id]);
    return (
        <WinterAnimalMesh
            id={id}
            home={stack.position.clone().setY(height)}
            species={species}
            rotation={rotation}
            walk={walk}
            flight={flight}
            run={run}
            lifted={block.id === lifted}
            ice={isWinterIce(stack.blocks.at(-2)?.name)}
        />
    );
}
