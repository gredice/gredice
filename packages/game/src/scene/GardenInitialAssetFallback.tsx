import { useLayoutEffect } from 'react';
import type { GardenInitialReveal } from './gardenInitialReveal';
import { useSceneRenderRequest } from './SceneTime';

export function GardenInitialAssetFallback({
    reveal,
}: {
    reveal: GardenInitialReveal;
}) {
    const requestRender = useSceneRenderRequest();
    useLayoutEffect(() => {
        const removePending = reveal.addPending();
        return () => {
            removePending();
            requestRender('garden-initial-asset-settled');
        };
    }, [requestRender, reveal]);
    return null;
}
