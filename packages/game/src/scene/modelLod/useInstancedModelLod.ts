import { useThree } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
    type BufferGeometry,
    InstancedMesh,
    type Material,
    type Scene,
    Sphere,
    Vector3,
} from 'three';
import type {
    MeshInstanceChunk,
    MeshInstanceLocalTransform,
    MeshInstanceScale,
} from '../../entities/chunkedMeshGeometry';
import type { EntityBlockInstance } from '../../entities/EntityInstancesBlock';
import { writeModelInstanceMatrices } from '../../entities/modelInstanceParts';
import { readReducedMotion } from '../../hooks/usePrefersReducedMotion';
import type { CameraFrame } from '../../spatial/cameraFrame';
import {
    getCloudShadowAttenuationMaterialUniforms,
    hasCloudShadowAttenuation,
    retainCloudShadowAttenuationMaterial,
} from '../cloudShadowAttenuation';
import {
    canGenerateModelLod,
    getModelLodGeometries,
    type ModelLodGeometries,
} from '../modelLodGeometries';
import { useSceneRenderRequest } from '../SceneTime';
import {
    collectPartLodSamples,
    type InstancedLodPresentation,
    partitionModelLodChunks,
    reconcileModelLodChunks,
} from './instanceLodPartition';
import {
    useModelDetailScales,
    useModelLodDebugMaterials,
    useModelLodScheduler,
} from './ModelLodProvider';
import {
    getModelLodRadius,
    getProceduralModelLod,
    type ModelLodLevel,
    modelDetailScaleFor,
    modelOverviewThreshold,
    projectedModelDiameter,
    selectModelLod,
} from './modelLod';
import {
    createModelLodFadeMaterial,
    modelLodFadeSeconds,
    supportsModelLodFadeMaterial,
} from './modelLodFade';
import type { ModelLodFadeLinks } from './modelLodFadeLinks';

type Chunk = MeshInstanceChunk<EntityBlockInstance>;
export type InstancedModelLodFade = {
    from: BufferGeometry;
    to: BufferGeometry;
    progress: { value: number };
    material: Material;
};
type Draws = {
    stable: { chunk: Chunk; geometry: BufferGeometry; key: string }[];
    fading: { chunks: Chunk[]; fade: InstancedModelLodFade; key: string }[];
};

const origin = new Vector3();

// React creates the fading draws. Hold their programs with a stand-in draw
// until they are done with them.
function linkInstancedFade(
    geometry: BufferGeometry,
    source: Material,
    link: ModelLodFadeLinks['add'],
    scene: Scene,
) {
    const materials = [createModelLodFadeMaterial(source, true, { value: 0 })];
    // The cloud layer can patch a fade before its first draw or during it.
    if (hasCloudShadowAttenuation(scene)) {
        const patched = createModelLodFadeMaterial(source, true, { value: 0 });
        const lease = retainCloudShadowAttenuationMaterial(
            patched,
            getCloudShadowAttenuationMaterialUniforms(),
        );
        patched.addEventListener('dispose', lease.release);
        materials.push(patched);
    }
    const mesh = new InstancedMesh(geometry, materials, 1);
    return {
        read: link(mesh),
        dispose() {
            mesh.dispose();
            for (const material of materials) material.dispose();
        },
    };
}

function createLodDraws(
    partition: ReturnType<typeof partitionModelLodChunks>,
    levels: ModelLodGeometries,
    material: Material,
    originalChunks: ReadonlyMap<string, Chunk>,
    progress?: { value: number },
): Draws {
    const draws: Draws = { stable: [], fading: [] };
    for (const group of partition.groups) {
        const from = levels[group.from];
        const to = levels[group.to];
        if (progress && from !== to) {
            draws.fading.push({
                key: `${group.from}-${group.to}`,
                chunks: group.chunks,
                fade: { from, to, progress, material },
            });
        } else {
            for (const chunk of group.chunks) {
                draws.stable.push({
                    chunk,
                    geometry: to,
                    key:
                        originalChunks.get(chunk.key) === chunk
                            ? chunk.key
                            : `${chunk.key}:lod${group.from}-${group.to}`,
                });
            }
        }
    }
    // A drop can temporarily remove a chunk's final stable instance. Its empty
    // packet contribution still carries the placement signature for that chunk.
    for (const chunk of originalChunks.values()) {
        if (chunk.instances.length === 0)
            draws.stable.push({ chunk, geometry: levels[0], key: chunk.key });
    }
    return draws;
}

export function useInstancedModelLod(
    source: BufferGeometry,
    chunks: Chunk[],
    material: Material | Material[] | undefined,
    transform: MeshInstanceLocalTransform,
    scale: MeshInstanceScale,
    {
        castShadow,
        enabled,
        keepAuthoredGeometry,
    }: { castShadow: boolean; enabled: boolean; keepAuthoredGeometry: boolean },
) {
    const scene = useThree((state) => state.scene);
    const debugMaterials = useModelLodDebugMaterials();
    const scheduler = useModelLodScheduler();
    const subscribe = scheduler?.subscribe;
    const detailScale = modelDetailScaleFor(source, useModelDetailScales());
    const requestRender = useSceneRenderRequest();
    const detail = useRef(detailScale);
    // A placement edit replaces the chunk arrays. Keep known copies at their
    // displayed detail while new copies enter at the authored level.
    const history = useMemo(
        (): {
            radius: number | undefined;
            presentation?: InstancedLodPresentation;
            levels?: ModelLodGeometries;
        } => ({
            radius: canGenerateModelLod(source)
                ? getModelLodRadius(source)
                : undefined,
        }),
        [source],
    );
    const original = useMemo(
        (): Draws => ({
            stable: chunks.map((chunk) => ({
                chunk,
                geometry: source,
                key: chunk.key,
            })),
            fading: [],
        }),
        [source, chunks],
    );
    const [presentation, setPresentation] = useState<{
        original: Draws;
        draws: Draws;
    }>();
    const sourceRadius =
        enabled &&
        subscribe &&
        chunks.length &&
        material &&
        !Array.isArray(material) &&
        supportsModelLodFadeMaterial(material)
            ? history.radius
            : undefined;
    const maxScale = Array.isArray(scale)
        ? Math.max(...scale.map(Math.abs))
        : Math.abs(scale ?? 1);
    const radius = keepAuthoredGeometry ? 0 : (sourceRadius ?? 0) * maxScale;

    useLayoutEffect(() => {
        detail.current = detailScale;
    }, [detailScale]);

    useLayoutEffect(() => {
        if (!subscribe || !radius || !material || Array.isArray(material)) {
            history.presentation = undefined;
            setPresentation(undefined);
            return;
        }
        let active = true;
        let levels = history.levels;
        let requested = Boolean(levels);
        let current = new Map<EntityBlockInstance, ModelLodLevel>();
        const originalChunks = new Map(
            chunks.map((chunk) => [chunk.key, chunk]),
        );
        let centers: Map<EntityBlockInstance, Vector3> | undefined;
        let lastFrame: CameraFrame | undefined;
        let lastVersion = -1;
        let lastOrthoDiameter: number | undefined;
        let lastThreshold: number | undefined;
        const bounds = new Sphere(undefined, radius);
        let partSamples = collectPartLodSamples(chunks, current);
        let lastDetail = -1;
        let progress: { value: number } | undefined;
        let fadeLink: ReturnType<typeof linkInstancedFade> | undefined;
        const releaseFadeLink = () => {
            fadeLink?.dispose();
            fadeLink = undefined;
        };

        const present = (
            { partition, progress: fadeProgress }: InstancedLodPresentation,
            geometries: ModelLodGeometries,
        ) => {
            const draws = createLodDraws(
                partition,
                geometries,
                material,
                originalChunks,
                fadeProgress,
            );
            current = partition.levels;
            if (partSamples)
                partSamples = collectPartLodSamples(chunks, current);
            progress = draws.fading.length ? fadeProgress : undefined;
            history.presentation = { partition, progress };
            setPresentation({ original, draws });
        };
        if (levels) {
            present(
                reconcileModelLodChunks(chunks, history.presentation),
                levels,
            );
        } else {
            setPresentation(undefined);
        }

        function requestLevels() {
            if (requested) return;
            requested = true;
            void getModelLodGeometries(source).then((result) => {
                if (!active || result.every((geometry) => geometry === source))
                    return;
                levels = result;
                history.levels = result;
                lastVersion = -1;
                lastOrthoDiameter = undefined;
                subscription.request();
                requestRender('instanced-model-lod-ready', 1);
            });
        }

        function worldCenters() {
            if (!centers) {
                const positions = new Map<EntityBlockInstance, Vector3>();
                centers = positions;
                if (!source.boundingSphere) source.computeBoundingSphere();
                const center = source.boundingSphere?.center ?? origin;
                for (const chunk of chunks) {
                    writeModelInstanceMatrices(
                        chunk.instances,
                        transform,
                        scale,
                        (matrix, index) => {
                            positions.set(
                                chunk.instances[index],
                                center.clone().applyMatrix4(matrix),
                            );
                        },
                    );
                }
            }
            return centers;
        }

        const subscription = subscribe({
            kind: 'instances',
            update(frame, delta, _matrices, pass) {
                if (progress) {
                    progress.value = Math.min(
                        1,
                        progress.value + delta / modelLodFadeSeconds,
                    );
                    if (progress.value < 1) return true;
                    progress = undefined;
                    releaseFadeLink();
                    // Fold completed fades into stable draws without admitting a
                    // new transition during camera motion. The scheduler rechecks
                    // this group against the latest camera after the fold.
                    if (levels) {
                        const partition = partitionModelLodChunks(
                            chunks,
                            current,
                            (_, from) => from,
                        );
                        present({ partition }, levels);
                    }
                    return false;
                }
                if (fadeLink?.read() === 'linking') return true;
                if (
                    lastFrame === frame &&
                    lastVersion === frame.version &&
                    detail.current === lastDetail
                )
                    return false;
                const orthoDiameter =
                    frame.zoom > 0
                        ? projectedModelDiameter(frame, origin, radius)
                        : undefined;
                const threshold = modelOverviewThreshold(
                    source,
                    frame,
                    detail.current,
                );
                const unchangedOverview =
                    orthoDiameter !== undefined &&
                    orthoDiameter === lastOrthoDiameter &&
                    threshold === lastThreshold &&
                    detail.current === lastDetail;
                lastThreshold = threshold;
                lastFrame = frame;
                lastVersion = frame.version;
                lastOrthoDiameter = orthoDiameter;
                lastDetail = detail.current;
                if (unchangedOverview) return false;

                // The overview can pan across many chunks without changing LOD.
                // Avatar views use the depth of each visible placement.
                const positions =
                    orthoDiameter === undefined ? worldCenters() : undefined;
                function overview(diameter: number, from: ModelLodLevel) {
                    return selectModelLod(
                        diameter,
                        detail.current,
                        from,
                        threshold,
                    );
                }
                function select(
                    instance: EntityBlockInstance,
                    from: ModelLodLevel,
                ) {
                    const partScale = instance.part?.maxScale ?? 1;
                    if (orthoDiameter !== undefined)
                        return overview(orthoDiameter * partScale, from);
                    const center = positions?.get(instance);
                    if (!center) return from;
                    bounds.center.copy(center);
                    bounds.radius = radius * partScale;
                    if (!frame.frustum.intersectsSphere(bounds)) return from;
                    return selectModelLod(
                        projectedModelDiameter(frame, center, bounds.radius),
                        detail.current,
                        from,
                    );
                }
                // Avoid rebuilding chunk membership (and allocating maps) on a
                // moving camera frame unless at least one placement crosses a boundary.
                const needsChange = () => {
                    if (orthoDiameter !== undefined) {
                        if (partSamples)
                            return partSamples.some(
                                ({ scale, level }) =>
                                    overview(orthoDiameter * scale, level) !==
                                    level,
                            );
                        // Every copy projects to the same diameter. Check only
                        // the tiers present (including mixed perspective chunks).
                        const groups = history.presentation?.partition.groups;
                        return groups
                            ? groups.some(
                                  ({ to }) =>
                                      overview(orthoDiameter, to) !== to,
                              )
                            : overview(orthoDiameter, 0) !== 0 &&
                                  chunks.some(
                                      (chunk) => chunk.instances.length > 0,
                                  );
                    }
                    return chunks.some((chunk) =>
                        chunk.instances.some((instance) => {
                            const from = current.get(instance) ?? 0;
                            return select(instance, from) !== from;
                        }),
                    );
                };
                if (!levels) {
                    if (!requested && needsChange()) requestLevels();
                    return false;
                }
                if (!needsChange()) {
                    releaseFadeLink();
                    return false;
                }
                if (!pass.admit()) {
                    lastVersion = -1;
                    lastOrthoDiameter = undefined;
                    return false;
                }
                const fades = !readReducedMotion() && !pass.covered;
                if (fades && pass.link && !fadeLink) {
                    fadeLink = linkInstancedFade(
                        source,
                        material,
                        pass.link,
                        scene,
                    );
                    // Select against the latest camera once this is linked.
                    lastVersion = -1;
                    lastOrthoDiameter = undefined;
                    return true;
                }
                const partition = partitionModelLodChunks(
                    chunks,
                    current,
                    select,
                );
                present(
                    {
                        partition,
                        progress:
                            fades && fadeLink?.read() !== 'late'
                                ? { value: 0 }
                                : undefined,
                    },
                    levels,
                );
                if (!progress) releaseFadeLink();
                return Boolean(progress);
            },
        });
        requestRender('instanced-model-lod', 1);
        return () => {
            active = false;
            subscription.dispose();
            releaseFadeLink();
        };
    }, [
        chunks,
        history,
        material,
        original,
        radius,
        requestRender,
        scale,
        scene,
        source,
        subscribe,
        transform,
    ]);

    const draws =
        radius && presentation?.original === original
            ? presentation.draws
            : original;
    useLayoutEffect(() => {
        // The outgoing draw remains the only caster during a fade. Wait
        // for React to attach the new stable meshes before invalidating.
        if (
            castShadow &&
            !draws.fading.length &&
            draws.stable.length &&
            getProceduralModelLod(source)
        )
            scheduler?.commitShadowCaster();
    }, [castShadow, draws, scheduler, source]);

    return {
        draws,
        debugMaterials: sourceRadius ? debugMaterials : undefined,
    };
}
