import { useThree } from '@react-three/fiber';
import { type ReactNode, useLayoutEffect, useRef } from 'react';
import type { Group } from 'three';
import { useSceneRenderRequest } from '../SceneTime';
import { isWebGpuRenderer } from '../sceneRenderer';
import {
    useModelDetailScale,
    useModelLodDebugMaterials,
    useModelLodFrames,
} from './ModelLodProvider';
import { trackModelLodGroup } from './modelLodGraph';

export function ModelLodGroup({
    children,
    name,
}: {
    children: ReactNode;
    name: string;
}) {
    const ref = useRef<Group>(null);
    const webgpu = useThree((state) => isWebGpuRenderer(state.renderer));
    const subscribe = useModelLodFrames();
    const requestRender = useSceneRenderRequest();
    const detailScale = useModelDetailScale();
    const scale = useRef(detailScale);
    const debugMaterials = useModelLodDebugMaterials();
    const debug = useRef(debugMaterials);
    useLayoutEffect(() => {
        scale.current = detailScale;
        debug.current = debugMaterials;
    }, [detailScale, debugMaterials]);
    useLayoutEffect(() => {
        if (!ref.current || !subscribe) return;
        const group = trackModelLodGroup(
            ref.current,
            () => {
                subscription.request();
                requestRender('model-lod-ready');
            },
            webgpu,
        );
        const subscription = subscribe({
            kind: 'model',
            update: (frame, delta, updatedMatrices, pass) =>
                group.update(
                    frame,
                    delta,
                    scale.current,
                    debug.current,
                    updatedMatrices,
                    pass,
                ),
        });
        return () => {
            subscription.dispose();
            group.dispose();
        };
    }, [subscribe, requestRender, webgpu]);
    return (
        <group name={name} ref={ref}>
            {children}
        </group>
    );
}
