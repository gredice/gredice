import { ShaderChunk } from 'three';

/**
 * The patches that lit standard materials share through three.js's
 * `lights_fragment_end` chunk, in the one order they always run: the surface
 * gradient (with its shade veil) first, then the sky rim.
 *
 * The order changes the pixels: the gradient scales the indirect light, so
 * it would also scale a rim added before it. Each patch is installed when
 * the module that needs it loads, and module load order depends on how the
 * bundler splits chunks (a component-test build holding the whole suite
 * loads `Scene.tsx` before `Environment.tsx`, the app the other way round).
 * So every install rebuilds the chunk in this order, whichever comes first.
 */
const litSurfacePatchOrder = ['surface-gradient', 'sky-rim'] as const;

export type LitSurfacePatch = (typeof litSurfacePatchOrder)[number];

/** The line each patch starts with, so it can be found in the chunk again. */
export function getLitSurfacePatchMarker(patch: LitSurfacePatch) {
    return `\n// gredice:${patch}\n`;
}

/**
 * Splits `lights_fragment_end` into three's own code and the patches
 * appended after it, so the chunk itself is the only state: a module that
 * loads again (hot reload) finds its patch already there.
 */
function splitLitSurfacePatches(chunk: string) {
    const found = litSurfacePatchOrder
        .map((patch) => ({
            patch,
            start: chunk.indexOf(getLitSurfacePatchMarker(patch)),
        }))
        .filter(({ start }) => start >= 0)
        .sort((a, b) => a.start - b.start);
    const patches = new Map<LitSurfacePatch, string>();
    found.forEach(({ patch, start }, index) => {
        patches.set(patch, chunk.slice(start, found[index + 1]?.start));
    });
    return { base: chunk.slice(0, found[0]?.start), patches };
}

/**
 * Adds `glsl` (which must start with the patch's marker) to
 * `lights_fragment_end`, keeping every installed patch in the fixed order.
 * It edits a shared three.js shader chunk, so it must run before the first
 * material compiles. Installing a patch again does nothing.
 */
export function installLitSurfacePatch(patch: LitSurfacePatch, glsl: string) {
    if (!glsl.startsWith(getLitSurfacePatchMarker(patch))) {
        throw new Error(`The ${patch} patch must start with its marker.`);
    }
    const { base, patches } = splitLitSurfacePatches(
        ShaderChunk.lights_fragment_end,
    );
    if (patches.has(patch)) return;
    patches.set(patch, glsl);
    ShaderChunk.lights_fragment_end =
        base +
        litSurfacePatchOrder.map((name) => patches.get(name) ?? '').join('');
}
