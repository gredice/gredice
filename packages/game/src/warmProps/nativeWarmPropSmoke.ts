import { attribute, uv, varying, vec3, vec4 } from 'three/tsl';
import { MeshBasicNodeMaterial } from 'three/webgpu';

export function createNativeWarmPropSmoke(color: number[]) {
    const material = new MeshBasicNodeMaterial({
        transparent: true,
        depthWrite: false,
        depthTest: true,
        toneMapped: false,
        fog: false,
    });
    const distance = uv().mul(2).sub(1).length();
    const opacity = distance
        .smoothstep(0.1, 1)
        .oneMinus()
        .mul(varying(attribute('smokeOpacity', 'float')));
    material.colorNode = vec4(vec3(...color), opacity);
    material.alphaTest = 0.002;
    return material;
}
