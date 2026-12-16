'use client';

import { useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { OrthographicCamera } from 'three';
import {
    type ActiveDragPreviewTarget,
    createActiveDragPreviewTarget,
    getActiveDragPreviewTargetPositionOffset,
} from '../../dragPreviewIdentity';
import { useBlockData } from '../../hooks/useBlockData';
import { useCurrentGarden } from '../../hooks/useCurrentGarden';
import { updateGameProfileMetadata } from '../../scene/gameProfileMetadata';
import { isWebGpuRenderer } from '../../scene/sceneRenderer';
import type { Stack } from '../../types/Stack';
import { useGameState } from '../../useGameState';
import { getStackHeight } from '../../utils/getStackHeight';
import {
    type GroundDecorationInstance,
    GroundDecorationInstances,
    type GroundDecorationWeather,
} from './GroundDecorationInstances';
import { getBlockSurfaceDecorations } from './getBlockSurfaceDecorations';
import { getGroundDecorationBlocks } from './groundDecorationBlocks';
import {
    getGrassFlowerDensity,
    swampGroundDecorationTint,
} from './groundDecorationConfig';
import { Meadow } from './Meadow';
import { meadowFlowerMask } from './meadowTiles';
import { TerrainDetails } from './TerrainDetails';
import { useTerrainFeatures } from './terrainFeatures';

const blockSurfaceYOffset = 0.2;
type GroundBlockDecorationsProps = {
    density: number;
    detailScale?: number;
    snowThreshold?: number;
    farmId?: number | null;
    stacks: Stack[] | undefined;
    weather?: GroundDecorationWeather;
};

function activeDragTargetKey(target: ActiveDragPreviewTarget) {
    return `${target.stackPosition.x}|${target.stackPosition.z}|${target.blockId}|${target.blockIndex}`;
}

function numbersEqual(left: number, right: number) {
    return Math.abs(left - right) <= 0.0001;
}

function decorationInstancesEqual(
    left: GroundDecorationInstance[] | undefined,
    right: GroundDecorationInstance[],
) {
    if (left === right) {
        return true;
    }
    if (!left || left.length !== right.length) {
        return false;
    }

    return left.every((leftInstance, index) => {
        const rightInstance = right[index];
        return (
            Boolean(rightInstance) &&
            numbersEqual(leftInstance.alphaTest, rightInstance.alphaTest) &&
            numbersEqual(leftInstance.height, rightInstance.height) &&
            numbersEqual(leftInstance.opacity, rightInstance.opacity) &&
            numbersEqual(
                leftInstance.position[0],
                rightInstance?.position[0] ?? Number.NaN,
            ) &&
            numbersEqual(
                leftInstance.position[1],
                rightInstance?.position[1] ?? Number.NaN,
            ) &&
            numbersEqual(
                leftInstance.position[2],
                rightInstance?.position[2] ?? Number.NaN,
            ) &&
            numbersEqual(leftInstance.rotationZ, rightInstance.rotationZ) &&
            leftInstance.spriteName === rightInstance.spriteName &&
            leftInstance.tint === rightInstance.tint
        );
    });
}

function useStableDecorationInstances(instances: GroundDecorationInstance[]) {
    const previous = useRef<GroundDecorationInstance[] | undefined>(undefined);

    if (!decorationInstancesEqual(previous.current, instances)) {
        previous.current = instances;
    }

    return previous.current ?? instances;
}

export function GroundBlockDecorations({
    density,
    detailScale = 1,
    snowThreshold = 0,
    farmId,
    stacks,
    weather,
}: GroundBlockDecorationsProps) {
    const settings = useTerrainFeatures();
    const { meadow, sand, swamp, stone, soil } = settings;
    const terrainEnabled = sand || swamp || stone || soil;
    // Narrow views cut across several large chunks. Keep independent LOD
    // decisions for perspective views and static buffers for lighter tiers.
    const batchTiles = useThree(
        ({ camera, size, renderer }) =>
            density > 0.5 &&
            Math.min(size.width, size.height) <= 640 &&
            camera instanceof OrthographicCamera &&
            !isWebGpuRenderer(renderer),
    );
    const { data: blockData } = useBlockData();
    const { data: garden } = useCurrentGarden();
    const flowerDensity = useGameState((state) =>
        getGrassFlowerDensity(state.seasonState),
    );
    const decorationBlocks = useMemo(() => {
        if (!stacks || density <= 0) {
            return [];
        }

        return getGroundDecorationBlocks(stacks).flatMap(
            ({ block, blockIndex, stack, surface }) => {
                if (
                    (surface === 'sand' && sand) ||
                    (surface === 'swamp' && swamp)
                )
                    return [];
                const placements = getBlockSurfaceDecorations({
                    block,
                    density,
                    flowerDensity,
                    meadow,
                    gardenId: garden?.id,
                    surface,
                });

                if (!placements.length) {
                    return [];
                }

                return [
                    {
                        block,
                        blockIndex,
                        placements,
                        stack,
                        surface,
                    },
                ];
            },
        );
    }, [density, flowerDensity, garden?.id, stacks, meadow, sand, swamp]);
    const decoratedBlockPreviewKeys = useMemo(
        () =>
            new Set(
                decorationBlocks.map(({ block, blockIndex, stack }) =>
                    activeDragTargetKey(
                        createActiveDragPreviewTarget({
                            blockId: block.id,
                            blockIndex,
                            stackPosition: stack.position,
                        }),
                    ),
                ),
            ),
        [decorationBlocks],
    );
    const activeDragPreview = useGameState((state) => {
        const preview = state.activeDragPreview;
        if (!preview) {
            return null;
        }

        if (
            decoratedBlockPreviewKeys.has(activeDragTargetKey(preview.source))
        ) {
            return preview;
        }

        return preview.targets.some((target) =>
            decoratedBlockPreviewKeys.has(activeDragTargetKey(target)),
        )
            ? preview
            : null;
    });
    const flowerCovered = useMemo(
        () =>
            meadow && stacks ? meadowFlowerMask(stacks, blockData) : undefined,
        [meadow, stacks, blockData],
    );
    const computedDecorationInstances = useMemo(() => {
        const instances: GroundDecorationInstance[] = [];

        for (const {
            block,
            blockIndex,
            placements,
            stack,
            surface,
        } of decorationBlocks) {
            const dragPreviewOffset = getActiveDragPreviewTargetPositionOffset(
                createActiveDragPreviewTarget({
                    blockId: block.id,
                    blockIndex,
                    stackPosition: stack.position,
                }),
                activeDragPreview,
            );
            const blockRotation = block.rotation * (Math.PI / 2);
            const cos = Math.cos(blockRotation);
            const sin = Math.sin(blockRotation);
            const baseHeight =
                getStackHeight(blockData, stack, block) + blockSurfaceYOffset;
            const offsetX = dragPreviewOffset?.x ?? 0;
            const offsetY = dragPreviewOffset?.y ?? 0;
            const offsetZ = dragPreviewOffset?.z ?? 0;

            for (const placement of placements) {
                if (
                    meadow &&
                    surface === 'grass' &&
                    placement.kind === 'sprite'
                )
                    continue;
                const [localX, localY, localZ] = placement.position;
                const rotatedX = localX * cos + localZ * sin;
                const rotatedZ = -localX * sin + localZ * cos;

                if (
                    placement.kind === 'flower' &&
                    flowerCovered?.(
                        stack.position.x + rotatedX,
                        baseHeight + localY,
                        stack.position.z + rotatedZ,
                    )
                )
                    continue;

                instances.push({
                    alphaTest: placement.kind === 'flower' ? 0.05 : 0.06,
                    height:
                        placement.kind === 'flower'
                            ? placement.scale
                            : placement.height,
                    opacity:
                        placement.kind === 'flower'
                            ? 0.95
                            : Math.round(placement.opacity * 20) / 20,
                    position: [
                        stack.position.x + rotatedX + offsetX,
                        baseHeight + localY + offsetY,
                        stack.position.z + rotatedZ + offsetZ,
                    ],
                    rotationZ:
                        placement.kind === 'flower' ? placement.rotation : 0,
                    spriteName: placement.spriteName,
                    tint:
                        placement.kind === 'sprite' && surface === 'swamp'
                            ? swampGroundDecorationTint
                            : undefined,
                });
            }
        }

        return instances;
    }, [activeDragPreview, blockData, decorationBlocks, meadow, flowerCovered]);
    const decorationInstances = useStableDecorationInstances(
        computedDecorationInstances,
    );

    useEffect(() => {
        updateGameProfileMetadata({
            groundDecorationCount: decorationInstances.length,
            groundDecorationDensity: density,
        });
    }, [decorationInstances.length, density]);

    if (
        !stacks ||
        density <= 0 ||
        (!terrainEnabled && !decorationBlocks.length)
    ) {
        return null;
    }

    return (
        <>
            {terrainEnabled && blockData && (
                <TerrainDetails
                    batchTiles={batchTiles}
                    stacks={stacks}
                    blockData={blockData}
                    gardenId={garden?.id ?? 0}
                    density={density}
                    detailScale={detailScale}
                    snowThreshold={snowThreshold}
                    settings={settings}
                />
            )}
            {meadow && (
                <Meadow
                    batchTiles={batchTiles}
                    stacks={stacks}
                    blockData={blockData}
                    gardenId={garden?.id}
                    density={density}
                    detailScale={detailScale}
                    snowThreshold={snowThreshold}
                    drag={activeDragPreview}
                />
            )}
            {decorationInstances.length > 0 && (
                <GroundDecorationInstances
                    farmId={farmId}
                    instances={decorationInstances}
                    weather={weather}
                />
            )}
        </>
    );
}
