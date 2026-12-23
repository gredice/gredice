import { MeshStandardMaterial } from 'three';
import { MeshStandardNodeMaterial } from 'three/webgpu';

/** A node material with everything a stock standard material sets. */
export function createNativeStandardMaterial(source: MeshStandardMaterial) {
    const material = new MeshStandardNodeMaterial();
    MeshStandardMaterial.prototype.copy.call(material, source);
    return material;
}
