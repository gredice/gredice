import type { Object3D, WebGLRenderer } from 'three';

/**
 * Leave objects out of one synchronous draw. Raycasts, capture passes and
 * later scene work always see the committed objects.
 */
export function maskObjectsForDraw(
    objects: readonly Object3D[],
    shadowMap: Pick<
        WebGLRenderer['shadowMap'],
        'autoUpdate' | 'enabled' | 'needsUpdate'
    >,
) {
    // Three also tests the main camera's layer mask in the shadow pass. Keep
    // the controller's one-shot refresh pending until it can render every
    // staged caster.
    const deferShadowRefresh =
        shadowMap.enabled &&
        !shadowMap.autoUpdate &&
        shadowMap.needsUpdate &&
        objects.some(({ castShadow }) => castShadow);
    if (deferShadowRefresh) shadowMap.needsUpdate = false;
    const masks = objects.map(({ layers }) => {
        const { mask } = layers;
        layers.mask = 0;
        return mask;
    });
    return () => {
        for (const [index, { layers }] of objects.entries())
            layers.mask = masks[index] ?? layers.mask;
        if (deferShadowRefresh) shadowMap.needsUpdate = true;
    };
}
