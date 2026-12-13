'use client';

import {
    createContext,
    type ReactNode,
    useContext,
    useEffect,
    useLayoutEffect,
    useMemo,
} from 'react';
import type { Object3D } from 'three';
import type { CameraFrame } from '../../spatial/cameraFrame';
import { useCameraFrame } from '../../spatial/useCameraFrame';
import { useOptionalGameState } from '../../useGameState';
import { useSceneFrame } from '../SceneFrameProvider';
import { useSceneRenderRequest } from '../SceneTime';

import { deferBedFocusModelLod } from './modelLod';
import {
    createModelLodDebugMaterials,
    type ModelLodDebugMaterials,
} from './modelLodDebug';

type FrameListener = (
    frame: CameraFrame,
    delta: number,
    updatedMatrices: Set<Object3D>,
) => boolean;
const ModelLodFrames = createContext<
    ((listener: FrameListener) => () => void) | null
>(null);
const ModelDetailScale = createContext(1);
const ModelLodDebug = createContext<ModelLodDebugMaterials | undefined>(
    undefined,
);

export function useModelLodDebugMaterials() {
    return useContext(ModelLodDebug);
}

export function useModelLodFrames() {
    return useContext(ModelLodFrames);
}

export function useModelDetailScale() {
    return useContext(ModelDetailScale);
}

export function ModelLodProvider({
    children,
    detailScale,
    debugVisible = false,
}: {
    children: ReactNode;
    detailScale: number;
    debugVisible?: boolean;
}) {
    const debugMaterials = useMemo(
        () => (debugVisible ? createModelLodDebugMaterials() : undefined),
        [debugVisible],
    );
    useEffect(
        () => () => {
            for (const material of debugMaterials ?? []) material.dispose();
        },
        [debugMaterials],
    );
    const readCamera = useCameraFrame();
    const focusingBed = useOptionalGameState(deferBedFocusModelLod, false);
    const requestRender = useSceneRenderRequest();
    const listeners = useMemo(() => new Set<FrameListener>(), []);
    const subscribe = useMemo(
        () => (listener: FrameListener) => {
            listeners.add(listener);
            return () => {
                listeners.delete(listener);
            };
        },
        [listeners],
    );
    // On-demand scenes also get a frame when the user changes quality at rest.
    // biome-ignore lint/correctness/useExhaustiveDependencies: detailScale is the invalidation signal.
    useLayoutEffect(() => {
        if (!focusingBed) requestRender('model-detail');
    }, [detailScale, debugVisible, focusingBed, requestRender]);
    useSceneFrame((_, delta) => {
        // Orthographic zoom changes the projected size of every instance.
        // Keep the current meshes through the flight, then choose the final
        // levels once. The selected bed's plant detail has its own scheduler.
        if (focusingBed || listeners.size === 0) return;
        const frame = readCamera();
        // A camera version can span many animation frames. Share ancestor
        // updates only for this synchronous pass, including across groups.
        const updatedMatrices = new Set<Object3D>();
        let fading = false;
        for (const listener of listeners) {
            if (listener(frame, delta, updatedMatrices)) fading = true;
        }
        // The scheduler counts this in-flight frame when its receipt arrives.
        // Reserve one further frame until every transition has settled.
        if (fading) requestRender('model-lod-fade', 2);
    });
    return (
        <ModelLodFrames.Provider value={subscribe}>
            <ModelDetailScale.Provider value={detailScale}>
                <ModelLodDebug.Provider value={debugMaterials}>
                    {children}
                </ModelLodDebug.Provider>
            </ModelDetailScale.Provider>
        </ModelLodFrames.Provider>
    );
}
