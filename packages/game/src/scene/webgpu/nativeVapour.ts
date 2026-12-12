import { Color, type IUniform, SRGBColorSpace } from 'three';
import {
    attribute,
    Fn,
    instanceColor,
    uniform,
    uv,
    vec3,
    viewportTexture,
} from 'three/tsl';
import { MeshBasicNodeMaterial } from 'three/webgpu';

import { displayBlend } from './nativeDisplayBlend';

// Both batches sample the same backdrop once per render target and frame.
const backdrop = viewportTexture();

function vapourMaterial() {
    return new MeshBasicNodeMaterial({
        transparent: true,
        depthWrite: false,
        fog: false,
        toneMapped: false,
    });
}

export function createNativeSteam() {
    const material = vapourMaterial();
    material.fragmentNode = Fn(() => {
        const radius = uv().sub(0.5).length().mul(2);
        const alpha = radius
            .smoothstep(0, 1)
            .oneMinus()
            .mul(attribute('steamOpacity', 'float'));
        alpha.lessThan(0.002).discard();
        return displayBlend(backdrop, vec3(0.94, 0.95, 0.92), alpha);
    })();
    return material;
}

export function createNativeColdBreath(uniforms: {
    strength: IUniform<number>;
}) {
    const material = vapourMaterial();
    // The original breath shader writes display RGB directly, unlike steam.
    const tint = new Color().setRGB(0.88, 0.94, 1, SRGBColorSpace);
    const strength = uniform(uniforms.strength.value).onRenderUpdate(
        () => uniforms.strength.value,
    );
    const soft = uv().sub(0.5).length().smoothstep(0.12, 0.5).oneMinus();
    material.fragmentNode = displayBlend(
        backdrop,
        uniform(tint),
        soft.mul(instanceColor.r).mul(strength),
    );
    return Object.assign(material, { uniforms });
}
