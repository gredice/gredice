import {
    BackSide,
    type Camera,
    DoubleSide,
    FrontSide,
    type Material,
    MeshDepthMaterial,
    type Object3D,
    Scene,
    type WebGLRenderer,
    WebGLRenderTarget,
} from 'three';
import { getMeshKind, linkObjectPrograms } from './rendererPrograms';

// Three draws the far side of a surface into the shadow map.
const shadowSides = {
    [FrontSide]: BackSide,
    [BackSide]: FrontSide,
    [DoubleSide]: DoubleSide,
};

/**
 * Links what Three's shadow pass draws with. A compile of the scene does not
 * reach its depth materials. Most casters share one, and that one picks a
 * program again only when the kind of mesh changes from caster to caster.
 */
export function createShadowPrograms(renderer: WebGLRenderer, scene: Scene) {
    const standIns = new Map<string, MeshDepthMaterial>();
    // A depth program counts the lights of the scene but takes no fog from it.
    const lights = new Scene();
    lights.traverseVisible = (visit) => scene.traverseVisible(visit);
    // The colour output of a program depends on where it draws.
    const target = new WebGLRenderTarget(1, 1);

    return {
        /** Takes every caster in scene order, with the material it draws. */
        link(
            casters: readonly { material: Material; object: Object3D }[],
            camera: Camera,
        ) {
            const draws: Object3D[] = [];
            let kind: string | undefined;
            for (const { material, object } of casters) {
                const nextKind = getMeshKind(object);
                if (kind === nextKind) continue;
                kind = nextKind;
                const side = material.shadowSide ?? shadowSides[material.side];
                const map = Reflect.get(material, 'map') ?? null;
                const key = `${kind}:${side}:${map !== null}`;
                if (standIns.has(key)) continue;
                const standIn = new MeshDepthMaterial({ map, side });
                standIns.set(key, standIn);
                draws.push(
                    Object.create(object, { material: { value: standIn } }),
                );
            }
            if (!draws.length) return;
            renderer.setRenderTarget(target);
            try {
                linkObjectPrograms(renderer, draws, camera, lights);
            } finally {
                renderer.setRenderTarget(null);
            }
        },
        dispose() {
            for (const material of standIns.values()) material.dispose();
            standIns.clear();
            target.dispose();
        },
    };
}
