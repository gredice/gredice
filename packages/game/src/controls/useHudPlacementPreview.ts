'use client';

import { useEffect, useMemo } from 'react';
import { useControlledSandbox } from '../controlledSandbox';
import { useBlockData } from '../hooks/useBlockData';
import { useBlockMove } from '../hooks/useBlockMove';
import { useBlockPlace } from '../hooks/useBlockPlace';
import { useCurrentAccount } from '../hooks/useCurrentAccount';
import { useCurrentGarden } from '../hooks/useCurrentGarden';
import { getHudEntityPlacementAvailability } from '../hud/itemPlacementAvailability';
import { draggedBedNumber } from '../hud/LayoutItems';
import { useGameState, useGameStateStore } from '../useGameState';
import {
    type HudPlacementGridPosition,
    resolveHudPlacementPreview,
} from './hudPlacement';

export function useHudPlacementPreview(
    pointerPosition: HudPlacementGridPosition | null,
) {
    const { data: blockData } = useBlockData();
    const { data: garden } = useCurrentGarden();
    const { data: account, isLoading: isAccountLoading } = useCurrentAccount();
    const { mutate: placeBlock } = useBlockPlace();
    const store = useGameStateStore();
    const hudPlacementDrag = useGameState((state) => state.hudPlacementDrag);
    const timeOfDay = useGameState((state) => state.timeOfDay);
    const layout = useControlledSandbox();
    const { mutate: moveBlock } = useBlockMove();
    const number = layout && draggedBedNumber(hudPlacementDrag?.blockName);
    // A physical socket moves the existing bed. Let it overlap its own footprint.
    const source = useMemo(() => {
        if (!number || !layout || !garden) return null;
        for (const stack of garden.stacks) {
            const index = stack.blocks.findIndex(
                (b) => layout.bedNumbers.get(b.id) === number,
            );
            if (index < 0) continue;
            const block = stack.blocks[index];
            return {
                block,
                index,
                position: stack.position,
                stacks: garden.stacks.map((s) =>
                    s === stack
                        ? { ...s, blocks: s.blocks.filter((b) => b !== block) }
                        : s,
                ),
            };
        }
        return null;
    }, [garden, layout, number]);
    const blockName = source?.block.name ?? hudPlacementDrag?.blockName;
    const pointerX = pointerPosition?.x;
    const pointerZ = pointerPosition?.z;

    const placementPreview = useMemo(() => {
        if (!blockName || pointerX === undefined || pointerZ === undefined) {
            return null;
        }

        return resolveHudPlacementPreview({
            blockData,
            blockName,
            garden: source ?? garden,
            rotation: source?.block.rotation,
            position: {
                x: pointerX,
                z: pointerZ,
            },
        });
    }, [blockData, blockName, garden, pointerX, pointerZ, source]);

    const blockEntity = useMemo(
        () =>
            blockData?.find(
                (candidate) => candidate.information.name === blockName,
            ),
        [blockData, blockName],
    );
    const availability =
        blockEntity && garden
            ? getHudEntityPlacementAvailability({
                  accountSunflowers: account?.sunflowers.amount,
                  block: blockEntity,
                  isAccountLoading,
                  isSandbox: garden.isSandbox,
                  timeOfDay,
              })
            : null;
    const isBlocked =
        !availability?.canPlace || (placementPreview?.isBlocked ?? true);
    const dropRequest = hudPlacementDrag?.dropRequest;

    useEffect(() => {
        if (!blockName || !dropRequest) {
            return;
        }

        const { hudPlacementDrag: currentDrag, clearHudPlacementDrag } =
            store.getState();
        if (currentDrag?.dropRequest !== dropRequest) {
            return;
        }
        clearHudPlacementDrag();

        if (!placementPreview || isBlocked || !availability?.canPlace) {
            return;
        }

        if (source) {
            moveBlock({
                sourcePosition: source.position,
                destinationPosition: placementPreview.position,
                sourceBlockId: source.block.id,
                blockIndex: source.index,
            });
            return;
        }
        placeBlock({
            blockName,
            position: {
                x: placementPreview.position.x,
                y: placementPreview.position.z,
            },
            variant: hudPlacementDrag?.variant,
        });
    }, [
        availability?.canPlace,
        blockName,
        dropRequest,
        isBlocked,
        placeBlock,
        moveBlock,
        source,
        placementPreview,
        hudPlacementDrag?.variant,
        store,
    ]);

    return {
        hudPlacementDrag:
            hudPlacementDrag && source
                ? { ...hudPlacementDrag, blockName: source.block.name }
                : hudPlacementDrag,
        isBlocked,
        placementPreview,
    };
}
