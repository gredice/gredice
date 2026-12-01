import type { Season } from '../scene/seasonState';
import type { WinterMode } from '../useGameState';

/** The advent pine's fixed snow cover in winter, the look it launched with. */
export const pineAdventWinterSnow = 0.7;

/**
 * The advent pine's snow override (GAME_ART.md "Weather > Snow"). In winter,
 * by the game's own season or in a winter garden (`winterMode` 'winter' or
 * 'holiday', which also bring snow weather), it keeps its fixed cover. In
 * other seasons it has none, so it follows the lying snow like every other
 * snow overlay: no snow without snow weather.
 */
export function resolvePineAdventSnowOverride({
    season,
    winterMode,
}: {
    season: Season;
    winterMode: WinterMode;
}): number | undefined {
    if (season === 'winter' || winterMode !== 'summer') {
        return pineAdventWinterSnow;
    }
    return undefined;
}
