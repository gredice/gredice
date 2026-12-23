import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
    type AnyPixelFormat,
    DirectionalLight,
    OrthographicCamera,
    RedFormat,
    RGBAFormat,
    RGFormat,
    Scene,
    WebGLRenderTarget,
} from 'three';
import { WebGLLights } from 'three/src/renderers/webgl/WebGLLights.js';
import { WebGLShadowMap } from 'three/src/renderers/webgl/WebGLShadowMap.js';
import { shrinkShadowColorTexture } from './shadowColorTexture';

/** Runs Three's own shadow pass and returns the colour format it draws with. */
function drawShadowMap(light: DirectionalLight) {
    let format: AnyPixelFormat | undefined;
    const ignore = () => {};
    const renderer = Object.assign(Object.create(null), {
        clear: ignore,
        getActiveCubeFace: () => 0,
        getActiveMipmapLevel: () => 0,
        getRenderTarget: () => null,
        setRenderTarget: (target: WebGLRenderTarget | null) => {
            format ??= target?.texture.format;
        },
        state: {
            buffers: {
                color: { setClear: ignore },
                depth: { getReversed: () => false, setTest: ignore },
            },
            setBlending: ignore,
            setScissorTest: ignore,
            viewport: ignore,
        },
    });
    const shadowMap = new WebGLShadowMap(
        renderer,
        Object.create(null),
        Object.assign(Object.create(null), { maxTextureSize: 4096 }),
    );
    shadowMap.enabled = true;
    shadowMap.render([light], new Scene(), new OrthographicCamera());
    return format;
}

describe('shadow colour texture', () => {
    it('has one channel before Three first draws the shadow map', () => {
        const light = new DirectionalLight();
        // Once Three stops making this texture RGBA, the helper can go.
        assert.equal(drawShadowMap(light), RGBAFormat);

        const smallerLight = new DirectionalLight();
        shrinkShadowColorTexture(smallerLight.shadow);
        assert.equal(drawShadowMap(smallerLight), RedFormat);
    });

    it('is not what lit materials read', () => {
        const light = new DirectionalLight();
        light.castShadow = true;
        shrinkShadowColorTexture(light.shadow);
        drawShadowMap(light);

        const lights = new WebGLLights(Object.create(null));
        lights.setup([light]);

        const depthTexture = light.shadow.map?.depthTexture;
        assert.ok(depthTexture);
        assert.equal(lights.state.directionalShadowMap[0], depthTexture);
    });

    it('is freed with the light', () => {
        const light = new DirectionalLight();
        shrinkShadowColorTexture(light.shadow);
        drawShadowMap(light);
        let freed = false;
        light.shadow.map?.addEventListener('dispose', () => {
            freed = true;
        });

        light.dispose();

        assert.equal(freed, true);
    });

    it('keeps a colour texture that holds the shadow itself', () => {
        const light = new DirectionalLight();
        shrinkShadowColorTexture(light.shadow);

        light.shadow.map = new WebGLRenderTarget(1, 1, { format: RGFormat });

        assert.equal(light.shadow.map.texture.format, RGFormat);
    });
});
