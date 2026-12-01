import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { type BufferGeometry, type Material, Sphere, Vector3 } from 'three';
import {
    type MeshInstanceChunk,
    type MeshInstanceLocalTransform,
    type MeshInstanceScale,
    writeMeshInstanceMatrices,
} from '../../entities/chunkedMeshGeometry';
import type { EntityBlockInstance } from '../../entities/EntityInstancesBlock';
import { readReducedMotion } from '../../hooks/usePrefersReducedMotion';
import type { CameraFrame } from '../../spatial/cameraFrame';
import {
    canGenerateModelLod,
    getModelLodGeometries,
    type ModelLodGeometries,
} from '../modelLodGeometries';
import { useSceneRenderRequest } from '../SceneTime';
import { partitionModelLodChunks } from './instanceLodPartition';
import {
    useModelDetailScale,
    useModelLodDebugMaterials,
    useModelLodFrames,
} from './ModelLodProvider';
import {
    getModelLodRadius,
    type ModelLodLevel,
    projectedModelDiameter,
    selectModelLod,
} from './modelLod';
import {
    modelLodFadeSeconds,
    supportsModelLodFadeMaterial,
} from './modelLodFade';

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
    enabled: boolean,
) {
    const debugMaterials = useModelLodDebugMaterials();
    const subscribe = useModelLodFrames();
    const detailScale = useModelDetailScale();
    const requestRender = useSceneRenderRequest();
    const detail = useRef(detailScale);
    // A placement edit replaces the chunk arrays. Keep known copies at their
    // displayed detail while new copies enter at the authored level.
    const history = useMemo(
        (): {
            radius: number | undefined;
            placements: WeakMap<
                EntityBlockInstance['block'],
                Map<string, ModelLodLevel>
            >;
            levels?: ModelLodGeometries;
        } => ({
            radius: canGenerateModelLod(source)
                ? getModelLodRadius(source)
                : undefined,
            placements: new WeakMap(),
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
    const radius = (sourceRadius ?? 0) * maxScale;

    useLayoutEffect(() => {
        detail.current = detailScale;
    }, [detailScale]);

    useLayoutEffect(() => {
        if (!subscribe || !radius || !material || Array.isArray(material)) {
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
        const bounds = new Sphere(undefined, radius);
        let lastDetail = -1;
        let progress: { value: number } | undefined;
        let settle = false;
        if (levels) {
            const initial = partitionModelLodChunks(
                chunks,
                {
                    get: (instance) =>
                        history.placements
                            .get(instance.block)
                            ?.get(instance.id),
                },
                (_, from) => from,
            );
            current = initial.levels;
            setPresentation({
                original,
                draws: createLodDraws(
                    initial,
                    levels,
                    material,
                    originalChunks,
                ),
            });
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
                    writeMeshInstanceMatrices(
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

        const unsubscribe = subscribe((frame, delta) => {
            if (progress) {
                progress.value = Math.min(
                    1,
                    progress.value + delta / modelLodFadeSeconds,
                );
                if (progress.value < 1) return true;
                progress = undefined;
                settle = true;
            }
            if (
                !settle &&
                lastFrame === frame &&
                lastVersion === frame.version &&
                detail.current === lastDetail
            )
                return false;
            const orthoDiameter =
                frame.zoom > 0
                    ? projectedModelDiameter(frame, origin, radius)
                    : undefined;
            const unchangedOverview =
                orthoDiameter !== undefined &&
                orthoDiameter === lastOrthoDiameter &&
                detail.current === lastDetail;
            lastFrame = frame;
            lastVersion = frame.version;
            lastOrthoDiameter = orthoDiameter;
            lastDetail = detail.current;
            if (unchangedOverview && !settle) return false;

            // The overview can pan across many chunks without changing LOD.
            // Avatar views use the depth of each visible placement.
            const positions =
                orthoDiameter === undefined ? worldCenters() : undefined;
            function select(
                instance: EntityBlockInstance,
                from: ModelLodLevel,
            ) {
                if (orthoDiameter !== undefined)
                    return selectModelLod(orthoDiameter, detail.current, from);
                const center = positions?.get(instance);
                if (!center) return from;
                bounds.center.copy(center);
                if (!frame.frustum.intersectsSphere(bounds)) return from;
                return selectModelLod(
                    projectedModelDiameter(frame, center, radius),
                    detail.current,
                    from,
                );
            }
            // Avoid rebuilding chunk membership (and allocating maps) on a
            // moving camera frame unless at least one placement crosses a boundary.
            const needsChange = () =>
                chunks.some((chunk) =>
                    chunk.instances.some((instance) => {
                        const from = current.get(instance) ?? 0;
                        return select(instance, from) !== from;
                    }),
                );
            if (!levels) {
                if (!requested && needsChange()) requestLevels();
                return false;
            }
            if (!settle && !needsChange()) return false;
            const partition = partitionModelLodChunks(chunks, current, select);
            current = partition.levels;
            settle = false;
            const fadeProgress = readReducedMotion() ? undefined : { value: 0 };
            const draws = createLodDraws(
                partition,
                levels,
                material,
                originalChunks,
                fadeProgress,
            );
            if (draws.fading.length) progress = fadeProgress;
            for (const [instance, level] of current) {
                let placements = history.placements.get(instance.block);
                if (!placements) {
                    placements = new Map();
                    history.placements.set(instance.block, placements);
                }
                placements.set(instance.id, level);
            }
            setPresentation({ original, draws });
            return true;
        });
        requestRender('instanced-model-lod', 1);
        return () => {
            active = false;
            unsubscribe();
        };
    }, [
        chunks,
        history,
        material,
        original,
        radius,
        requestRender,
        scale,
        source,
        subscribe,
        transform,
    ]);

    return {
        draws:
            radius && presentation?.original === original
                ? presentation.draws
                : original,
        debugMaterials: radius ? debugMaterials : undefined,
    };
}
