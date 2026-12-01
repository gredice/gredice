'use client';

import type { BlockData } from '@gredice/client';
import { useCallback } from 'react';
import type { GameCameraSnapshot } from '../controls/GameCameraRigApi';
import {
    getPreferredBlockPlacementPosition,
    resolveBlockPlacement,
} from '../hooks/optimisticBlockPlacement';
import { useBlockData } from '../hooks/useBlockData';
import { useCurrentAccount } from '../hooks/useCurrentAccount';
import { useCurrentGardenQuery } from '../hooks/useCurrentGarden';
import type { GardenStack } from '../types/Stack';
import { useGameStateStore } from '../useGameState';
import {
    getPendingHudPlacementStore,
    getPendingHudPurchaseScope,
    hasCompetingHudPlacement,
    type PendingHudPlacementCell,
    type PendingHudPlacementStart,
} from './pendingHudPlacement';

/**
 * Where a tapped item first appears: the free spot nearest the middle of
 * the view, as an item bought with a tap of its price lands, or the cell
 * under the middle of the view when nothing nearby is free (the preview
 * then shows the spot as blocked).
 */
export function resolvePendingHudPlacementStartCell({
    blockData,
    blockName,
    cameraSnapshot,
    garden,
}: {
    blockData: BlockData[] | null | undefined;
    blockName: string;
    cameraSnapshot: Pick<GameCameraSnapshot, 'target'> | null | undefined;
    garden: { stacks: GardenStack[] } | null | undefined;
}): PendingHudPlacementCell {
    const preferredPosition =
        getPreferredBlockPlacementPosition(cameraSnapshot);
    const placement = garden
        ? resolveBlockPlacement(garden, blockData, blockName, {
              preferredPosition,
          })
        : null;
    if (placement?.valid) {
        return { x: placement.placement.x, z: placement.placement.y };
    }

    return {
        x: Math.round(preferredPosition?.x ?? 0) + 0,
        z: Math.round(preferredPosition?.y ?? 0) + 0,
    };
}

/** Starts tap-then-confirm placement of a tray item near the middle of the view. */
export function useBeginPendingHudPlacement() {
    const gameStore = useGameStateStore();
    const { data: blockData } = useBlockData();
    const {
        query: { data: garden },
        localSandboxStorageKey,
    } = useCurrentGardenQuery();
    const accountId = useCurrentAccount().data?.id;

    return useCallback(
        (start: Omit<PendingHudPlacementStart, 'cell'>) => {
            const state = gameStore.getState();
            const pending = getPendingHudPlacementStore(gameStore).getState();
            const scope = getPendingHudPurchaseScope(
                garden?.id,
                accountId,
                localSandboxStorageKey,
            );
            if (
                !garden ||
                (scope && pending.restorePurchase(scope)) ||
                pending.placement ||
                pending.previewSurfaces === 0 ||
                hasCompetingHudPlacement(state)
            ) {
                return false;
            }

            pending.begin({
                ...start,
                cell: resolvePendingHudPlacementStartCell({
                    blockData,
                    blockName: start.blockName,
                    cameraSnapshot: state.gameCamera?.getSnapshot(),
                    garden,
                }),
            });
            return true;
        },
        [accountId, blockData, garden, gameStore, localSandboxStorageKey],
    );
}
