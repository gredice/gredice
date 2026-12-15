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
    isStagedScene,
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
import { RetainedEntitySceneContext } from './retainedEntitySceneContext';
import { createWinterBirdRoam, type WinterBirdRoam } from './winterBirdRoam';
import {
    createWinterFlight,
    measureWoodpeckerContacts,
    owlGaze,
    type WoodpeckerContacts,
} from './winterFlight';
import { cameraBearing, foxCurlSide, isCameraCut } from './winterFoxCurl';
import {
    readWinterGround,
    winterCellKey,
    winterClaimsOf,
} from './winterGround';
import {
    createWinterGroundRoam,
    type WinterGroundRoam,
} from './winterGroundRoam';
import { createWinterRig, type WinterMotion } from './winterRig';
import { winterActs } from './winterRoutine';
import { type WinterWalk, walkWinterAnimal } from './winterWalk';
import {
    isWinterBird,
    type WinterSpecies,
    type WoodpeckerTrunk,
    winterAnimalModelScales,
    winterFlightObstacles,
    winterPerches,
} from './winterWildlife';

const origin = new Vector3();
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

// How far its middle moves over the ground as it tips about its feet.
const bodyHeight: Record<WinterSpecies, number> = {
    WinterFox: 0.2,
    WinterOwl: 0,
    WinterPenguin: 0.31,
    WinterReindeer: 0,
    WinterRobin: 0,
    WinterRoeDeer: 0,
    WinterStoat: 0.1,
    WinterWoodpecker: 0,
};

export function WinterAnimalMesh({
    id,
    blockId,
    species,
    home = origin,
    rotation = 0,
    visitor = false,
    lifted = false,
    walk,
    flight,
    roam,
    climbTrunks,
}: {
    id: string;
    blockId?: string;
    species: WinterSpecies;
    home?: Vector3;
    rotation?: number;
    visitor?: boolean;
    lifted?: boolean;
    /** The route of a guest that comes and goes. */
    walk?: WinterWalk;
    /** The visits of a guest, or where a bird sits while nothing moves. */
    flight?: ReturnType<typeof createWinterFlight>;
    /** What an animal of the garden does all day. */
    roam?: WinterGroundRoam | WinterBirdRoam;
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
    // Catalogue covers and other staged scenes hold still.
    const staged = useGameState(isStagedScene);
    const world = useGameState((state) => state.faunaWorld);
    const store = useGameStateStore();
    const reduced = useWeatherReducedMotion();
    const visible = useSceneRuntimeVisible();
    const fixed = useSceneFixedTimeSeconds();
    const active = !staged && !preview;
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
    const lastCommand = useRef(store.getState().animalDebugCommand?.sequence);
    const visiting = useRef(false);
    useSceneTimeInvalidation(
        'fauna:winter-animal',
        animate,
        sceneFrameRates.ambient,
    );
    const visitSuspended = Boolean(lifted && flight);
    useLayoutEffect(() => {
        // A replaced route always starts at its first safe point.
        launch.current =
            !visitSuspended && (walk || flight || roam) && animate
                ? readTime()
                : null;
        previousFrame.current = null;
        nextReport.current = 0;
        visiting.current = false;
        if (!active || visitSuspended) return;
        return () => {
            flight?.release();
            world.removeActor(id);
            if (walk) winterClaimsOf(world).release(id);
        };
    }, [
        world,
        id,
        active,
        walk,
        flight,
        roam,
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
        let behavior: string | undefined;
        let footing = walk;
        const avatar = state.gardenAvatarPresence;
        const player = isFreshGardenAvatarPresence(avatar, now)
            ? avatar.position
            : undefined;
        const debugCommand = state.animalDebugCommand;
        const commanded =
            debugCommand?.sequence !== lastCommand.current &&
            debugCommand?.species === species &&
            (!debugCommand.targetId || debugCommand.targetId === id);
        lastCommand.current = debugCommand?.sequence;
        const roaming =
            roam && animate
                ? roam.sample(actor, age, {
                      now,
                      visitor: player,
                      command: commanded ? debugCommand.behavior : undefined,
                      contacts: barkContacts.current,
                  })
                : undefined;
        if (roaming) {
            motion = roaming;
            behavior = roaming.behavior;
            footing = roaming.walk;
            onPerch = roaming.perched ?? false;
            actor.visible = !roaming.hidden;
        } else if (flight && active && (!animate || visitor)) {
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
            } else if (visitor) actor.visible = false;
        } else if (walk && animate) {
            const end = 0.85 + walk.duration + walk.pause + walk.returnDuration;
            if (visitor) {
                // It waits under the trees until no other animal is on its
                // way across the same tiles.
                const claims = winterClaimsOf(world);
                const keys = walk.points.map(winterCellKey);
                const gone = age > end + 0.65;
                if (gone && visiting.current) {
                    visiting.current = false;
                    claims.release(id);
                    launch.current = now + 0.95;
                }
                if (!visiting.current && now >= launch.current) {
                    visiting.current = keys.every((key) =>
                        claims.isFree(key, id),
                    );
                    if (visiting.current) claims.claim(id, keys);
                    launch.current = now;
                }
            }
            const since = visitor && !visiting.current ? 0 : age;
            motion = walkWinterAnimal(actor, walk, since);
            // Let the visitor recede between visits.
            if (visitor)
                motion.appearance =
                    MathUtils.smoothstep(since, 0, 0.64) *
                    (1 - MathUtils.smoothstep(since, end, end + 0.65));
        }
        if (onPerch && species === 'WinterOwl' && motion.gaze === undefined) {
            const target = player
                ? owlGaze(actor.position, actor.rotation.y, player)
                : undefined;
            gaze.current = MathUtils.damp(
                gaze.current,
                target ?? 0.83 * Math.sin(age * 1.35),
                5,
                delta,
            );
            motion.gaze = gaze.current;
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
        const offset =
            bodyHeight[species] * modelScale * Math.sin(actor.rotation.x);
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
                behavior:
                    behavior ??
                    (onPerch
                        ? motion.flight
                            ? 'flight'
                            : 'perch'
                        : motion.moving
                          ? 'walk'
                          : 'idle'),
                updatedAt: now,
            });
            if (roam && behavior)
                world.reportDebug({
                    id,
                    species,
                    label: species,
                    activity: behavior,
                    behavior,
                    phase:
                        motion.moving || motion.flight ? 'moving' : 'settled',
                    debugBehaviors: [...winterActs[species]],
                    targetId: roam.targetId(),
                    position: actor.position,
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
            stoatPaws(footing, motion.stoat, now);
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
    const id = `${species}:${block.id}`;
    const home = useMemo(
        () => stack.position.clone().setY(height),
        [stack.position, height],
    );
    const bird = isWinterBird(species) ? species : undefined;
    // Perches suit a bird at any hour; it chooses when to sleep.
    const perches = useMemo(
        () =>
            data && bird
                ? winterPerches(
                      stacks,
                      data,
                      bird === 'WinterOwl',
                      bird,
                      lifted,
                  )
                : [],
        [data, bird, stacks, lifted],
    );
    const trunks = useMemo(
        () =>
            Array.from(
                new Set(perches.flatMap(({ trunk }) => (trunk ? [trunk] : []))),
            ),
        [perches],
    );
    // Where it sits by this light in a garden that holds still.
    const flight = useMemo(() => {
        if (!data || !bird) return;
        const sunlit = winterPerches(stacks, data, night, bird, lifted);
        if (sunlit.length) return createWinterFlight(sunlit, [], world, id);
    }, [data, bird, stacks, night, lifted, world, id]);
    const roam = useMemo(
        () =>
            isWinterBird(species)
                ? { bird: createWinterBirdRoam(species, id, world) }
                : { walker: createWinterGroundRoam(species, id) },
        [species, id, world],
    );
    // Edits reach the animal where it is; it only goes home when its tile
    // moves or the ground it was heading for is gone.
    useEffect(() => {
        if (!data || isLifted) return;
        const garden = {
            ground: readWinterGround(stacks, data, lifted),
            home,
            heading: (rotation * Math.PI) / 2,
            claims: winterClaimsOf(world),
        };
        roam.walker?.update(garden);
        roam.bird?.update({
            ...garden,
            night,
            perches,
            obstacles: winterFlightObstacles(stacks, data),
        });
    }, [
        roam,
        stacks,
        data,
        lifted,
        isLifted,
        home,
        rotation,
        world,
        night,
        perches,
    ]);
    // A carried bird leaves its perch to the others.
    useEffect(() => {
        if (isLifted) roam.bird?.release();
    }, [roam, isLifted]);
    useEffect(
        () => () => {
            roam.walker?.release();
            roam.bird?.release();
        },
        [roam],
    );
    return (
        <WinterAnimalMesh
            id={id}
            blockId={block.id}
            home={home}
            species={species}
            rotation={rotation}
            flight={flight}
            roam={roam.walker ?? roam.bird}
            climbTrunks={trunks}
            lifted={isLifted}
        />
    );
}
