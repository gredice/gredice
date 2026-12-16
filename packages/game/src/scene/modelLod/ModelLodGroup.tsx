import { useThree } from '@react-three/fiber';
import { type ReactNode, useLayoutEffect, useRef } from 'react';
import type { Group } from 'three';
import { useSceneRenderRequest } from '../SceneTime';
import { isWebGpuRenderer } from '../sceneRenderer';
import {
    useModelDetailScales,
    useModelLodDebugMaterials,
    useModelLodScheduler,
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
    const scheduler = useModelLodScheduler();
    const requestRender = useSceneRenderRequest();
    const detailScales = useModelDetailScales();
    const scale = useRef(detailScales);
    const debugMaterials = useModelLodDebugMaterials();
    const debug = useRef(debugMaterials);
    useLayoutEffect(() => {
        scale.current = detailScales;
        debug.current = debugMaterials;
    }, [detailScales, debugMaterials]);
    useLayoutEffect(() => {
        if (!ref.current || !scheduler) return;
        const group = trackModelLodGroup(
            ref.current,
            () => {
                subscription.request();
                requestRender('model-lod-ready');
            },
            webgpu,
            scheduler.commitShadowCaster,
        );
        const subscription = scheduler.subscribe({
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
    }, [scheduler, requestRender, webgpu]);
    return (
        <group name={name} ref={ref}>
            {children}
        </group>
    );
}
