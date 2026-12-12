import { useThree } from '@react-three/fiber';
import { useCallback, useLayoutEffect, useMemo } from 'react';
import type { Object3D } from 'three';
import { useSceneFrameElapsedTimeReader } from '../../scene/SceneTime';
import {
    previewActorMeshes,
    registerPreviewFauna,
} from '../../scene/webgpu/previewFaunaSources';
import { useGardenProjectionEnabled } from '../../scene/webgpu/staticPacketPreviewContext';
import { useGameState } from '../../useGameState';
import { configureFaunaActorCulling } from './faunaActorCulling';
import { acquireRigidFaunaBatches } from './rigidFaunaBatches';

/**
 * Enables conservative renderer culling for one actor model and returns a
 * per-frame check. Call it once per frame before pose work: it returns false
 * while the actor was not rendered, so pose updates can sleep while the
 * actor's behavior and movement keep advancing on absolute scene time.
 */
export function useFaunaActorCulling(
    root: Object3D,
    {
        previewActor,
        rigidSource,
        rigidParents,
        smallPartsOnly,
    }: {
        previewActor?: string;
        rigidSource?: Object3D;
        rigidParents?: readonly string[];
        smallPartsOnly?: boolean;
    } = {},
) {
    const faunaWorld = useGameState((state) => state.faunaWorld);
    const readFrameElapsedSeconds = useSceneFrameElapsedTimeReader();
    const scene = useThree((state) => state.scene);
    const project = useGardenProjectionEnabled();
    const meshes = useMemo(
        () => (project && previewActor ? previewActorMeshes(root) : undefined),
        [previewActor, project, root],
    );
    useLayoutEffect(() => {
        if (meshes && previewActor)
            return registerPreviewFauna(scene, {
                kind: 'actor',
                meshes,
                id: previewActor,
            });
    }, [meshes, previewActor, scene]);
    const culling = useMemo(() => configureFaunaActorCulling(root), [root]);
    useLayoutEffect(() => {
        // The opaque renderer comparison tracks each original mesh by name.
        if (meshes || !rigidSource || !rigidParents) return;
        return acquireRigidFaunaBatches(
            root,
            rigidSource,
            rigidParents,
            culling.markRendered,
            smallPartsOnly,
        ).release;
    }, [culling, meshes, rigidParents, rigidSource, root, smallPartsOnly]);

    return useCallback(() => {
        const rendered = culling.consumeRendered();
        faunaWorld.recordActorPose(rendered, readFrameElapsedSeconds());
        return rendered;
    }, [culling, faunaWorld, readFrameElapsedSeconds]);
}
