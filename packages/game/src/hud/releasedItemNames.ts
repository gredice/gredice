import type { BlockData } from '@gredice/client';
import { isInternalSceneBlockData } from '../internalSceneBlockData';

/**
 * The items the tray may offer. An item counts once its published catalogue
 * row has a price; a sandbox previews every supported model for free.
 */
export function getReleasedItemNames({
    blockData,
    isSandbox,
}: {
    blockData: BlockData[] | null | undefined;
    isSandbox: boolean;
}) {
    return new Set(
        blockData
            ?.filter(
                (block) =>
                    !isInternalSceneBlockData(block) &&
                    (isSandbox || (block.prices.sunflowers ?? 0) > 0),
            )
            .map((block) => block.information.name),
    );
}
