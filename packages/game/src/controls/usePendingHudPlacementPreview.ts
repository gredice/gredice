'use client';

import { useMemo } from 'react';
import { useBlockData } from '../hooks/useBlockData';
import { useCurrentAccount } from '../hooks/useCurrentAccount';
import { useCurrentGarden } from '../hooks/useCurrentGarden';
import { getHudEntityPlacementAvailability } from '../hud/itemPlacementAvailability';
import { usePendingHudPlacement } from '../hud/pendingHudPlacement';
import { useGameState } from '../useGameState';
import { resolveHudPlacementPreview } from './hudPlacement';

/**
 * The garden preview of the item waiting for "Postavi" (tap-then-confirm
 * placement on phones): where it stands, facing its chosen rotation, and
 * whether it can be bought and placed there. Shared by the scene, which
 * draws it, and the confirm bar, which enables "Postavi".
 */
export function usePendingHudPlacementPreview() {
    const placement = usePendingHudPlacement((state) => state.placement);
    const { data: blockData } = useBlockData();
    const { data: garden } = useCurrentGarden();
    const { data: account, isLoading: isAccountLoading } = useCurrentAccount();
    const timeOfDay = useGameState((state) => state.timeOfDay);
    const blockName = placement?.blockName;
    const cellX = placement?.cell.x;
    const cellZ = placement?.cell.z;
    const rotation = placement?.rotation ?? 0;

    const placementPreview = useMemo(() => {
        if (!blockName || cellX === undefined || cellZ === undefined) {
            return null;
        }

        return resolveHudPlacementPreview({
            blockData,
            blockName,
            garden,
            position: { x: cellX, z: cellZ },
            rotation,
        });
    }, [blockData, blockName, cellX, cellZ, garden, rotation]);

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
    /** The spot itself is taken or uneven (shown red in the garden). */
    const isSpotBlocked = placementPreview?.isBlocked ?? true;

    return {
        availability,
        canConfirm:
            Boolean(availability?.canPlace) &&
            !isSpotBlocked &&
            !placement?.confirming,
        isBlocked: !availability?.canPlace || isSpotBlocked,
        isSpotBlocked,
        placement,
        placementPreview,
    };
}
