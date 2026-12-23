'use client';

import { useStore, useThree } from '@react-three/fiber';
import {
    createContext,
    type ReactNode,
    useContext,
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
    useSyncExternalStore,
} from 'react';
import {
    foliageDetail,
    treeDetail,
    useFoliageDetails,
} from '../../FoliageDetails';
import { useCameraFrame } from '../../spatial/useCameraFrame';
import { useOptionalGameState } from '../../useGameState';
import { GardenInitialRevealContext } from '../GardenInitialRevealContext';
import { isMaterialLinked, linkObjectPrograms } from '../rendererPrograms';
import { useSceneFrame } from '../SceneFrameProvider';
import {
    useSceneRenderRequest,
    useSceneScheduleDeadlineAfter,
} from '../SceneTime';
import { isWebGpuRenderer, type SceneRenderer } from '../sceneRenderer';
import { getSceneRootRuntime } from '../sceneRootRuntime';
import {
    deferBedFocusModelLod,
    type ModelDetailScales,
    usesCrownOverview,
} from './modelLod';
import {
    createModelLodDebugMaterials,
    type ModelLodDebugMaterials,
} from './modelLodDebug';
import { ModelLodFadeLinks } from './modelLodFadeLinks';
import { ModelLodScheduler } from './modelLodScheduler';

const ModelLodFrames = createContext<ModelLodScheduler | null>(null);
const subscribeStaticCamera = () => () => {};
const ModelDetailScale = createContext<
    ModelDetailScales & { overview: boolean }
>({
    overview: false,
    configured: 1,
    adaptive: 1,
});
const ModelLodDebug = createContext<ModelLodDebugMaterials | undefined>(
    undefined,
);

export function useModelLodDebugMaterials() {
    return useContext(ModelLodDebug);
}

export function useModelLodScheduler() {
    return useContext(ModelLodFrames);
}

export function useModelDetailScales() {
    return useContext(ModelDetailScale);
}

export function ModelLodProvider({
    children,
    detailScale,
    configuredDetailScale = detailScale,
    debugVisible = false,
}: {
    children: ReactNode;
    detailScale: number;
    configuredDetailScale?: number;
    debugVisible?: boolean;
}) {
    // One zoom subscription for the entire grove, including the first
    // shadow pass before individual mesh LODs have been prepared.
    const camera = useThree((state) => state.camera);
    const gameCamera = useOptionalGameState((state) => state.gameCamera, null);
    const overview = useSyncExternalStore(
        gameCamera?.subscribe ?? subscribeStaticCamera,
        () => usesCrownOverview(camera),
    );
    const scales = useMemo(
        () => ({
            configured: configuredDetailScale,
            adaptive: detailScale,
            overview,
        }),
        [configuredDetailScale, detailScale, overview],
    );
    const debugMaterials = useMemo(
        () => (debugVisible ? createModelLodDebugMaterials() : undefined),
        [debugVisible],
    );
    useEffect(
        () => () => {
            for (const material of debugMaterials ?? []) material.dispose();
        },
        [debugMaterials],
    );
    const readCamera = useCameraFrame();
    const focusingBed = useOptionalGameState(deferBedFocusModelLod, false);
    const requestRender = useSceneRenderRequest();
    const store = useStore();
    const runtime = getSceneRootRuntime(store);
    const renderer = useThree<SceneRenderer>((state) => state.renderer);
    const initialReveal = useContext(GardenInitialRevealContext);
    const fadeLinks = useMemo(
        () =>
            isWebGpuRenderer(renderer)
                ? undefined
                : new ModelLodFadeLinks(
                      (meshes) => {
                          const { camera, scene } = store.getState();
                          linkObjectPrograms(renderer, meshes, camera, scene);
                      },
                      (mesh) =>
                          [mesh.material]
                              .flat()
                              .every((material) =>
                                  isMaterialLinked(renderer, material),
                              ),
                  ),
        [renderer, store],
    );
    const scheduler = useMemo(
        () =>
            new ModelLodScheduler(undefined, () => {
                runtime.geometryUpdates.markCommitted('prop');
                requestRender('model-detail-shadows', 2);
            }),
        [runtime, requestRender],
    );
    const schedule = useSceneScheduleDeadlineAfter();
    const wake = useRef<(() => void) | undefined>(undefined);
    useLayoutEffect(
        () => () => {
            wake.current?.();
            wake.current = undefined;
        },
        [],
    );
    // A live swap at the same camera and LOD still replaces shadow casters.
    const { settings } = useFoliageDetails();
    const foliageKey = [
        treeDetail(configuredDetailScale),
        settings.trees ? treeDetail(detailScale, overview) : 0,
        settings.plants ? foliageDetail(detailScale) : 0,
    ].join('/');
    const lastFoliage = useRef(foliageKey);
    useLayoutEffect(() => {
        if (lastFoliage.current === foliageKey) return;
        lastFoliage.current = foliageKey;
        scheduler.invalidate();
        scheduler.commitShadowCaster();
    }, [foliageKey, scheduler]);
    // biome-ignore lint/correctness/useExhaustiveDependencies: quality and inspector changes invalidate the whole queue.
    useLayoutEffect(() => {
        scheduler.invalidate();
        if (!focusingBed) requestRender('model-detail');
    }, [scales, debugVisible, focusingBed, requestRender, scheduler]);
    useSceneFrame((_, delta) => {
        const delay = scheduler.update(
            readCamera(),
            delta,
            focusingBed,
            runtime.lastFrameWorkMs,
            { covered: initialReveal?.covered, link: fadeLinks?.add },
        );
        fadeLinks?.flush();
        if (!delay && wake.current) {
            wake.current();
            wake.current = undefined;
        }
        if (delay === undefined) return;
        if (delay > 0 && schedule) {
            // One outstanding wake per scene. Recheck the latest camera when
            // it fires instead of scheduling a timer for every wheel event.
            wake.current ??= schedule('model-detail', delay, () => {
                wake.current = undefined;
                requestRender('model-detail');
            });
        } else {
            // The scheduler counts this in-flight frame in its receipt.
            requestRender('model-lod-fade', 2);
        }
    });
    return (
        <ModelLodFrames.Provider value={scheduler}>
            <ModelDetailScale.Provider value={scales}>
                <ModelLodDebug.Provider value={debugMaterials}>
                    {children}
                </ModelLodDebug.Provider>
            </ModelDetailScale.Provider>
        </ModelLodFrames.Provider>
    );
}
