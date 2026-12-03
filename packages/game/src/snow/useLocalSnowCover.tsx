'use client';

import {
    createContext,
    type PropsWithChildren,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useRef,
    useSyncExternalStore,
} from 'react';
import { updateGameProfileMetadata } from '../scene/gameProfileMetadata';
import { useSceneRenderRequest } from '../scene/SceneTime';
import { useOptionalWeatherSurfaceUniformRegistry } from '../scene/WeatherSurfaceUniformProvider';
import {
    inertLocalSnowCoverUniforms,
    type LocalSnowCoverArea,
    type LocalSnowCoverRect,
    localSnowCoverCaps,
    localSnowCoverChunkKeys,
    localSnowCoverReaches,
} from './localSnowCover';

const noReach: readonly LocalSnowCoverRect[] = [];
const subscribeToNothing = () => () => undefined;
const getNoReach = () => noReach;

/**
 * The uniforms of the scene's local snow cover, shared by every snow
 * material. Outside a scene they hold no areas.
 */
export function useLocalSnowCoverUniforms() {
    return (
        useOptionalWeatherSurfaceUniformRegistry()?.localSnowCover.uniforms ??
        inertLocalSnowCoverUniforms
    );
}

/**
 * Sets the local snow cover this component asks for; it withdraws it when
 * it unmounts. Pass a stable list: a new one is a change. The cover eases
 * to a change, except when `sceneKey` changes with it: another garden is
 * shown, and its cover is there at once.
 */
export function useLocalSnowCoverAreas(
    areas: readonly LocalSnowCoverArea[],
    sceneKey?: string | number | null,
) {
    const registry = useOptionalWeatherSurfaceUniformRegistry();
    const requestRender = useSceneRenderRequest();
    const owner = useMemo(() => ({}), []);
    const shownSceneKey = useRef(sceneKey);

    useEffect(() => {
        if (!registry) {
            return;
        }
        const immediate = shownSceneKey.current !== sceneKey;
        shownSceneKey.current = sceneKey;
        registry.setLocalSnowCoverAreas(owner, areas, { immediate });
        // Patches past the field's capacity get no cover; say so where the
        // other weather surface numbers are.
        updateGameProfileMetadata({
            localSnowCoverDroppedAreaCount:
                registry.localSnowCover.droppedAreaCount,
        });
        requestRender('local-snow-cover-change');
    }, [areas, owner, registry, requestRender, sceneKey]);

    useEffect(() => {
        if (!registry) {
            return;
        }
        return () => {
            registry.setLocalSnowCoverAreas(owner, []);
            requestRender('local-snow-cover-change');
        };
    }, [owner, registry, requestRender]);
}

/**
 * Everywhere local snow cover shows or is about to (`getReach`). Changes
 * only when an area appears, changes or has melted, never per frame.
 */
export function useLocalSnowCoverReach() {
    const field = useOptionalWeatherSurfaceUniformRegistry()?.localSnowCover;
    return useSyncExternalStore(
        field?.subscribe ?? subscribeToNothing,
        field?.getReach ?? getNoReach,
        getNoReach,
    );
}

/** Whether the scene has any local snow cover at all. */
export function useLocalSnowCoverPresent() {
    const field = useOptionalWeatherSurfaceUniformRegistry()?.localSnowCover;
    const getSnapshot = useCallback(
        () => (field?.getReach().length ?? 0) > 0,
        [field],
    );
    return useSyncExternalStore(
        field?.subscribe ?? subscribeToNothing,
        getSnapshot,
        () => false,
    );
}

/** Whether local snow cover can show on a surface standing at a point. */
export function useLocalSnowCoverReaches(x: number, z: number) {
    const field = useOptionalWeatherSurfaceUniformRegistry()?.localSnowCover;
    const getSnapshot = useCallback(
        () => (field ? localSnowCoverReaches(field.getReach(), x, z) : false),
        [field, x, z],
    );
    return useSyncExternalStore(
        field?.subscribe ?? subscribeToNothing,
        getSnapshot,
        () => false,
    );
}

/**
 * Whether local snow cover can show on any of the points (the instances of
 * a batch that takes its snow as one).
 */
export function useLocalSnowCoverReachesAny(
    points: readonly { position: readonly [number, number, number] }[],
) {
    const field = useOptionalWeatherSurfaceUniformRegistry()?.localSnowCover;
    const getSnapshot = useCallback(() => {
        const reach = field?.getReach() ?? noReach;
        return (
            reach.length > 0 &&
            points.some(({ position }) =>
                localSnowCoverReaches(reach, position[0], position[2]),
            )
        );
    }, [field, points]);
    return useSyncExternalStore(
        field?.subscribe ?? subscribeToNothing,
        getSnapshot,
        () => false,
    );
}

const chunkKeySeparator = '\n';

/**
 * The keys of the chunks local snow cover can show on
 * (`localSnowCoverChunkKeys`). The set changes only when that list does.
 */
export function useLocalSnowCoverChunkKeys(
    chunks: Parameters<typeof localSnowCoverChunkKeys>[1],
): ReadonlySet<string> {
    const field = useOptionalWeatherSurfaceUniformRegistry()?.localSnowCover;
    // The reach is a new list only when it changes, so the chunks are
    // walked once per change, not on every render.
    const getSnapshot = useMemo(() => {
        let reach: readonly LocalSnowCoverRect[] | undefined;
        let keys = '';
        return () => {
            const next = field?.getReach() ?? noReach;
            if (next !== reach) {
                reach = next;
                keys = localSnowCoverChunkKeys(next, chunks).join(
                    chunkKeySeparator,
                );
            }
            return keys;
        };
    }, [field, chunks]);
    const keys = useSyncExternalStore(
        field?.subscribe ?? subscribeToNothing,
        getSnapshot,
        () => '',
    );
    return useMemo(
        () => new Set(keys ? keys.split(chunkKeySeparator) : []),
        [keys],
    );
}

/**
 * Whether anything standing at one of the points can wear a cap of local
 * snow (`localSnowCoverCaps`): a batch of plants that does holds still.
 */
export function useLocalSnowCoverCapsAny(
    points: readonly { position: readonly [number, number, number] }[],
) {
    const field = useOptionalWeatherSurfaceUniformRegistry()?.localSnowCover;
    const getSnapshot = useCallback(() => {
        const reach = field?.getReach() ?? noReach;
        return (
            reach.length > 0 &&
            points.some(({ position }) =>
                localSnowCoverCaps(reach, position[0], position[2]),
            )
        );
    }, [field, points]);
    return useSyncExternalStore(
        field?.subscribe ?? subscribeToNothing,
        getSnapshot,
        () => false,
    );
}

const noLocalSnowCover = { capped: false, reached: false };
const LocalSnowCoverReachedContext = createContext(noLocalSnowCover);

/**
 * Tells the snow of everything inside whether local snow cover reaches the
 * place it stands on (`useLocalSnowCoverReached`). An entity is wrapped in
 * one where it is placed; snow outside any boundary takes weather snow only.
 */
export function LocalSnowCoverBoundary({
    children,
    x,
    z,
}: PropsWithChildren<{ x: number; z: number }>) {
    const reached = useLocalSnowCoverReaches(x, z);
    const field = useOptionalWeatherSurfaceUniformRegistry()?.localSnowCover;
    const getCapped = useCallback(
        () => (field ? localSnowCoverCaps(field.getReach(), x, z) : false),
        [field, x, z],
    );
    const capped = useSyncExternalStore(
        field?.subscribe ?? subscribeToNothing,
        getCapped,
        () => false,
    );
    const value = useMemo(() => ({ capped, reached }), [capped, reached]);
    return (
        <LocalSnowCoverReachedContext.Provider value={value}>
            {children}
        </LocalSnowCoverReachedContext.Provider>
    );
}

/**
 * For what moves away from where it was placed (a kicked ball): its snow is
 * mounted while the garden has any local cover, and its shader places the
 * cover by where the thing is now.
 */
export function RoamingLocalSnowCoverBoundary({ children }: PropsWithChildren) {
    const reached = useLocalSnowCoverPresent();
    const value = useMemo(() => ({ capped: false, reached }), [reached]);
    return (
        <LocalSnowCoverReachedContext.Provider value={value}>
            {children}
        </LocalSnowCoverReachedContext.Provider>
    );
}

/** Whether local snow cover reaches the entity this is rendered in. */
export function useLocalSnowCoverReached() {
    return useContext(LocalSnowCoverReachedContext).reached;
}

/**
 * Whether the entity this is rendered in can wear a cap of local snow
 * (`localSnowCoverCaps`); a plant that does holds still.
 */
export function useLocalSnowCoverCapped() {
    return useContext(LocalSnowCoverReachedContext).capped;
}
