import type { MeshInstanceChunk } from '../../entities/chunkedMeshGeometry';
import type { EntityBlockInstance } from '../../entities/EntityInstancesBlock';
import type { ModelLodLevel } from './modelLod';

type Chunk = MeshInstanceChunk<EntityBlockInstance>;
type TransitionGroup = {
    from: ModelLodLevel;
    to: ModelLodLevel;
    chunks: Chunk[];
};

export type InstancedLodPresentation = {
    partition: ReturnType<typeof partitionModelLodChunks>;
    progress?: { value: number };
};

// A bouquet repeats its authored scales in every tile. During a pinch we
// only need to test each distinct scale and current tier once. Rebuild the
// sample set on placement / LOD edits, never on a camera-only change.
export function collectPartLodSamples(
    chunks: readonly Chunk[],
    current: ReadonlyMap<EntityBlockInstance, ModelLodLevel>,
) {
    if (!chunks.some((chunk) => chunk.instances[0]?.part)) return undefined;
    const samples: { scale: number; level: ModelLodLevel }[] = [];
    for (const { instances } of chunks) {
        for (const instance of instances) {
            const scale = instance.part?.maxScale ?? 1;
            const level = current.get(instance) ?? 0;
            if (
                !samples.some(
                    (sample) =>
                        sample.scale === scale && sample.level === level,
                )
            )
                samples.push({ scale, level });
        }
    }
    return samples;
}

/** Rebuild spatial draws after an immutable edit, keeping the mask for surviving placements. */
export function reconcileModelLodChunks(
    chunks: readonly Chunk[],
    previous?: InstancedLodPresentation,
): InstancedLodPresentation {
    const groupsById = new Map<string, TransitionGroup>();
    for (const group of previous?.partition.groups ?? []) {
        for (const chunk of group.chunks) {
            for (const instance of chunk.instances)
                groupsById.set(instance.id, group);
        }
    }
    const progress = previous?.progress;
    const partition = partitionModelLodChunks(
        chunks,
        {
            get: (instance) => {
                const group = groupsById.get(instance.id);
                return progress ? group?.from : group?.to;
            },
        },
        (instance) => groupsById.get(instance.id)?.to ?? 0,
    );
    return { partition, progress: partition.changed ? progress : undefined };
}

/** A draw group shares a geometry pair and keeps the original spatial chunk boundaries. */
export function partitionModelLodChunks(
    chunks: readonly Chunk[],
    previous: Pick<ReadonlyMap<EntityBlockInstance, ModelLodLevel>, 'get'>,
    select: (
        instance: EntityBlockInstance,
        from: ModelLodLevel,
    ) => ModelLodLevel,
) {
    const groups = new Map<number, TransitionGroup>();
    const levels = new Map<EntityBlockInstance, ModelLodLevel>();
    let changed = false;

    for (const chunk of chunks) {
        let firstGroup: TransitionGroup | undefined;
        let split: Map<TransitionGroup, EntityBlockInstance[]> | undefined;
        for (const [index, instance] of chunk.instances.entries()) {
            const from = previous.get(instance) ?? 0;
            const to = select(instance, from);
            levels.set(instance, to);
            if (from !== to) changed = true;

            const pair = from * 3 + to;
            let group = groups.get(pair);
            if (!group) {
                group = { from, to, chunks: [] };
                groups.set(pair, group);
            }
            firstGroup ??= group;
            if (!split && group === firstGroup) continue;
            // Allocate per-group lists only once we encounter a second pair.
            split ??= new Map([[firstGroup, chunk.instances.slice(0, index)]]);
            const instances = split.get(group);
            if (instances) instances.push(instance);
            else split.set(group, [instance]);
        }

        if (split) {
            for (const [group, instances] of split)
                group.chunks.push({ ...chunk, instances });
        } else {
            firstGroup?.chunks.push(chunk);
        }
    }
    return { levels, changed, groups: [...groups.values()] };
}
