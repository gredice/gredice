import { useThree } from '@react-three/fiber';
import { useInsertionEffect, useMemo } from 'react';
import {
    BatchedMesh,
    type BufferGeometry,
    type Camera,
    DoubleSide,
    Group,
    InstancedMesh,
    type Material,
    Mesh,
    type Object3D,
    type Scene,
    type WebGLRenderer,
} from 'three';
import { isWebGpuRenderer, type SceneRenderer } from './sceneRenderer';
import { useSceneFrameJob } from './useSceneFrameJob';

/** Above this many live programs, Three's own counts decide again. */
const maximumRetainedPrograms = 256;

// Three numbers every new stage of a custom shader. Once its last material is
// gone the same source gets another key, so nothing can reuse the old program.
const customStageKey = /^\d/;

/**
 * Three deletes a linked program with the last material that uses it. The next
 * detail fade or bed close-up would then link the same source again on the main
 * thread. Hold one reference per program instead.
 */
export function createProgramRetention(
    renderer: Pick<WebGLRenderer, 'info'>,
    limit = maximumRetainedPrograms,
) {
    let newest = -1;
    const retained = new WeakSet<object>();

    return {
        /** A restored context has new programs, with higher ids. */
        retain() {
            const programs = renderer.info.programs ?? [];
            let seen = newest;
            for (const program of programs) {
                if (program.id <= newest) continue;
                seen = Math.max(seen, program.id);
                if (
                    programs.length > limit ||
                    customStageKey.test(program.cacheKey)
                )
                    continue;
                program.usedTimes++;
                retained.add(program);
            }
            newest = seen;
        },
        /**
         * Let the scene's own disposal free the programs it still uses. The
         * rest go with the context.
         */
        release() {
            newest = -1;
            for (const program of renderer.info.programs ?? []) {
                if (retained.delete(program) && program.usedTimes > 1)
                    program.usedTimes--;
            }
        },
    };
}

/** Mount before the owners that dispose materials when the scene closes. */
export function RendererProgramRetention() {
    const renderer = useThree<SceneRenderer>((state) => state.renderer);
    const retention = useMemo(
        () =>
            isWebGpuRenderer(renderer)
                ? null
                : createProgramRetention(renderer),
        [renderer],
    );
    // Unlike the other effects, this one does not clean up when Next.js hides
    // the page. Its materials close then, and return with it on Back.
    useInsertionEffect(() => () => retention?.release(), [retention]);
    useSceneFrameJob(() => retention?.retain(), { phase: 'finish' });
    return null;
}

/** One material needs its own program for each kind of mesh it draws. */
export function getMeshKind(object: Object3D) {
    if (object instanceof InstancedMesh)
        return `instances:${object.instanceColor !== null}:${object.morphTexture !== null}`;
    if (object instanceof BatchedMesh)
        // Three keeps the texture of a batch's colours private.
        return `batch:${Reflect.get(object, '_colorsTexture') !== null}`;
    return object.type;
}

/** Three draws such a material twice, its back before its front. */
export function isTwoPass(material: Material) {
    return (
        material.transparent &&
        material.side === DoubleSide &&
        !material.forceSinglePass
    );
}

/**
 * Three links both passes by changing the side of the live material, and
 * leaves it changed when a link throws.
 */
export function restoreBothSides(materials: Iterable<Material>) {
    for (const material of materials) {
        if (material.side === DoubleSide) continue;
        material.side = DoubleSide;
        material.needsUpdate = true;
    }
}

/**
 * Borrows objects for one of Three's compile calls: it visits only these,
 * without reparenting them or walking their children. The target scene
 * supplies the lights.
 */
export function createLinkView(objects: readonly Object3D[]) {
    const view = new Group();
    view.traverse = (visit) => {
        for (const object of objects) visit(object);
    };
    view.traverseVisible = () => {};
    return view;
}

/** Start linking the programs these objects draw with, all at once. */
export function linkObjectPrograms(
    renderer: WebGLRenderer,
    objects: readonly Object3D[],
    camera: Camera,
    scene: Scene,
) {
    if (renderer.getContext().isContextLost()) return;
    renderer.compile(createLinkView(objects), camera, scene);
}

/** A two-pass material has one program for each side. */
export function getMaterialPrograms(
    renderer: Pick<WebGLRenderer, 'properties'>,
    material: Material,
): { getUniforms: () => unknown; isReady?: () => boolean }[] {
    const properties: unknown = renderer.properties.get(material);
    return typeof properties === 'object' &&
        properties !== null &&
        'programs' in properties &&
        properties.programs instanceof Map
        ? [...properties.programs.values()]
        : [];
}

/**
 * Three asks the driver about a program at its first draw, and the answer
 * waits for every draw before it. Ask as soon as the program is linked.
 */
function readMaterialPrograms(
    renderer: Pick<WebGLRenderer, 'properties'>,
    material: Material,
) {
    for (const program of getMaterialPrograms(renderer, material))
        program.getUniforms();
}

/** After `compileAsync`. */
export function readObjectPrograms(
    renderer: Pick<WebGLRenderer, 'properties'>,
    root: Object3D,
) {
    root.traverse((object) => {
        if (!(object instanceof Mesh)) return;
        for (const material of [object.material].flat())
            readMaterialPrograms(renderer, material);
    });
}

/** Drawing with a program the driver still links would stop the main thread. */
export function isMaterialLinked(
    renderer: Pick<WebGLRenderer, 'properties'>,
    material: Material,
) {
    const linked = getMaterialPrograms(renderer, material).every(
        (program) => program.isReady?.() !== false,
    );
    if (linked) readMaterialPrograms(renderer, material);
    return linked;
}

/**
 * For programs linked ahead that the player's own action draws first: read
 * them once the driver is done, up to five seconds from now.
 */
export function readMaterialsOnceLinked(
    renderer: WebGLRenderer,
    materials: readonly Material[],
    attempts = 50,
) {
    // Without this extension the first question waits for the links.
    if (!renderer.extensions.has('KHR_parallel_shader_compile')) return;
    const unread = materials.filter(
        (material) => !isMaterialLinked(renderer, material),
    );
    if (unread.length > 0 && attempts > 0)
        setTimeout(
            readMaterialsOnceLinked,
            100,
            renderer,
            unread,
            attempts - 1,
        );
}

/**
 * Links meshes that are first drawn later on. True once their programs are
 * ready, so call it until then and draw without them meanwhile.
 */
export function linkMeshesAhead(
    renderer: WebGLRenderer,
    meshes: readonly Mesh<BufferGeometry, Material>[],
    camera: Camera,
    scene: Scene,
) {
    // A restored context starts without programs.
    if (
        meshes.some(
            ({ material }) => !getMaterialPrograms(renderer, material).length,
        )
    )
        linkObjectPrograms(renderer, meshes, camera, scene);
    return meshes.every(({ material }) => isMaterialLinked(renderer, material));
}
