import { Mesh, type Object3D } from 'three';
import { keepAuthoredModelDetail } from '../../scene/modelLod/modelLod';

const noRaycast = () => {};

/**
 * One visitor's copy of `Hedgehog.glb`: it receives shadows, casts none (the
 * actor grounding shadow stands in) and is never picked. The rig has one
 * material, so the eyes, glints, nose, blush and ear linings are vertex
 * colours in the head primitive, and derived LOD tiers would sink them under
 * the head. The hedgehog keeps its authored geometry at every distance.
 */
export function cloneHedgehogModel(source: Object3D) {
    keepAuthoredModelDetail(source);
    const root = source.clone(true);
    root.traverse((node) => {
        if (node instanceof Mesh) {
            node.castShadow = false;
            node.receiveShadow = true;
            node.raycast = noRaycast;
        }
    });
    return root;
}
