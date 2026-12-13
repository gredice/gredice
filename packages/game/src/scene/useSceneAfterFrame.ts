import { useRef } from 'react';
import { readSceneRenderCount } from './sceneRenderer';
import { useSceneFrameJob } from './useSceneFrameJob';

export function useSceneAfterFrame(callback: () => void, enabled = true) {
    const pending = useRef<number | null>(null);
    // A render-phase callback can skip drawing. Compare the renderer's frame
    // count so a skipped submission never emits a receipt.
    useSceneFrameJob(
        ({ renderer }) => {
            pending.current = enabled ? readSceneRenderCount(renderer) : null;
        },
        { phase: 'start' },
    );
    useSceneFrameJob(
        ({ renderer }) => {
            const beforeFrame = pending.current;
            pending.current = null;
            if (
                beforeFrame !== null &&
                readSceneRenderCount(renderer) > beforeFrame
            ) {
                callback();
            }
        },
        { phase: 'finish' },
    );
}
