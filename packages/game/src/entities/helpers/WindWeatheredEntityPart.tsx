import { useThree } from '@react-three/fiber';
import { type ComponentProps, useLayoutEffect, useMemo } from 'react';
import {
    type Material,
    MeshDepthMaterial,
    MeshDistanceMaterial,
    MeshStandardMaterial,
    RGBADepthPacking,
} from 'three';
import { MeshStandardNodeMaterial } from 'three/webgpu';
import { AutumnPropWindMaterialContext } from '../../scene/AutumnPropWindMaterial';
import { useAutumnPropWind } from '../../scene/AutumnPropWindProvider';
import {
    type AutumnPropWindRole,
    bindAutumnPropWindMaterial,
    createAutumnPropWindUniforms,
    getAutumnPropWindGeometry,
} from '../../scene/autumnPropWind';
import { isWebGpuRenderer } from '../../scene/sceneRenderer';
import { WeatheredEntityPart } from './WeatheredEntityPart';

export function WindWeatheredEntityPart({
    node,
    windRole,
    seed,
    disabled = false,
    ...props
}: Omit<ComponentProps<typeof WeatheredEntityPart>, 'material'> & {
    windRole: AutumnPropWindRole;
    seed: string;
    disabled?: boolean;
}) {
    const wind = useAutumnPropWind();
    const webgpu = useThree((state) => isWebGpuRenderer(state.renderer));
    const binding = useMemo(
        () =>
            wind && !disabled
                ? {
                      role: windRole,
                      uniforms: createAutumnPropWindUniforms(
                          wind.time,
                          wind.strength,
                          wind.direction,
                          seed,
                      ),
                  }
                : null,
        [wind, disabled, windRole, seed],
    );
    const owned = useMemo(() => {
        if (!binding) return null;
        const clone = node.clone(false);
        // Keep shader motion inside conservative culling bounds without changing
        // source vertices or raycast targets, including during entity rotation.
        // The padded geometry is shared per model, so it is not disposed here.
        clone.geometry = getAutumnPropWindGeometry(node.geometry);
        const cloneMaterial = (source: Material) => {
            if (!webgpu || !(source instanceof MeshStandardMaterial))
                return source.clone();
            const material = new MeshStandardNodeMaterial();
            MeshStandardMaterial.prototype.copy.call(material, source);
            return material;
        };
        clone.material = Array.isArray(node.material)
            ? node.material.map(cloneMaterial)
            : cloneMaterial(node.material);
        const ownedMaterials = Array.isArray(clone.material)
            ? [...clone.material]
            : [clone.material];
        if (!webgpu) {
            clone.customDepthMaterial = new MeshDepthMaterial({
                depthPacking: RGBADepthPacking,
            });
            clone.customDistanceMaterial = new MeshDistanceMaterial();
            bindAutumnPropWindMaterial(clone.customDepthMaterial, binding);
            bindAutumnPropWindMaterial(clone.customDistanceMaterial, binding);
        }
        for (const material of ownedMaterials)
            bindAutumnPropWindMaterial(material, binding);
        return clone;
    }, [node, binding, webgpu]);
    useLayoutEffect(() => {
        if (binding) return wind?.register();
    }, [binding, wind]);
    useLayoutEffect(
        () => () => {
            if (!owned) return;
            for (const material of Array.isArray(owned.material)
                ? owned.material
                : [owned.material])
                material.dispose();
            owned.customDepthMaterial?.dispose();
            owned.customDistanceMaterial?.dispose();
        },
        [owned],
    );
    return (
        <AutumnPropWindMaterialContext.Provider value={binding}>
            <WeatheredEntityPart
                {...props}
                node={owned ?? node}
                material={(owned ?? node).material}
            />
        </AutumnPropWindMaterialContext.Provider>
    );
}
