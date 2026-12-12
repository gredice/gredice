'use client';

import { type FrameState, useFrame, useStore } from '@react-three/fiber';
import {
    createContext,
    type PropsWithChildren,
    useContext,
    useLayoutEffect,
    useMemo,
    useRef,
} from 'react';
import { useSceneFrameJob } from './useSceneFrameJob';

type SceneUpdate = (frame: Readonly<FrameState>, delta: number) => void;

function createFrameGroup(store: ReturnType<typeof useStore>) {
    const updates = new Set<SceneUpdate>();
    return {
        store,
        subscribe(update: SceneUpdate) {
            updates.add(update);
            return () => {
                updates.delete(update);
            };
        },
        run(frame: FrameState, delta: number) {
            // A failing job should not skip unrelated updates in this frame.
            let failures: unknown[] | undefined;
            for (const update of updates) {
                try {
                    update(frame, delta);
                } catch (error) {
                    failures ??= [];
                    failures.push(error);
                }
            }
            if (failures) {
                throw failures.length === 1
                    ? failures[0]
                    : new AggregateError(failures, 'Scene updates failed');
            }
        },
    };
}

const SceneFrameContext = createContext<ReturnType<
    typeof createFrameGroup
> | null>(null);

/** One scheduler job runs the ordinary updates in subscription order. */
export function SceneFrameProvider({ children }: PropsWithChildren) {
    const store = useStore();
    const group = useMemo(() => createFrameGroup(store), [store]);
    useSceneFrameJob(group.run);
    return (
        <SceneFrameContext.Provider value={group}>
            {children}
        </SceneFrameContext.Provider>
    );
}

/**
 * Default update phase only. For priorities and phases use useSceneFrameJob.
 * A standalone canvas or a portal with its own store needs its own frame state.
 */
export function useSceneFrame(update: SceneUpdate) {
    const context = useContext(SceneFrameContext);
    const store = useStore();
    const group = context?.store === store ? context : null;
    useFrame(group ? undefined : update);
    const latest = useRef(update);
    useLayoutEffect(() => {
        latest.current = update;
    }, [update]);
    useLayoutEffect(
        () => group?.subscribe((frame, delta) => latest.current(frame, delta)),
        [group],
    );
}
