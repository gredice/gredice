import type { Material } from 'three';

const modelLodSources = new WeakMap<Material, Material>();

/** Fade and inspector draws retain ownership while scene effects scan the model. */
export function markModelLodMaterial<T extends Material>(
    material: T,
    source: Material = material,
): T {
    modelLodSources.set(material, modelLodSources.get(source) ?? source);
    return material;
}

export function getModelLodMaterialSource(material: Material) {
    return modelLodSources.get(material);
}
