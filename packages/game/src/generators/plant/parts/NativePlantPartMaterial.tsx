import { useLayoutEffect, useMemo } from 'react';
import { nativeGarden } from '../../../scene/webgpu/nativeGarden';
import type { NativePlantPartOptions } from '../lib/nativePlantPart';

export function NativePlantPartMaterial({
    color,
    side,
    produce,
    roughness,
    stem,
    foliage,
    uniforms,
}: NativePlantPartOptions) {
    const material = useMemo(
        () =>
            nativeGarden().createNativePlantPart({
                color,
                side,
                produce,
                roughness,
                stem,
                foliage,
                uniforms,
            }),
        [color, side, produce, roughness, stem, foliage, uniforms],
    );
    useLayoutEffect(() => () => material.dispose(), [material]);
    return <primitive attach="material" object={material} />;
}
