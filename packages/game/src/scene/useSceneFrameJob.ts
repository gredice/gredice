'use client';

import {
    type FrameState,
    type RootState,
    useFrame,
    useThree,
} from '@react-three/fiber';
import { useLayoutEffect, useRef } from 'react';

type Options = {
    phase?: 'start' | 'update' | 'render' | 'finish';
    priority?: number;
};

function selectRoot(state: RootState) {
    // Portals inherit the parent's scheduler ID, but have their own scene,
    // camera and raycaster. Let Fiber resolve that store as usual.
    return state.previousRoot ? undefined : state.internal.rootId;
}

/** One ordered job using the scheduler's read-only, per-root frame snapshot. */
export function useSceneFrameJob(
    update: (state: Readonly<FrameState>, delta: number) => void,
    options?: Options,
) {
    const rootId = useThree(selectRoot);
    const { scheduler, id } = useFrame(rootId ? undefined : update, options);
    const latest = useRef(update);
    useLayoutEffect(() => {
        latest.current = update;
    }, [update]);

    const { phase, priority } = options ?? {};
    useLayoutEffect(() => {
        if (!rootId) return;
        return scheduler.register<RootState>(
            (frame, delta) => {
                // A higher-priority job can replace a camera or resize this
                // root mid-frame. Only then pay for a fresh root snapshot.
                const live = frame.get();
                if (
                    frame.camera !== live.camera ||
                    frame.scene !== live.scene ||
                    frame.renderer !== live.renderer ||
                    frame.size !== live.size ||
                    frame.viewport !== live.viewport
                ) {
                    const refreshed = Object.defineProperties(
                        { ...frame },
                        Object.getOwnPropertyDescriptors(live),
                    );
                    latest.current(refreshed, delta);
                } else {
                    latest.current(frame, delta);
                }
            },
            { id, rootId, phase, priority },
        );
    }, [id, phase, priority, rootId, scheduler]);
}
