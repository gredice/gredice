import {
    MeshDistortMaterial as LegacyDistortMaterial,
    MeshWobbleMaterial as LegacyWobbleMaterial,
} from '@react-three/drei/legacy';
import {
    MeshDistortMaterial as NativeDistortMaterial,
    MeshWobbleMaterial as NativeWobbleMaterial,
} from '@react-three/drei/webgpu';
import { useThree } from '@react-three/fiber';
import { type ComponentProps, type RefObject, useCallback } from 'react';
import type { GardenEmissiveMaterial } from '../../scene/GardenLightProvider';
import { isWebGpuRenderer } from '../../scene/sceneRenderer';

export function MeshDistortMaterial({
    ref,
    ...props
}: Omit<ComponentProps<typeof LegacyDistortMaterial>, 'args' | 'ref'> & {
    ref?: RefObject<GardenEmissiveMaterial | null>;
}) {
    const webgpu = useThree((state) => isWebGpuRenderer(state.renderer));
    const attach = useCallback(
        (material: GardenEmissiveMaterial | null) => {
            if (ref) ref.current = material;
        },
        [ref],
    );
    return webgpu ? (
        <NativeDistortMaterial {...props} ref={attach} />
    ) : (
        <LegacyDistortMaterial {...props} ref={attach} />
    );
}

export function MeshWobbleMaterial(
    props: Omit<ComponentProps<typeof LegacyWobbleMaterial>, 'args' | 'ref'>,
) {
    const webgpu = useThree((state) => isWebGpuRenderer(state.renderer));
    return webgpu ? (
        <NativeWobbleMaterial {...props} />
    ) : (
        <LegacyWobbleMaterial {...props} />
    );
}
