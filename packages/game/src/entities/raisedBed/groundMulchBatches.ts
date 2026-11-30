import type { BufferGeometry } from 'three';
import {
    compileMeshBufferSources,
    packMeshGeometry,
    unpackMeshGeometry,
} from '../../scene/compiler/meshBuffers';
import { createSnowOverlayGeometry } from '../../snow/createSnowOverlayGeometry';
import {
    type ChunkedMeshInstance,
    chunkMeshInstances,
    createChunkMatrices,
    type MeshInstanceChunk,
} from '../chunkedMeshGeometry';
import type { EntityBlockInstance } from '../EntityInstancesBlock';
import {
    fullMulchPatchConnectionMask,
    getMulchPatchPieceTurns,
    isMulchBlockName,
    type MulchBlockName,
    type MulchPatchTarget,
    resolveMulchPatchConnectionMask,
    turnMulchPatchConnectionMask,
} from './mulchPatchGeometry';

type MulchInstance = Pick<
    EntityBlockInstance,
    'block' | 'position' | 'rotation'
>;

export const groundMulchSize = [1, 1] as const;
export const groundMulchSnowLift = 0.002;

export function resolveGroundMulchPatch(
    blockName: MulchBlockName,
    x: number,
    z: number,
    blockRotation: number,
    mask: number,
) {
    const turns = getMulchPatchPieceTurns(blockName, x, z, blockRotation);
    return {
        mask: turnMulchPatchConnectionMask(mask, -turns),
        turns,
    };
}

type GroundMulchTile<T extends MulchInstance> = T & {
    blockName: MulchBlockName;
    mask: number;
    source: T;
};

export function getGroundMulchTiles<T extends MulchInstance>(instances: T[]) {
    const targets = instances.map(
        (instance) =>
            ({
                position: instance.position,
                size: groundMulchSize,
            }) satisfies MulchPatchTarget,
    );
    const tiles: GroundMulchTile<T>[] = [];

    for (const [index, instance] of instances.entries()) {
        const blockName = instance.block.name;
        const target = targets[index];
        if (!isMulchBlockName(blockName) || !target) continue;

        const { mask, turns } = resolveGroundMulchPatch(
            blockName,
            target.position[0],
            target.position[2],
            instance.rotation,
            resolveMulchPatchConnectionMask(target, targets),
        );
        tiles.push({
            ...instance,
            blockName,
            mask,
            rotation: turns,
            source: instance,
        });
    }
    return tiles;
}

export type GroundMulchChunk<T extends MulchInstance> = MeshInstanceChunk<
    GroundMulchTile<T>
>;

export function chunkGroundMulchTiles<T extends MulchInstance>(
    tiles: GroundMulchTile<T>[],
    previous?: GroundMulchChunk<T>[],
) {
    return chunkMeshInstances(
        tiles,
        undefined,
        previous,
        (a, b) => a.source === b.source && a.mask === b.mask,
    );
}

export type GroundMulchVariant<T extends ChunkedMeshInstance> = {
    mask: number;
    instances: T[];
};

export function groupGroundMulchVariants<T extends MulchInstance>(
    tiles: GroundMulchTile<T>[],
) {
    const byBlock = new Map<
        MulchBlockName,
        Map<number, GroundMulchVariant<T>>
    >();
    for (const tile of tiles) {
        let variants = byBlock.get(tile.blockName);
        if (!variants) {
            variants = new Map();
            byBlock.set(tile.blockName, variants);
        }
        let variant = variants.get(tile.mask);
        if (!variant) {
            variant = { mask: tile.mask, instances: [] };
            variants.set(tile.mask, variant);
        }
        variant.instances.push(tile);
    }
    return byBlock;
}

export function getGroundMulchChunkBatches<T extends MulchInstance>(
    chunk: GroundMulchChunk<T>,
) {
    const batches: {
        blockName: MulchBlockName;
        key: string;
        variants: GroundMulchVariant<T>[];
    }[] = [];
    for (const [blockName, variants] of groupGroundMulchVariants(
        chunk.instances,
    )) {
        const interior = variants.get(fullMulchPatchConnectionMask);
        if (interior) {
            batches.push({
                blockName,
                key: `${blockName}:interior`,
                variants: [interior],
            });
        }

        const edges = [...variants.values()].filter(
            (variant) => variant !== interior,
        );
        if (edges.length > 0) {
            batches.push({
                blockName,
                key: `${blockName}:edge`,
                variants: edges,
            });
        }
    }
    return batches;
}

/** Bake only the instance transforms. Keep shader inputs in their tile space. */
export function createGroundMulchBatchGeometry(
    variants: GroundMulchVariant<ChunkedMeshInstance>[],
    getGeometry: (mask: number) => BufferGeometry,
    snow: boolean,
    origin: readonly [number, number, number],
) {
    return unpackMeshGeometry(
        compileMeshBufferSources(
            variants.map(({ mask, instances }) => {
                const base = getGeometry(mask);
                const geometry = snow ? createSnowOverlayGeometry(base) : base;
                const source = packMeshGeometry(geometry);
                const position = source.attributes.position;
                if (!position)
                    throw new Error(
                        'Mulch patch geometry is missing positions.',
                    );
                if (snow) {
                    const top = geometry.boundingBox?.max.y ?? 0;
                    const vertices = geometry.getAttribute('position');
                    source.attributes.snowTilePosition = position;
                    source.attributes.snowTileDistanceFromTop = {
                        ...position,
                        itemSize: 1,
                        array: Float32Array.from(
                            { length: vertices.count },
                            (_, index) =>
                                Math.max(top - vertices.getY(index), 0),
                        ),
                    };
                } else {
                    source.attributes.mulchTilePosition = position;
                }
                const localInstances = instances.map(
                    ({ position: [x, y, z], rotation }) => ({
                        position: [
                            x - origin[0],
                            y - origin[1],
                            z - origin[2],
                        ] satisfies [number, number, number],
                        rotation,
                    }),
                );
                return {
                    source,
                    matrices: createChunkMatrices(
                        localInstances,
                        {
                            position: [0, snow ? groundMulchSnowLift : 0, 0],
                            rotation: [0, 0, 0],
                        },
                        undefined,
                    ),
                };
            }),
        ),
    );
}
