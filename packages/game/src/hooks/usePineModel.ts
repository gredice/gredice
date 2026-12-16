import { useEffect, useMemo } from 'react';
import type { PineSeed } from '../scene/foliageClusters';
import { keepConfiguredModelScale } from '../scene/modelLod/modelLod';
import { useGameGLTF } from '../utils/useGameGLTF';
import {
    useFoliagePreview,
    useFoliagePreviewSettings,
} from './useFoliagePreview';

export function usePineVariantsEnabled() {
    const { foliagePreview, detail } = useFoliagePreviewSettings('pine');
    return foliagePreview === 'clusters' && detail > 0;
}

export function usePineModel(seed: PineSeed = 'evergreen') {
    const { nodes, materials } = useGameGLTF('Pine');
    const source = nodes.Tree_2.geometry;
    const { geometry, clustered } = useFoliagePreview(source, 'pine', seed);
    // Both ordinary pines and the Advent tree share this policy. A pan
    // can lower Adaptive High for several seconds, even at constant zoom.
    keepConfiguredModelScale(geometry);
    const original = materials['Material.ColorPaletteMain'];
    const colored = geometry !== source;
    const material = useMemo(() => {
        if (!colored) return original;
        const copy = original.clone();
        copy.vertexColors = true;
        return copy;
    }, [colored, original]);
    useEffect(
        () => () => {
            if (material !== original) material.dispose();
        },
        [material, original],
    );
    return { geometry, material, clustered };
}
