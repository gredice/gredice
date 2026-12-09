import { useThree } from '@react-three/fiber';
import { useLayoutEffect } from 'react';
import type { GardenInitialReveal } from './gardenInitialReveal';
import {
    useSceneFrameReceiptSubscription,
    useSceneRenderRequest,
} from './SceneTime';

const initialRevealTimeoutMs = 2_500;

export function GardenInitialRevealFrame({
    onReveal,
    prerequisitesReady,
    reveal,
    sceneVisible,
}: {
    onReveal: (reveal: GardenInitialReveal) => void;
    prerequisitesReady: boolean;
    reveal: GardenInitialReveal;
    sceneVisible: boolean;
}) {
    const gl = useThree((state) => state.gl);
    const requestRender = useSceneRenderRequest();
    const subscribeFrame = useSceneFrameReceiptSubscription();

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
            onReveal(reveal);
        });
        requestRender('garden-initial-reveal');
        return unsubscribe;
    }, [
        gl,
        onReveal,
        prerequisitesReady,
        requestRender,
        reveal,
        sceneVisible,
        subscribeFrame,
    ]);

    return null;
}
