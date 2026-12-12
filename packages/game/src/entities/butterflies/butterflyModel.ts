import {
    DoubleSide,
    type Material,
    MeshStandardMaterial,
    type Object3D,
} from 'three';
import { configureActorMeshShadows } from '../animals/actorMeshShadows';
import type { ButterflyWingVariant } from './butterflyBehavior';

// Keep the flapping wings and their variant-dependent markings independent.
export const butterflyRigidParents = [
    'Butterfly_HeadPivot',
    'Butterfly_BodyPivot',
];

function wingColor(name: string, variant: ButterflyWingVariant) {
    if (name.includes('WingFore')) return variant.primary;
    if (name.includes('WingHind')) return variant.secondary;
    if (name.includes('WingEdge')) return variant.edge;
    if (name.includes('WingBand') || name.includes('WingSpot'))
        return variant.spot;
    return undefined;
}

/** One owned clone per source and finish within this butterfly. */
export function cloneButterflyModel(
    source: Object3D,
    variant: ButterflyWingVariant,
) {
    const scene = source.clone(true);
    const materials = new Map<string, Material>();
    const { primaryCasterCount } = configureActorMeshShadows(
        scene,
        (object) => {
            const { name } = object;
            if (name.includes('WingBand')) {
                object.visible = variant.bandVisible;
            } else if (name.includes('WingSpotOuter')) {
                object.visible = variant.outerSpotsVisible;
            } else if (name.includes('WingSpotInner')) {
                object.visible = variant.innerSpotsVisible;
            }
            const wing = name.includes('Wing');
            object.receiveShadow = !wing;
            // Eyes share the charcoal source with the antennae but keep their gloss.
            const roughness = wing
                ? 0.55
                : name.includes('Eye')
                  ? undefined
                  : 0.78;
            const color = wingColor(name, variant);
            const resolveMaterial = (material: Material) => {
                const key = `${material.uuid}:${roughness}:${color}`;
                const existing = materials.get(key);
                if (existing) return existing;
                const clone = material.clone();
                if (clone instanceof MeshStandardMaterial) {
                    clone.metalness = 0;
                    if (roughness !== undefined) clone.roughness = roughness;
                    if (color) clone.color.set(color);
                    if (wing) clone.side = DoubleSide;
                }
                materials.set(key, clone);
                return clone;
            };
            object.material = Array.isArray(object.material)
                ? object.material.map(resolveMaterial)
                : resolveMaterial(object.material);
        },
    );
    return {
        scene,
        primaryCasterCount,
        dispose() {
            for (const material of materials.values()) material.dispose();
        },
    };
}
