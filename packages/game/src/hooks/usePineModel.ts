import { useEffect, useMemo } from 'react';
import { useGameGLTF } from '../utils/useGameGLTF';
import { useFoliagePreview } from './useFoliagePreview';

export function usePineModel() {
    const { nodes, materials } = useGameGLTF('Pine');
    const source = nodes.Tree_2.geometry;
    const { geometry } = useFoliagePreview(source, 'pine', 'evergreen');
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
    return { geometry, material };
}
