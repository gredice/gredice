import {
    MeshDistortMaterial as LegacyDistortMaterial,
    MeshWobbleMaterial as LegacyWobbleMaterial,
} from '@react-three/drei/legacy';
import { useThree } from '@react-three/fiber';
import { type ComponentProps, type RefObject, useCallback } from 'react';
import type { GardenEmissiveMaterial } from '../../scene/GardenLightProvider';
import { isWebGpuRenderer } from '../../scene/sceneRenderer';
import { nativeGarden } from '../../scene/webgpu/nativeGarden';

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
    if (webgpu) {
        const { NativeDistortMaterial } = nativeGarden();
        return <NativeDistortMaterial {...props} ref={attach} />;
    }
    return <LegacyDistortMaterial {...props} ref={attach} />;
}

export function MeshWobbleMaterial(
    props: Omit<ComponentProps<typeof LegacyWobbleMaterial>, 'args' | 'ref'>,
) {
    const webgpu = useThree((state) => isWebGpuRenderer(state.renderer));
    if (webgpu) {
        const { NativeWobbleMaterial } = nativeGarden();
        return <NativeWobbleMaterial {...props} />;
    }
    return <LegacyWobbleMaterial {...props} />;
}
