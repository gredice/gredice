import {
    BatchedMesh,
    type Camera,
    Group,
    InstancedMesh,
    Mesh,
    MeshLambertMaterial,
    MeshStandardMaterial,
    type Scene,
    SkinnedMesh,
    type WebGLRenderer,
} from 'three';

type ShaderCandidate = {
    key: string;
    materialId: number;
    mesh: Mesh;
    terrain: boolean;
};

const startupWindowMs = 1_200;
const compileTimeoutMs = 300;
const variantsPerBatch = 4;
const baseTerrainMaterial = /^Material\.(?:Dirt|Grass|Sand|Snow)(?:\.|$)/;

function getShaderCandidate(mesh: Mesh): ShaderCandidate | null {
    if (mesh instanceof BatchedMesh || mesh instanceof SkinnedMesh) return null;
    const { geometry, material } = mesh;
    if (
        !(
            material instanceof MeshStandardMaterial ||
            material instanceof MeshLambertMaterial
        ) ||
        !material.visible ||
        material.transparent ||
        Object.keys(geometry.morphAttributes).length > 0
    ) {
        return null;
    }

    const instanceMode =
        mesh instanceof InstancedMesh
            ? `instances:${Boolean(mesh.instanceColor)}:${Boolean(mesh.morphTexture)}`
            : 'mesh';
    const { color, tangent, normal } = geometry.attributes;
    return {
        key: [
            material.id,
            material.version,
            instanceMode,
            Boolean(tangent),
            Boolean(normal),
            material.vertexColors ? color?.itemSize : 0,
        ].join('/'),
        materialId: material.id,
        mesh,
        terrain: baseTerrainMaterial.test(material.name),
    };
}

/** Warm the exact draw objects on their renderer. Borrow their geometry and
 * materials only for Three's synchronous compile traversal. */
export function createGardenStartupShaderPrewarm({
    compile,
    requestRender,
    scene,
    shadowMap,
}: {
    compile: (batch: Group, camera: Camera, scene: Scene) => Promise<unknown>;
    requestRender: () => void;
    scene: Scene;
    shadowMap: Pick<
        WebGLRenderer['shadowMap'],
        'autoUpdate' | 'enabled' | 'needsUpdate'
    >;
}) {
    let firstFrameAt: number | undefined;
    let active = true;
    let batchTimeout: ReturnType<typeof setTimeout> | undefined;
    const ready = new Set<string>();

    function stop() {
        active = false;
        clearTimeout(batchTimeout);
        batchTimeout = undefined;
        ready.clear();
    }

    function prepareFrame(camera: Camera, now: number) {
        if (!active) return null;
        if (
            firstFrameAt !== undefined &&
            now - firstFrameAt >= startupWindowMs
        ) {
            stop();
            return null;
        }

        const pending: ShaderCandidate[] = [];
        scene.traverseVisible((object) => {
            if (!(object instanceof Mesh) || !object.layers.test(camera.layers))
                return;
            const candidate = getShaderCandidate(object);
            if (candidate && !ready.has(candidate.key)) pending.push(candidate);
        });

        if (firstFrameAt === undefined) {
            firstFrameAt = now;
            // Keep the first presentation on its normal path. Only stage
            // variants that arrive after the initial scene has drawn.
            for (const { key } of pending) ready.add(key);
            return null;
        }
        if (!pending.length) return null;

        if (batchTimeout === undefined) {
            const batch = new Group();
            const keys = new Set<string>();
            const materialIds = new Set<number>();
            // The target scene contributes the live lights. The batch visits
            // only the selected meshes so nested objects cannot add shaders
            // or duplicate a light already gathered from the target.
            batch.traverse = (visit) => batch.children.forEach(visit);
            batch.traverseVisible = () => {};
            // Prefer the ground while preserving scene order within each group.
            for (const { key, materialId, mesh } of pending.sort(
                (left, right) => Number(right.terrain) - Number(left.terrain),
            )) {
                // compileAsync polls currentProgram on each material. Give
                // one material only one variant so it cannot hide another.
                if (materialIds.has(materialId)) continue;
                keys.add(key);
                materialIds.add(materialId);
                // Borrow a traversal view without reparenting a live object.
                batch.children.push(mesh);
                if (keys.size === variantsPerBatch) break;
            }

            // A hung compiler must release the visibility gate even in an
            // otherwise idle garden with no queued frame.
            batchTimeout = setTimeout(() => {
                stop();
                requestRender();
            }, compileTimeoutMs);
            try {
                void compile(batch, camera, scene).then(
                    () => {
                        if (!active) return;
                        clearTimeout(batchTimeout);
                        batchTimeout = undefined;
                        for (const key of keys) ready.add(key);
                        requestRender();
                    },
                    () => {
                        if (!active) return;
                        stop();
                        requestRender();
                    },
                );
            } catch {
                stop();
                return null;
            } finally {
                batch.children.length = 0;
            }
        }

        // Restrict masks to the synchronous live pass so raycasts, capture
        // passes and subsequent scene work always see the committed objects.
        return () => {
            // Three also tests the main camera's layer mask in the shadow
            // pass. Keep the controller's one-shot refresh pending until it
            // can render every staged caster.
            const deferShadowRefresh =
                shadowMap.enabled &&
                !shadowMap.autoUpdate &&
                shadowMap.needsUpdate &&
                pending.some(({ mesh }) => mesh.castShadow);
            if (deferShadowRefresh) shadowMap.needsUpdate = false;
            const masks = pending.map(({ mesh }) => {
                const mask = mesh.layers.mask;
                mesh.layers.mask = 0;
                return mask;
            });
            return () => {
                for (const [index, { mesh }] of pending.entries())
                    mesh.layers.mask = masks[index] ?? mesh.layers.mask;
                if (deferShadowRefresh) shadowMap.needsUpdate = true;
            };
        };
    }

    return { prepareFrame, stop };
}
