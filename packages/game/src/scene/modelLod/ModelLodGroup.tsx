import { type ReactNode, useLayoutEffect, useRef } from 'react';
import type { Group } from 'three';
import { useSceneRenderRequest } from '../SceneTime';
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
        const group = trackModelLodGroup(ref.current, () =>
            requestRender('model-lod-ready'),
        );
        const unsubscribe = subscribe((frame, delta) =>
            group.update(frame, delta, scale.current, debug.current),
        );
        return () => {
            unsubscribe();
            group.dispose();
        };
    }, [subscribe, requestRender]);
    return (
        <group name={name} ref={ref}>
            {children}
        </group>
    );
}
