// The visible garden owns the camera, shader variant and WebGL lifecycle.
// Selection controls only signal intent, without activating focused detail.
const handlers = new WeakMap<object, () => void>();

export function registerPlantShaderIntent(
    renderer: object,
    prepare: () => void,
) {
    handlers.set(renderer, prepare);
    return () => {
        if (handlers.get(renderer) === prepare) handlers.delete(renderer);
    };
}

export function preparePlantShadersForTap(renderer: object) {
    handlers.get(renderer)?.();
}
