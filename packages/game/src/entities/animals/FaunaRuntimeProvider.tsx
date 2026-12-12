import type { FrameState } from '@react-three/fiber';
import {
    createContext,
    type PropsWithChildren,
    type RefObject,
    useCallback,
    useContext,
    useLayoutEffect,
    useMemo,
    useRef,
} from 'react';
import type { Object3D } from 'three';
import { updateGameProfileMetadata } from '../../scene/gameProfileMetadata';
import { useSceneResume } from '../../scene/SceneTime';
import { useSceneFrameJob } from '../../scene/useSceneFrameJob';
import {
    createFaunaPresentationSample,
    createFaunaSimulation,
    createFaunaWalkDistance,
    type FaunaSimulationFrame,
} from './faunaSimulation';

import { createFaunaSimulationProfile } from './faunaSimulationProfile';

const faunaSimulationProfile = createFaunaSimulationProfile((stats) =>
    updateGameProfileMetadata({ faunaSimulation: stats }),
);

type FaunaFrameCallback = (state: FrameState, delta: number) => void;

type FaunaSimulation = ReturnType<typeof createFaunaSimulation<FrameState>>;
const FaunaRuntimeContext = createContext<FaunaSimulation | null>(null);
export const ProfileFaunaFrameContext = createContext<
    FaunaSimulationFrame | undefined
>(undefined);

export function FaunaRuntimeProvider({ children }: PropsWithChildren) {
    const profileFrame = useContext(ProfileFaunaFrameContext);
    const simulationState = useRef<FrameState | null>(null);
    const lastStatsTime = useRef(Number.NEGATIVE_INFINITY);
    const withSimulationTime = useCallback(
        (state: FrameState, frame: FaunaSimulationFrame) => {
            // Fixed movement steps use their own timing without modifying the live frame.
            const timing = { elapsed: frame.now, delta: frame.delta };
            if (!simulationState.current) {
                simulationState.current = { ...state, ...timing };
            } else {
                Object.assign(simulationState.current, state, timing);
            }
            return simulationState.current;
        },
        [],
    );
    const runtime = useMemo<FaunaSimulation>(
        () =>
            createFaunaSimulation<FrameState>({
                resolveStepState: withSimulationTime,
            }),
        [withSimulationTime],
    );
    const profileRegistration = useRef<ReturnType<
        typeof faunaSimulationProfile.register
    > | null>(null);
    useLayoutEffect(() => {
        const registration = faunaSimulationProfile.register(
            runtime.getStats(),
        );
        profileRegistration.current = registration;
        lastStatsTime.current = Number.NEGATIVE_INFINITY;
        return () => {
            profileRegistration.current = null;
            registration.dispose();
        };
    }, [runtime]);
    useSceneResume(runtime.resume);
    // SceneTime advances shared time first. Species move before poses and shadows.
    useSceneFrameJob(
        (state, delta) => {
            if (profileFrame?.delta === 0) return;
            runtime.advance(
                state,
                profileFrame ?? { delta, now: state.elapsed },
                false,
            );
        },
        { priority: 100 },
    );
    // Central mixers precede all manual poses, including actors mounted later.
    // The shadow batch observes both in the same frame.
    useSceneFrameJob(
        (state, delta) => {
            if (profileFrame?.delta === 0) return;
            runtime.finishRender(
                profileFrame ? withSimulationTime(state, profileFrame) : state,
                profileFrame ?? { delta, now: state.elapsed },
            );
            if (
                state.elapsed < lastStatsTime.current ||
                state.elapsed - lastStatsTime.current >= 1
            ) {
                lastStatsTime.current = state.elapsed;
                profileRegistration.current?.update(runtime.getStats());
            }
        },
        { priority: 25 },
    );

    return (
        <FaunaRuntimeContext.Provider value={runtime}>
            {children}
        </FaunaRuntimeContext.Provider>
    );
}

function useFaunaRuntime() {
    const runtime = useContext(FaunaRuntimeContext);
    if (!runtime)
        throw new Error('Missing FaunaRuntimeProvider in the scene tree');
    return runtime;
}

/** Retains one species callback; renders do not resubscribe or reorder it. */
export function useFaunaFrame(
    callback: FaunaFrameCallback,
    actorRef?: RefObject<Object3D | null>,
) {
    const runtime = useFaunaRuntime();
    const callbackRef = useRef(callback);
    callbackRef.current = callback;
    useLayoutEffect(
        () =>
            runtime.register(
                (state, frame) => callbackRef.current(state, frame.delta),
                actorRef ? () => actorRef.current : undefined,
            ),
        [actorRef, runtime],
    );
}

/** Pose and grounding updates keep the actual render cadence. */
export function useFaunaRenderFrame(callback: FaunaFrameCallback) {
    const runtime = useFaunaRuntime();
    const callbackRef = useRef(callback);
    callbackRef.current = callback;
    useLayoutEffect(
        () =>
            runtime.registerRender((state, frame) =>
                callbackRef.current(state, frame.delta),
            ),
        [runtime],
    );
}

/** Animation mixers always precede manual poses, irrespective of mount order. */
export function useFaunaAnimationFrame(callback: FaunaFrameCallback) {
    const runtime = useFaunaRuntime();
    const callbackRef = useRef(callback);
    callbackRef.current = callback;
    useLayoutEffect(
        () =>
            runtime.registerAnimation((state, frame) =>
                callbackRef.current(state, frame.delta),
            ),
        [runtime],
    );
}

/** Gait samples use the same interpolation fraction as the actor transform. */
export function useFaunaWalkDistance() {
    const runtime = useFaunaRuntime();
    const distance = useMemo(
        () => createFaunaWalkDistance(runtime.getInterpolationAlpha),
        [runtime],
    );
    useSceneResume(distance.resume);
    return distance;
}

/** Keep gait, time and discrete behavior inputs in one visual sample. */
export function useFaunaPresentationSample<T>(
    actorRef: RefObject<Object3D | null>,
) {
    const runtime = useFaunaRuntime();
    const sample = useMemo(() => {
        const presentation = createFaunaPresentationSample<T>(
            runtime.getInterpolationAlpha,
        );
        let lastObject: Object3D | null = null;
        let lastPosition: Object3D['position'] | null = null;
        return {
            ...presentation,
            set: (value: T, time: number) => {
                const object = actorRef.current;
                const snap =
                    object !== lastObject ||
                    (object !== null &&
                        lastPosition !== null &&
                        object.position.distanceToSquared(lastPosition) > 4);
                const snapped = presentation.set(value, time, snap);
                lastObject = object;
                if (object) {
                    if (!lastPosition) lastPosition = object.position.clone();
                    else lastPosition.copy(object.position);
                }
                return snapped;
            },
        };
    }, [actorRef, runtime]);
    useSceneResume(sample.resume);
    return sample;
}
