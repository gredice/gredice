import { useStore, useThree } from '@react-three/fiber';
import { useLayoutEffect } from 'react';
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
    const requestRender = useSceneRenderRequest();
    const subscribeFrame = useSceneFrameReceiptSubscription();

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
                prerequisitesReady:
                    prerequisitesReady && gl.info.render.calls > 0,
                rendered:
                    sceneVisible &&
                    canvas.width > 0 &&
                    canvas.height > 0 &&
                    !gl.getContext().isContextLost(),
            });
            if (result === null) return;
            if (result === 'confirm') {
                requestRender('garden-initial-reveal-confirm');
                return;
            }
            canvas.dataset.gardenInitialReveal = result;
            if (profile) {
                const runtime = getSceneRootRuntime(store);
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
        requestRender,
        reveal,
        sceneVisible,
        store,
        subscribeFrame,
    ]);

    return null;
}
