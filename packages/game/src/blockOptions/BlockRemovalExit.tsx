'use client';

import { useQueryClient } from '@tanstack/react-query';
import { Suspense, useLayoutEffect, useRef, useState } from 'react';
import { type Group, Mesh, Vector3 } from 'three';
import { EntityFactory } from '../entities/EntityFactory';
import { EntityPreviewContext } from '../entities/helpers/EntityPreviewContext';
import { useBlockData } from '../hooks/useBlockData';
import {
    type CurrentGarden,
    useCurrentGardenQuery,
} from '../hooks/useCurrentGarden';
import { usePrefersReducedMotion } from '../hooks/usePrefersReducedMotion';
import { SceneSpringAnimationContext } from '../scene/SceneSpringContext';
import { animated, useSpring } from '../scene/sceneSpring';
import { gameMotionExitMs } from '../shared-ui/game-motion';
import type { Stack } from '../types/Stack';
import { useGameStateStore } from '../useGameState';
import { getStackHeight } from '../utils/stackHeightCore';
import {
    findBlockEditingTarget,
    getBlockEditingAnchor,
} from './blockEditingTarget';

type Removal = {
    gardenId: number;
    blockId: string;
    index: number;
    pivot: [number, number, number];
    stack: Stack;
    started: boolean;
};

/**
 * The optimistic write immediately retires the original instances and
 * invalidates their static caches. Keep only a non-interactive preview,
 * outside those caches, and shrink the segment towards its support.
 */
function LeavingStack({
    removal,
    onDone,
}: {
    removal: Removal;
    onDone: () => void;
}) {
    const {
        stack,
        pivot: [x, y, z],
    } = removal;
    const root = useRef<Group>(null);
    const { scale } = useSpring({
        from: { scale: 1 },
        to: { scale: 0 },
        config: { duration: gameMotionExitMs },
        onRest: onDone,
    });
    useLayoutEffect(() => {
        // noControl omits block controls. Some models also have their own
        // controls (e.g. the ball), so make their meshes unpickable too.
        const restore: (() => void)[] = [];
        root.current?.traverse((object) => {
            if (!(object instanceof Mesh)) return;
            const { raycast, castShadow } = object;
            object.raycast = () => {};
            object.castShadow = false;
            restore.push(() => {
                object.raycast = raycast;
                object.castShadow = castShadow;
            });
        });
        return () => {
            for (const reset of restore) reset();
        };
    }, []);

    return (
        <animated.group
            ref={root}
            name="BlockRemoval:Exit"
            position={[x, y, z]}
            scale={scale}
        >
            <group position={[-x, -y, -z]}>
                <EntityPreviewContext.Provider value={true}>
                    <SceneSpringAnimationContext.Provider value={false}>
                        {stack.blocks.slice(removal.index).map((block) => (
                            <EntityFactory
                                key={block.id}
                                block={block}
                                name={block.name}
                                stack={stack}
                                rotation={block.rotation}
                                variant={block.variant}
                                noControl
                                weatherDisabled
                            />
                        ))}
                    </SceneSpringAnimationContext.Provider>
                </EntityPreviewContext.Provider>
            </group>
        </animated.group>
    );
}

/** Only an explicit confirmation starts an exit, never a cache refresh. */
export function BlockRemovalExit({
    exiting,
    onExited,
}: {
    exiting: boolean;
    onExited: () => void;
}) {
    const store = useGameStateStore();
    const queryClient = useQueryClient();
    const {
        gardenQueryKey,
        query: { data: garden },
    } = useCurrentGardenQuery();
    const { data: blockData } = useBlockData();
    const reduced = usePrefersReducedMotion();
    const [removal, setRemoval] = useState<Removal | null>(null);

    // Capture synchronously before the optimistic write. In the local
    // sandbox the request can also settle before the next React render.
    useLayoutEffect(() => {
        if (!garden || reduced || exiting) return;
        return store.subscribe(({ blockEditing }, previous) => {
            if (
                blockEditing === previous.blockEditing ||
                blockEditing?.mode !== 'confirm-remove'
            )
                return;
            if (!blockEditing.pending) {
                setRemoval(null);
                return;
            }
            const target = findBlockEditingTarget(garden, blockEditing.blockId);
            if (!target) return;
            const [x, , z] = getBlockEditingAnchor(blockData, target);
            const { position, blocks } = target.stack;
            setRemoval({
                gardenId: garden.id,
                blockId: target.block.id,
                index: target.blockIndex,
                pivot: [
                    x,
                    getStackHeight(blockData, target.stack, target.block),
                    z,
                ],
                stack: {
                    position: new Vector3(position.x, position.y, position.z),
                    blocks: blocks.map((block) => ({
                        ...block,
                        id: `removal:${block.id}`,
                    })),
                },
                started: false,
            });
        });
    }, [blockData, exiting, garden, reduced, store]);

    // The local sandbox closes the dialog before the query observer may
    // have heard about its write. Check the cache itself so we wait for
    // the preview's first frame, but never wait for a cancelled removal.
    useLayoutEffect(() => {
        if (!exiting) return;
        const latest = queryClient.getQueryData<CurrentGarden>(gardenQueryKey);
        if (
            !removal ||
            latest?.id !== removal.gardenId ||
            findBlockEditingTarget(latest, removal.blockId)
        )
            onExited();
    }, [exiting, gardenQueryKey, onExited, queryClient, removal]);

    if (!removal) return null;
    // Once the original returns (rollback), this snapshot must never
    // replay, even if a later refresh removes the block again.
    if (reduced || garden?.id !== removal.gardenId) {
        setRemoval(null);
        return null;
    }
    if (findBlockEditingTarget(garden, removal.blockId)) {
        if (removal.started) setRemoval(null);
        return null;
    }
    if (!removal.started) setRemoval({ ...removal, started: true });

    return (
        <Suspense fallback={null}>
            <LeavingStack removal={removal} onDone={() => setRemoval(null)} />
        </Suspense>
    );
}
