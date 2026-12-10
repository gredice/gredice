import { useFrame, useStore, useThree } from '@react-three/fiber';
import { useCallback, useLayoutEffect, useRef } from 'react';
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
import { getSceneRootRuntime } from './sceneRootRuntime';

const initialRevealTimeoutMs = 2_500;

export function GardenInitialRevealFrame({
    onReveal,
    prerequisitesReady,
    profile = false,
    reveal,
    sceneVisible,
}: {
    onReveal: (reveal: GardenInitialReveal) => void;
    prerequisitesReady: boolean;
    profile?: boolean;
    reveal: GardenInitialReveal;
    sceneVisible: boolean;
}) {
    const gl = useThree((state) => state.gl);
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
                    previousFrame: gl.info.render.frame,
                    geometryRevision: runtime.geometryUpdates.revision,
                    geometryPending: runtime.geometryUpdates.pendingCount,
                },
            });
        },
        [gl, profile, reveal, runtime],
    );

    // The target has already rendered under the cover. Arm the full draw
    // before shadows and renderer callbacks on the first frame that can reveal.
    useFrame(() => {
        if (
            runtime.hasRevealedGarden &&
            reveal.prepareConfirmationFrame({
                prerequisitesReady,
                rendered:
                    sceneVisible &&
                    gl.domElement.width > 0 &&
                    gl.domElement.height > 0,
            })
        ) {
            reportConfirmation(true);
        }
    }, -1);

    useLayoutEffect(
        () => beginCoveredTerrainReveal(store, reveal),
        [store, reveal],
    );

    useLayoutEffect(() => {
        const timeout = window.setTimeout(() => {
            reveal.expire();
            requestRender('garden-initial-reveal-deadline');
        }, initialRevealTimeoutMs);
        return () => window.clearTimeout(timeout);
    }, [requestRender, reveal]);

    useLayoutEffect(() => {
        const canvas = gl.domElement;
        delete canvas.dataset.gardenInitialReveal;
        const unsubscribe = subscribeFrame(() => {
            const result = reveal.frame({
                prerequisitesReady,
                nonempty: gl.info.render.calls > 0,
                shadowsCurrent:
                    !gl.shadowMap.enabled ||
                    (!gl.shadowMap.needsUpdate &&
                        reveal.hasCurrentShadowFrame(
                            runtime.geometryUpdates.revision,
                        )),
                rendered:
                    sceneVisible &&
                    canvas.width > 0 &&
                    canvas.height > 0 &&
                    !gl.getContext().isContextLost(),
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
                        frame: gl.info.render.frame,
                        geometryRevision: runtime.geometryUpdates.revision,
                        geometryPending: runtime.geometryUpdates.pendingCount,
                        shadowRevision:
                            readGameProfileMetadata()?.shadowGeometryRevision,
                        shadowEnabled: gl.shadowMap.enabled,
                        shadowNeedsUpdate: gl.shadowMap.needsUpdate,
                    },
                });
            }
            onReveal(reveal);
        });
        requestRender('garden-initial-reveal');
        return unsubscribe;
    }, [
        gl,
        onReveal,
        prerequisitesReady,
        profile,
        reportConfirmation,
        requestRender,
        reveal,
        runtime,
        sceneVisible,
        subscribeFrame,
    ]);

    return null;
}
