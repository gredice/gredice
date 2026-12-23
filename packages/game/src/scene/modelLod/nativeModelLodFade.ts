import { type Material, MeshBasicMaterial, MeshStandardMaterial } from 'three';
import { screenCoordinate, screenSize, uniform, vec2 } from 'three/tsl';
import {
    ConvertNode,
    MeshBasicNodeMaterial,
    MeshStandardNodeMaterial,
    NodeMaterial,
} from 'three/webgpu';

export function createNativeModelLodFade(
    source: Material,
    incoming: boolean,
    progress: { value: number },
) {
    const material =
        source instanceof NodeMaterial
            ? source.clone()
            : source instanceof MeshStandardMaterial
              ? new MeshStandardNodeMaterial()
              : new MeshBasicNodeMaterial();
    if (source instanceof MeshStandardMaterial) {
        MeshStandardMaterial.prototype.copy.call(material, source);
    } else if (source instanceof MeshBasicMaterial) {
        MeshBasicMaterial.prototype.copy.call(material, source);
    }
    const threshold = uniform(progress.value).onRenderUpdate(
        () => progress.value,
    );
    const pixel = vec2(
        screenCoordinate.x,
        screenSize.y.sub(screenCoordinate.y),
    ).floor();
    const noise = pixel
        .dot(vec2(0.06711056, 0.00583715))
        .fract()
        .mul(52.9829189)
        .fract();
    const keep = incoming
        ? noise.lessThan(threshold)
        : noise.greaterThanEqual(threshold);
    material.maskNode = material.maskNode
        ? new ConvertNode<'bool'>(material.maskNode, 'bool').and(keep)
        : keep;
    return material;
}
