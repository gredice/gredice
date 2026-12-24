import {
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
    useSyncExternalStore,
} from 'react';
import type { Group } from 'three';
import { useSceneFrame } from '../../scene/SceneFrameProvider';
import {
    useSceneFixedTimeSeconds,
    useSceneFrameElapsedTimeReader,
    useSceneRuntimeVisible,
    useSceneTimeInvalidation,
} from '../../scene/SceneTime';
import { useGameStateStore } from '../../useGameState';
import { useGameGLTF } from '../../utils/useGameGLTF';
import { useActorGroundingShadow } from '../animals/ActorGroundingShadows';
import {
    type ActorAnimationRig,
    createActorAnimationRig,
} from '../animals/actorAnimationRig';
import { isFreshGardenAvatarPresence } from '../animals/animalAvatarFollowing';
import { createHedgehogFright, createHedgehogPoser } from './hedgehogActs';
import type { HedgehogHabitat } from './hedgehogHabitat';
import { cloneHedgehogModel } from './hedgehogModel';
import { planHedgehogVisit, sampleHedgehogVisit } from './hedgehogVisit';

const motionQuery = '(prefers-reduced-motion: reduce)';
function subscribeMotion(listener: () => void) {
    const query = window.matchMedia(motionQuery);
    query.addEventListener('change', listener);
    return () => query.removeEventListener('change', listener);
}
const getMotion = () => window.matchMedia(motionQuery).matches;

export function Hedgehog({
    habitat,
    sequence,
    lowQuality,
    onComplete,
    enabled = true,
}: {
    enabled?: boolean;
    habitat: HedgehogHabitat;
    sequence: number;
    lowQuality: boolean;
    onComplete: () => void;
}) {
    const gltf = useGameGLTF('Hedgehog');
    const model = useMemo(() => cloneHedgehogModel(gltf.scene), [gltf.scene]);
    const poser = useMemo(() => createHedgehogPoser(model), [model]);
    const fright = useMemo(createHedgehogFright, []);
    const store = useGameStateStore();
    const readSceneTime = useSceneFrameElapsedTimeReader();
    const route = useMemo(
        () => planHedgehogVisit(habitat, sequence),
        [habitat, sequence],
    );
    const group = useRef<Group>(null);
    const state = useRef<{
        elapsed: number;
        last: number | null;
        clip: string;
        complete: boolean;
        lastPoseAt: number;
    }>({
        elapsed: 0,
        last: null,
        clip: '',
        complete: false,
        lastPoseAt: -Infinity,
    });
    const fixed = useSceneFixedTimeSeconds();
    const runtimeVisible = useSceneRuntimeVisible();
    const visible = runtimeVisible && enabled;
    const reducedMotion = useSyncExternalStore(
        subscribeMotion,
        getMotion,
        () => true,
    );
    const updateShadow = useActorGroundingShadow({
        id: `hedgehog:${habitat.id}`,
        species: 'hedgehog',
        primaryCasterCount: 0,
    });
    useSceneTimeInvalidation(
        'fauna:hedgehog',
        visible && fixed === undefined,
        lowQuality ? 15 : 24,
    );
    useEffect(() => {
        if (!visible) {
            state.current.last = null;
            const root = group.current;
            if (root) {
                root.visible = false;
                updateShadow?.({
                    x: root.position.x,
                    z: root.position.z,
                    actorY: root.position.y,
                    receiverY: root.position.y,
                    yaw: root.rotation.y,
                    visible: false,
                });
            }
        }
    }, [visible, updateShadow]);
    // The mixer and its actions are made and disposed together. Next.js runs
    // the cleanup when the player leaves the page and keeps the hedgehog, so
    // its visit goes on with a new mixer from the moment the player returns.
    const animationRig = useRef<ActorAnimationRig | null>(null);
    useLayoutEffect(() => {
        const rig = createActorAnimationRig(model, gltf.animations);
        animationRig.current = rig;
        return () => {
            animationRig.current = null;
            rig.dispose();
            state.current.clip = '';
            state.current.last = null;
        };
    }, [model, gltf.animations]);
    useSceneFrame(() => {
        const root = group.current;
        const rig = animationRig.current;
        if (!root || !rig || state.current.complete) return;
        const { actions, mixer } = rig;
        root.visible = visible;
        if (!visible) {
            state.current.last = null;
            return;
        }
        // Visit duration follows visible wall time, independent of the capped
        // render delta used for springs on slow software-rendered frames.
        const now = performance.now() / 1000;
        let rolled = 0;
        if (fixed !== undefined) state.current.elapsed = fixed;
        else {
            const delta =
                state.current.last === null
                    ? 0
                    : Math.max(0, now - state.current.last);
            const player = store.getState().gardenAvatarPresence;
            const doing = sampleHedgehogVisit(route, state.current.elapsed);
            rolled = fright.update(
                now,
                delta,
                // Indoors it is safe, and a ball cannot roll up any further.
                !reducedMotion &&
                    doing.act !== 'curl' &&
                    doing.position.distanceTo(habitat.portal) > 0.6 &&
                    isFreshGardenAvatarPresence(player, readSceneTime())
                    ? Math.hypot(
                          player.position.x - doing.position.x,
                          player.position.z - doing.position.z,
                      )
                    : Infinity,
            );
            // The route is sampled analytically, so slow frames must not
            // extend the visit. Visibility changes reset last separately. It
            // only waits while the hedgehog is rolled up.
            if (rolled === 0) state.current.elapsed += delta;
            state.current.last = now;
        }
        const sample = sampleHedgehogVisit(route, state.current.elapsed);
        if (sample.complete) {
            state.current.complete = true;
            root.visible = false;
            onComplete();
            return;
        }
        if (
            fixed === undefined &&
            now - state.current.lastPoseAt < 1 / (lowQuality ? 15 : 24)
        )
            return;
        state.current.lastPoseAt = now;
        root.position.copy(reducedMotion ? habitat.approach : sample.position);
        root.rotation.y = sample.yaw;
        const clip = reducedMotion ? 'HedgehogIdle' : sample.clip;
        const act = reducedMotion ? undefined : sample.act;
        const posed = act !== undefined || rolled > 0;
        const playing = posed ? 'pose' : clip;
        if (state.current.clip !== playing) {
            mixer.stopAllAction();
            poser.reset();
            if (!posed) actions.get(clip)?.reset().play();
            state.current.clip = playing;
        }
        const action = actions.get(clip);
        if (posed) poser.pose(act, sample.clipTime, rolled);
        else if (action) {
            action.time = reducedMotion
                ? 0
                : sample.clipTime % action.getClip().duration;
            mixer.update(0);
        }
        root.userData.clip = clip;
        root.userData.act = rolled > 0 ? 'fright' : act;
        root.userData.elapsed = state.current.elapsed;
        root.userData.sequence = sequence;
        updateShadow?.({
            x: root.position.x,
            z: root.position.z,
            actorY: root.position.y,
            receiverY: root.position.y,
            yaw: root.rotation.y,
            visible,
        });
    });
    return (
        <group ref={group} name={`Hedgehog:${habitat.id}`} dispose={null}>
            <primitive object={model} />
        </group>
    );
}
