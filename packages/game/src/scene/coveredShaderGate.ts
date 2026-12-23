import {
    type Camera,
    Light,
    Line,
    type Material,
    Mesh,
    type Object3D,
    Points,
    type Scene,
    Sprite,
    type WebGLRenderer,
} from 'three';
import { GpuFramePacer } from './gpuFramePacer';
import { maskObjectsForDraw } from './maskObjectsForDraw';
import {
    getMaterialPrograms,
    getMeshKind,
    isMaterialLinked,
    isTwoPass,
    linkObjectPrograms,
    restoreBothSides,
} from './rendererPrograms';
import { createShadowPrograms } from './shadowPrograms';

/** A driver that needs longer gets the ordinary draw, which waits for it. */
export const maximumCoveredWaitMs = 4_000;

type Drawable = Line | Mesh | Points | Sprite;

function isDrawable(object: Object3D): object is Drawable {
    return (
        object instanceof Mesh ||
        object instanceof Points ||
        object instanceof Line ||
        object instanceof Sprite
    );
}

function drawnMaterials({ material }: Drawable) {
    return (Array.isArray(material) ? material : [material]).filter(
        ({ visible }) => visible,
    );
}

function listCasters(object: Drawable) {
    return object.castShadow
        ? drawnMaterials(object).map((material) => ({ material, object }))
        : [];
}

/** What picks a program besides the material, the lights and the fog. */
function objectVariant(object: Drawable) {
    const { attributes, morphAttributes } = object.geometry;
    return [
        getMeshKind(object),
        attributes.normal !== undefined,
        attributes.tangent !== undefined,
        attributes.color?.itemSize,
        ...Object.entries(morphAttributes).map(
            ([name, targets]) => `${name}:${targets?.length}`,
        ),
    ].join();
}

/**
 * While the loading cover is up, start every shader link the scene needs
 * together and keep an object out of the draw until the driver has linked its
 * programs. The reveal waits for these objects, so it never shows a hole.
 *
 * The first draw with a program makes the browser's GPU process build a
 * pipeline. Until it has caught up, any question to it stops the main thread.
 * So read new programs before the draw, and neither read more nor reveal the
 * garden until their first draws are finished.
 */
export function createCoveredShaderGate({
    isCovered,
    renderer,
    requestRender,
    scene,
}: {
    isCovered: () => boolean;
    renderer: WebGLRenderer;
    requestRender: () => void;
    scene: Scene;
}) {
    const started = new Set<string>();
    const linking = new Set<Material>();
    // The last garden on this canvas has drawn with the programs it left.
    const drawn = new WeakSet<object>(renderer.info.programs ?? []);
    const firstDraws = new GpuFramePacer();
    const shadowPrograms = createShadowPrograms(renderer, scene);
    let sceneVariant = '';
    let deadline = 0;
    let active = true;

    function stop() {
        active = false;
        started.clear();
        linking.clear();
        firstDraws.release();
        shadowPrograms.dispose();
    }

    function link(
        unlinked: readonly Drawable[],
        drawables: readonly Drawable[],
        camera: Camera,
    ) {
        const twoPass = unlinked.flatMap(drawnMaterials).filter(isTwoPass);
        try {
            linkObjectPrograms(renderer, unlinked, camera, scene);
            if (renderer.shadowMap.enabled)
                shadowPrograms.link(drawables.flatMap(listCasters), camera);
        } catch {
            restoreBothSides(twoPass);
            stop();
        }
    }

    function recordFirstDraws() {
        const context = renderer.getContext();
        firstDraws.recordFrame('fenceSync' in context ? context : null);
    }

    function prepareFrame(camera: Camera, now: number) {
        if (!active) return null;
        if (!isCovered()) {
            stop();
            return null;
        }
        const drawables: Drawable[] = [];
        const lights: string[] = [];
        scene.traverseVisible((object) => {
            if (!object.layers.test(camera.layers)) return;
            if (object instanceof Light)
                lights.push(`${object.type}:${object.castShadow}`);
            else if (isDrawable(object)) drawables.push(object);
        });
        const nextSceneVariant = [
            ...lights,
            scene.fog ? ('isFogExp2' in scene.fog ? 'exp2' : 'linear') : 'none',
            scene.environment?.uuid,
        ].join();
        if (sceneVariant !== nextSceneVariant) {
            sceneVariant = nextSceneVariant;
            started.clear();
        }

        const unlinked = drawables.filter((object) => {
            let variant: string | undefined;
            return drawnMaterials(object).filter((material) => {
                variant ??= objectVariant(object);
                // Three gives a two-pass material a new version on every draw.
                const version = isTwoPass(material)
                    ? material.customProgramCacheKey()
                    : material.version;
                const key = `${material.id}:${version}:${variant}`;
                if (started.has(key)) return false;
                started.add(key);
                linking.add(material);
                return true;
            }).length;
        });
        if (unlinked.length) {
            deadline = now + maximumCoveredWaitMs;
            link(unlinked, drawables, camera);
        }

        const drawing = firstDraws.isGpuBusy();
        // This also reads the programs of the linked ones.
        const linked = drawing
            ? []
            : [...linking].filter((material) =>
                  isMaterialLinked(renderer, material),
              );
        const newPrograms = linked
            .flatMap((material) => getMaterialPrograms(renderer, material))
            .filter((program) => !drawn.has(program));
        for (const material of linked) linking.delete(material);
        for (const program of newPrograms) drawn.add(program);

        const pending = drawables.filter((object) =>
            drawnMaterials(object).some((material) => linking.has(material)),
        );
        if (!pending.length && !newPrograms.length && !drawing) return null;
        if (newPrograms.length) deadline = now + maximumCoveredWaitMs;
        else if (now >= deadline) {
            stop();
            return null;
        }
        requestRender();
        return () => {
            // Nobody sees this frame. Without new programs it has no work.
            const restore = maskObjectsForDraw(
                newPrograms.length ? pending : drawables,
                renderer.shadowMap,
            );
            return () => {
                restore();
                if (newPrograms.length) recordFirstDraws();
            };
        };
    }

    return { prepareFrame, stop };
}
