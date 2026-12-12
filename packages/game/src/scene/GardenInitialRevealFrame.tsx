import { useStore, useThree } from '@react-three/fiber';
import { useCallback, useLayoutEffect, useRef } from 'react';
import { DirectionalLight } from 'three';
import { beginCoveredTerrainReveal } from './compiler/TerrainMeshCommitQueue';
import {
    readGameProfileMetadata,
    updateGameProfileMetadata,
} from './gameProfileMetadata';
import type { GardenInitialReveal } from './gardenInitialReveal';
import {
    useSceneFrameReceiptSubscription,
    useSceneRenderRequest,
} from './SceneTime';
import {
    isWebGpuRenderer,
    readSceneDrawCalls,
    readSceneRenderCount,
    type SceneRenderer,
} from './sceneRenderer';
import { getSceneRootRuntime } from './sceneRootRuntime';
import { useSceneFrameJob } from './useSceneFrameJob';

export function GardenInitialRevealFrame({
    hasPlacedBlocks,
    onReveal,
    prerequisitesReady,
    profile = false,
    reveal,
    sceneVisible,
}: {
    hasPlacedBlocks: boolean;
    onReveal: (reveal: GardenInitialReveal) => void;
    prerequisitesReady: boolean;
    profile?: boolean;
    reveal: GardenInitialReveal;
    sceneVisible: boolean;
}) {
    const renderer = useThree<SceneRenderer>((state) => state.renderer);
    const scene = useThree((state) => state.scene);
    const store = useStore();
    const runtime = getSceneRootRuntime(store);
    const requestRender = useSceneRenderRequest();
    const subscribeFrame = useSceneFrameReceiptSubscription();
    const reportedConfirmation = useRef<GardenInitialReveal | null>(null);
    const reportConfirmation = useCallback(
        (beforeDraw: boolean) => {
            if (!profile || reportedConfirmation.current === reveal) return;
            reportedConfirmation.current = reveal;
            updateGameProfileMetadata({
                gardenInitialRevealConfirmation: {
                    gardenId: runtime.frameEpoch.read()?.gardenId,
                    beforeDraw,
                    at: performance.now(),
                    previousFrame: readSceneRenderCount(renderer),
                    geometryRevision: runtime.geometryUpdates.revision,
                    geometryPending: runtime.geometryUpdates.pendingCount,
                },
            });
        },
        [renderer, profile, reveal, runtime],
    );

    // The target has already rendered under the cover. Arm the full draw
    // before shadows and renderer callbacks on the first frame that can reveal.
    useSceneFrameJob(
        () => {
            if (
                reveal.prepareConfirmationFrame({
                    prerequisitesReady:
                        prerequisitesReady &&
                        runtime.geometryUpdates.pendingCount === 0,
                    rendered:
                        runtime.hasRevealedGarden &&
                        sceneVisible &&
                        renderer.domElement.width > 0 &&
                        renderer.domElement.height > 0,
                })
            ) {
                reportConfirmation(true);
            }
        },
        { priority: 1 },
    );

    useLayoutEffect(
        () => beginCoveredTerrainReveal(store, reveal),
        [store, reveal],
    );

    useLayoutEffect(
        () =>
            reveal.onAssetsSettled(() =>
                requestRender('garden-initial-assets-settled'),
            ),
        [requestRender, reveal],
    );

    useLayoutEffect(() => {
        const canvas = renderer.domElement;
        delete canvas.dataset.gardenInitialReveal;
        const unsubscribe = subscribeFrame(() => {
            const native = isWebGpuRenderer(renderer);
            let shadowNeedsUpdate = native
                ? false
                : renderer.shadowMap.needsUpdate;
            if (native && renderer.shadowMap.enabled) {
                scene.traverseVisible((object) => {
                    if (
                        object instanceof DirectionalLight &&
                        object.castShadow
                    ) {
                        shadowNeedsUpdate ||= object.shadow.needsUpdate;
                    }
                });
            }
            const result = reveal.frame({
                prerequisitesReady:
                    prerequisitesReady &&
                    runtime.geometryUpdates.pendingCount === 0,
                nonempty: !hasPlacedBlocks || readSceneDrawCalls(renderer) > 0,
                shadowsCurrent:
                    !renderer.shadowMap.enabled ||
                    (!shadowNeedsUpdate &&
                        reveal.hasCurrentShadowFrame(
                            runtime.geometryUpdates.revision,
                        )),
                rendered:
                    sceneVisible &&
                    canvas.width > 0 &&
                    canvas.height > 0 &&
                    (native || !renderer.getContext().isContextLost()),
            });
            if (result === null) return;
            if (result === 'confirm') {
                reportConfirmation(false);
                requestRender('garden-initial-reveal-confirm');
                return;
            }
            if (result === 'ready') runtime.hasRevealedGarden = true;
            canvas.dataset.gardenInitialReveal = result;
            if (profile) {
                updateGameProfileMetadata({
                    gardenInitialRevealReceipt: {
                        outcome: result,
                        gardenId: runtime.frameEpoch.read()?.gardenId,
                        frame: readSceneRenderCount(renderer),
                        geometryRevision: runtime.geometryUpdates.revision,
                        geometryPending: runtime.geometryUpdates.pendingCount,
                        shadowRevision:
                            readGameProfileMetadata()?.shadowGeometryRevision,
                        shadowEnabled: renderer.shadowMap.enabled,
                        shadowNeedsUpdate: shadowNeedsUpdate,
                    },
                });
            }
            onReveal(reveal);
        });
        requestRender('garden-initial-reveal');
        return unsubscribe;
    }, [
        renderer,
        hasPlacedBlocks,
        onReveal,
        prerequisitesReady,
        profile,
        reportConfirmation,
        requestRender,
        reveal,
        runtime,
        scene,
        sceneVisible,
        subscribeFrame,
    ]);

    return null;
}
