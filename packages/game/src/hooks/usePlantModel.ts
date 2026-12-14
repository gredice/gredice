import { useMemo } from 'react';
import { DoubleSide, Mesh } from 'three';
import type { GameAssetName } from '../data/models';
import { createPlantFoliage, plantLeafParts } from '../scene/plantFoliage';
import { useGameGLTF } from '../utils/useGameGLTF';
import { useFoliagePreviewSettings } from './useFoliagePreview';

const variants = new WeakMap<Mesh, Map<number, Mesh>>();

// All placements and batches share the same resources. Their lifetime is
// the source asset's, including when switching the preview back and forth.
function leafPart(node: Mesh, detail: number) {
    const cached = variants.get(node)?.get(detail);
    if (cached) return cached;
    if (Array.isArray(node.material)) return node;
    const geometry = createPlantFoliage(node.geometry, node.name, detail);
    if (geometry === node.geometry) return node;
    const material = node.material.clone();
    material.vertexColors = true;
    material.side = DoubleSide;
    const copy = node.clone(false);
    copy.geometry = geometry;
    copy.material = material;
    const entries = variants.get(node) ?? new Map<number, Mesh>();
    variants.set(node, entries);
    entries.set(detail, copy);
    function dispose() {
        node.geometry.removeEventListener('dispose', dispose);
        entries.delete(detail);
        geometry.dispose();
        material.dispose();
    }
    node.geometry.addEventListener('dispose', dispose);
    return copy;
}

export function usePlantModel(asset: GameAssetName, enabled = true) {
    const model = useGameGLTF(asset);
    const { foliagePreview, detail } = useFoliagePreviewSettings();
    const prefix =
        enabled && foliagePreview === 'clusters' && detail
            ? plantLeafParts[asset]
            : undefined;
    return useMemo(() => {
        if (!prefix) return model;
        const nodes = { ...model.nodes };
        for (const [key, node] of Object.entries(model.nodes)) {
            if (key.startsWith(prefix) && node instanceof Mesh)
                Object.assign(nodes, { [key]: leafPart(node, detail) });
        }
        return { ...model, nodes };
    }, [model, prefix, detail]);
}
