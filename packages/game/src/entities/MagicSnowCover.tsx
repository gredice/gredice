import { useMemo } from 'react';
import type { LocalSnowCoverArea } from '../snow/localSnowCover';
import { useLocalSnowCoverAreas } from '../snow/useLocalSnowCover';
import type { Stack } from '../types/Stack';
import { useGameState } from '../useGameState';
import { resolveMagicSnowCoverAreas } from './magicSnowCoverAreas';

const noAreas: readonly LocalSnowCoverArea[] = [];

/**
 * Snow lying around the magic snow blocks (GAME_ART.md terrain): every patch
 * of snow that holds a magic block covers the blocks and everything standing
 * in it with snow, fading out over a few tiles past its edge. It draws
 * nothing itself: it sets the scene's local snow cover, which every snow
 * surface reads (`snow/localSnowCover.ts`).
 *
 * The cover follows where blocks are placed, not a block that is being
 * carried: lying snow stays put until the block is set down again.
 */
export function MagicSnowCover({
    gardenId,
    stacks,
}: {
    /** The garden that is shown; its cover is there at once when it changes. */
    gardenId?: number | null;
    stacks: Stack[] | undefined;
}) {
    // Weather visuals off (a player setting, or a preview capture) shows the
    // garden without snow, the magic block's included.
    const weatherVisualizationDisabled = useGameState(
        (state) => state.weatherVisualizationDisabled,
    );
    const areas = useMemo(() => {
        if (weatherVisualizationDisabled) {
            return noAreas;
        }
        // The same empty list for every garden without a magic snow block,
        // so a change to its stacks sets nothing.
        const resolved = resolveMagicSnowCoverAreas(stacks);
        return resolved.length > 0 ? resolved : noAreas;
    }, [stacks, weatherVisualizationDisabled]);
    useLocalSnowCoverAreas(areas, gardenId);
    return null;
}
