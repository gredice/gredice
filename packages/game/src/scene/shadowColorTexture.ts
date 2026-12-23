import { type DirectionalLight, RedFormat, RGBAFormat } from 'three';

/**
 * Three gives a shadow map an RGBA colour texture beside the depth texture that
 * lit materials read. Nothing reads the colour, so one channel is enough: 16 MB
 * instead of 64 at 4096 x 4096.
 *
 * The map is changed as Three hands it over, before its first use. A map made
 * here would have to repeat Three's settings, and would be read too early: the
 * garden's first frames are drawn before any shadow pass.
 */
export function shrinkShadowColorTexture(shadow: DirectionalLight['shadow']) {
    let { map } = shadow;
    Object.defineProperty(shadow, 'map', {
        configurable: true,
        enumerable: true,
        get: () => map,
        set(next: typeof map) {
            if (next?.texture.format === RGBAFormat) {
                next.texture.format = RedFormat;
            }
            map = next;
        },
    });
}
