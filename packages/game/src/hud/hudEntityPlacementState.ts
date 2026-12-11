import type { BlockData } from '@gredice/client';
import { isUserPlaceableEntityName } from '../entities/ladybugs/environmentAnimalPolicy';
import { useBlockData } from '../hooks/useBlockData';
import { useCurrentAccount } from '../hooks/useCurrentAccount';
import { useIsSandboxGarden } from '../hooks/useCurrentGarden';
import { isInternalSceneBlockData } from '../internalSceneBlockData';
import { useGameState } from '../useGameState';
import {
    getHudEntityPlacementAvailability,
    type HudEntityPlacementAvailability,
} from './itemPlacementAvailability';

export type HudEntityPlacementState = {
    isSandbox: boolean;
    availability: HudEntityPlacementAvailability;
    block: BlockData;
};

/** A tray item's catalogue row and whether it can be bought and placed now. */
export function useHudEntityPlacementState(
    name: string,
): HudEntityPlacementState | null {
    const { data: blockData } = useBlockData();
    const timeOfDay = useGameState((state) => state.timeOfDay);
    const { data: account, isLoading: isAccountLoading } = useCurrentAccount();
    const isSandbox = useIsSandboxGarden();
    const block = blockData?.find((block) => block.information.name === name);
    // Scene-only fallbacks keep authored public/outlet scenes renderable before
    // their catalog row is deployed, but they must never become a shop item.
    if (
        !block ||
        isInternalSceneBlockData(block) ||
        !isUserPlaceableEntityName(name)
    ) {
        return null;
    }

    return {
        isSandbox,
        availability: getHudEntityPlacementAvailability({
            accountSunflowers: account?.sunflowers.amount,
            block,
            isAccountLoading,
            isSandbox,
            timeOfDay,
        }),
        block,
    };
}

/** The price an item shows on its sunflower chip. */
export function getHudEntityPriceText(
    availability: HudEntityPlacementAvailability,
    isSandbox: boolean,
) {
    if (isSandbox) {
        return '🌻 0';
    }

    if (availability.hasSunflowerPrice && availability.isAvailableNow) {
        return `🌻 ${availability.sunflowerPrice}`;
    }

    return availability.availabilityMessage ? 'Noću' : 'Nedostupno';
}
