import {
    BatchedMesh,
    type Camera,
    type Group,
    type Material,
    Mesh,
    MeshLambertMaterial,
    MeshStandardMaterial,
    type Scene,
    type WebGLRenderer,
} from 'three';
import { maskObjectsForDraw } from './maskObjectsForDraw';
import {
    createLinkView,
    getMeshKind,
    isTwoPass,
    restoreBothSides,
} from './rendererPrograms';

type ShaderCandidate = {
    key: string;
    materialId: number;
    mesh: Mesh;
    terrain: boolean;
    twoPassMaterial: Material | null;
};

const compileTimeoutMs = 300;
const initialProgramLimit = 16;
const baseTerrainMaterial = /^Material\.(?:Dirt|Grass|Sand|Snow)(?:[.:]|$)/;

function getShaderCandidate(
    mesh: Mesh,
    firstFrame: boolean,
): ShaderCandidate | null {
    if (mesh instanceof BatchedMesh) return null;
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

    const twoPass = isTwoPass(material);
    if (material.transparent && !(firstFrame && twoPass)) return null;

    const { color, tangent, normal } = geometry.attributes;
    return {
        key: [
            material.id,
            material.version,
            getMeshKind(mesh),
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

/**
 * Warm the exact draw objects of a scene without a loading cover. Borrow their
 * geometry and materials only for Three's synchronous compile traversal.
 */
export function createGardenStartupShaderPrewarm({
    compile,
    linkPrograms,
    requestRender,
    scene,
    shadowMap,
    startupWindowMs = 1_200,
    variantsPerBatch = 4,
}: {
    startupWindowMs?: number;
    variantsPerBatch?: number;
    compile: (batch: Group, camera: Camera, scene: Scene) => Promise<unknown>;
    linkPrograms: (batch: Group, camera: Camera, scene: Scene) => void;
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
            const batch: Mesh[] = [];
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
                    batch.push(mesh);
                    remainingPrograms -= programCount;
                }
            }
            // Start the links together before the first draw reflects each
            // program. Render the first frame in full without a readiness gate.
            if (batch.length) {
                try {
                    linkPrograms(createLinkView(batch), camera, scene);
                } catch {
                    restoreBothSides(twoPassMaterials);
                    stop();
                }
            }
            return null;
        }
        if (!pending.length) return null;

        if (batchTimeout === undefined) {
            const batch: Mesh[] = [];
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
                batch.push(mesh);
                if (keys.size === variantsPerBatch) break;
            }

            // A hung compiler must release the visibility gate even in an
            // otherwise idle garden with no queued frame.
            batchTimeout = setTimeout(() => {
                stop();
                requestRender();
            }, compileTimeoutMs);
            try {
                void compile(createLinkView(batch), camera, scene).then(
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
            }
        }

        return () =>
            maskObjectsForDraw(
                pending.map(({ mesh }) => mesh),
                shadowMap,
            );
    }

    return { prepareFrame, stop };
}
