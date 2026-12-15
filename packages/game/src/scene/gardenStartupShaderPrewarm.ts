import {
    BatchedMesh,
    type Camera,
    DoubleSide,
    Group,
    InstancedMesh,
    type Material,
    Mesh,
    MeshLambertMaterial,
    MeshStandardMaterial,
    type Object3D,
    type Scene,
    SkinnedMesh,
    type WebGLRenderer,
} from 'three';

type ShaderCandidate = {
    key: string;
    materialId: number;
    mesh: Mesh;
    terrain: boolean;
    twoPassMaterial: Material | null;
};

const compileTimeoutMs = 300;
const initialProgramLimit = 16;
const confirmationProgramLimit = 8;
const baseTerrainMaterial = /^Material\.(?:Dirt|Grass|Sand|Snow)(?:[.:]|$)/;
const terrainLinks = new WeakMap<Scene, (mesh: Mesh) => void>();

export function registerGardenTerrainShaderLinks(
    scene: Scene,
    queue: (mesh: Mesh) => void,
) {
    terrainLinks.set(scene, queue);
    return () => {
        if (terrainLinks.get(scene) === queue) terrainLinks.delete(scene);
    };
}

export function queueGardenTerrainShader(scene: Scene, mesh: Mesh) {
    terrainLinks.get(scene)?.(mesh);
}

function getShaderCandidate(
    mesh: Mesh,
    firstFrame: boolean,
): ShaderCandidate | null {
    if (mesh instanceof BatchedMesh || mesh instanceof SkinnedMesh) return null;
    const { geometry, material } = mesh;
    if (
        !(
            material instanceof MeshStandardMaterial ||
            material instanceof MeshLambertMaterial
        ) ||
        !material.visible ||
        Object.keys(geometry.morphAttributes).length > 0
    ) {
        return null;
    }

    const twoPass =
        material.transparent &&
        material.side === DoubleSide &&
        !material.forceSinglePass;
    if (material.transparent && !(firstFrame && twoPass)) return null;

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
        twoPassMaterial: twoPass ? material : null,
    };
}

function createCompileView() {
    const batch = new Group();
    // The target scene supplies the lights. Visit only the borrowed meshes
    // without reparenting them or walking their children.
    batch.traverse = (visit) => batch.children.forEach(visit);
    batch.traverseVisible = () => {};
    return batch;
}

/** Warm the exact draw objects on their renderer. Borrow their geometry and
 * materials only for Three's synchronous compile traversal. */
export function createGardenStartupShaderPrewarm({
    compile,
    linkPrograms,
    requestRender,
    scene,
    shadowMap,
    terrainCamera,
    startupWindowMs = 1_200,
    variantsPerBatch = 4,
}: {
    startupWindowMs?: number;
    variantsPerBatch?: number;
    compile: (batch: Group, camera: Camera, scene: Scene) => Promise<unknown>;
    linkPrograms: (batch: Group, camera: Camera, scene: Scene) => void;
    requestRender: () => void;
    scene: Scene;
    terrainCamera?: () => Camera | null;
    shadowMap: Pick<
        WebGLRenderer['shadowMap'],
        'autoUpdate' | 'enabled' | 'needsUpdate'
    >;
}) {
    let firstFrameAt: number | undefined;
    let active = true;
    let batchTimeout: ReturnType<typeof setTimeout> | undefined;
    let compilingMaterials: ReadonlySet<number> | undefined;
    let linkedConfirmationPrograms = false;
    const ready = new Set<string>();
    const terrainKeys = new Set<string>();
    const terrainMeshes = new Set<Mesh>();
    let terrainActive = true;

    function finishStaging() {
        active = false;
        clearTimeout(batchTimeout);
        batchTimeout = undefined;
    }

    function stop() {
        finishStaging();
        terrainActive = false;
        terrainMeshes.clear();
        terrainKeys.clear();
        ready.clear();
    }

    function linkMountedTerrain() {
        const camera = terrainActive && terrainCamera?.();
        if (!camera) {
            terrainMeshes.clear();
            return;
        }
        const batch = createCompileView();
        for (const mesh of terrainMeshes) {
            let ancestor: Object3D | null = mesh;
            while (ancestor && ancestor !== scene && ancestor.visible)
                ancestor = ancestor.parent;
            if (ancestor !== scene || !mesh.layers.test(camera.layers))
                continue;
            const candidate = getShaderCandidate(mesh, false);
            if (
                !candidate?.terrain ||
                ready.has(candidate.key) ||
                terrainKeys.has(candidate.key) ||
                compilingMaterials?.has(candidate.materialId)
            )
                continue;
            terrainKeys.add(candidate.key);
            batch.children.push(mesh);
            if (terrainKeys.size === confirmationProgramLimit) {
                terrainActive = false;
                break;
            }
        }
        terrainMeshes.clear();
        if (!batch.children.length) return;
        try {
            linkPrograms(batch, camera, scene);
        } catch {
            stop();
        } finally {
            batch.children.length = 0;
        }
    }

    function queueTerrainMesh(mesh: Mesh, now = performance.now()) {
        // The ordinary prewarm path owns all draws inside its staging window.
        if (
            active &&
            (firstFrameAt === undefined || now - firstFrameAt < startupWindowMs)
        )
            return;
        if (!terrainActive || !terrainCamera?.()) return;
        if (!terrainMeshes.size) queueMicrotask(linkMountedTerrain);
        terrainMeshes.add(mesh);
    }

    function prepareFrame(
        camera: Camera,
        now: number,
        confirmationAssetsReady = false,
    ) {
        if (!active) return null;
        if (
            firstFrameAt !== undefined &&
            now - firstFrameAt >= startupWindowMs
        ) {
            finishStaging();
            return null;
        }

        const firstFrame = firstFrameAt === undefined;
        const pending: ShaderCandidate[] = [];
        scene.traverseVisible((object) => {
            if (!(object instanceof Mesh) || !object.layers.test(camera.layers))
                return;
            const candidate = getShaderCandidate(object, firstFrame);
            if (candidate && !ready.has(candidate.key)) pending.push(candidate);
        });

        if (firstFrame) {
            firstFrameAt = now;
            const batch = createCompileView();
            const selected = new Set<string>();
            const twoPassMaterials = new Set<Material>();
            let remainingPrograms = initialProgramLimit;
            // Transparent materials that need a back and front pass can
            // enqueue both links here, without changing their blend order.
            for (const { key, mesh, twoPassMaterial } of pending.sort(
                (left, right) =>
                    Number(Boolean(right.twoPassMaterial)) -
                    Number(Boolean(left.twoPassMaterial)),
            )) {
                if (!twoPassMaterial) ready.add(key);
                const programCount = twoPassMaterial ? 2 : 1;
                if (programCount <= remainingPrograms && !selected.has(key)) {
                    selected.add(key);
                    if (twoPassMaterial) twoPassMaterials.add(twoPassMaterial);
                    batch.children.push(mesh);
                    remainingPrograms -= programCount;
                }
            }
            // Start the links together before the first draw reflects each
            // program. Render the first frame in full without a readiness gate.
            if (batch.children.length) {
                try {
                    linkPrograms(batch, camera, scene);
                } catch {
                    // Three changes the live material's side during compile.
                    // Restore both passes if a link callback threw.
                    for (const material of twoPassMaterials) {
                        if (material.side === DoubleSide) continue;
                        material.side = DoubleSide;
                        material.needsUpdate = true;
                    }
                    stop();
                } finally {
                    batch.children.length = 0;
                }
            }
            return null;
        }
        if (!pending.length) return null;

        if (confirmationAssetsReady && !linkedConfirmationPrograms) {
            const batch = createCompileView();
            const selected = new Set<string>();
            for (const { key, materialId, mesh } of pending) {
                // compileAsync is still polling the other batch's current
                // material programs. Leave those material slots alone.
                if (selected.has(key) || compilingMaterials?.has(materialId))
                    continue;
                selected.add(key);
                batch.children.push(mesh);
                if (selected.size === confirmationProgramLimit) break;
            }
            if (selected.size) {
                linkedConfirmationPrograms = true;
                try {
                    // Give late variants the existing covered frame and the
                    // following shadow pass to link before their first use.
                    // Confirmation still draws the whole scene on schedule.
                    linkPrograms(batch, camera, scene);
                } catch {
                    stop();
                    return null;
                } finally {
                    batch.children.length = 0;
                }
            }
        }

        if (batchTimeout === undefined) {
            const batch = createCompileView();
            const keys = new Set<string>();
            const materialIds = new Set<number>();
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
            compilingMaterials = materialIds;
            batchTimeout = setTimeout(() => {
                finishStaging();
                requestRender();
            }, compileTimeoutMs);
            try {
                void compile(batch, camera, scene).then(
                    () => {
                        compilingMaterials = undefined;
                        if (!active) return;
                        clearTimeout(batchTimeout);
                        batchTimeout = undefined;
                        for (const key of keys) ready.add(key);
                        requestRender();
                    },
                    () => {
                        compilingMaterials = undefined;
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

    return { prepareFrame, queueTerrainMesh, finishStaging, stop };
}
