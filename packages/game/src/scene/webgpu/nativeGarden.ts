import type * as NativeGardenModules from './nativeGardenModules';

let modules: typeof NativeGardenModules | undefined;

/**
 * Loads what only the native WebGPU canvas draws with: the garden's node
 * materials and, with them, Three's WebGPU build. Almost every player gets
 * the WebGL canvas, so nothing it loads may import those modules itself.
 */
export async function loadNativeGarden() {
    modules ??= await import('./nativeGardenModules');
    return modules;
}

/**
 * The native modules, for code that has checked it runs under a native
 * WebGPU renderer. `Scene` loads them before it mounts anything there.
 */
export function nativeGarden() {
    if (!modules) {
        throw new Error('The native garden modules are not loaded yet.');
    }
    return modules;
}
