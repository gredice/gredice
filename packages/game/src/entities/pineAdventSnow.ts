import type { Season } from '../scene/seasonState';
import { overlaySlopeRangeForScale, snowPresets } from '../snow/snowPresets';
import type { WinterMode } from '../useGameState';

/** The winter amount stays fixed even when the weather changes. */
export const pineAdventWinterSnow = 0.7;

// The crown is compressed horizontally. Compensate for that transform
// when testing the slope so only the tops of the boughs collect snow.
export const adventPineScale = [0.09, 1, 0.09] as const;
export const adventPineSnow = {
    ...snowPresets.pine,
    maxThickness: 0.035,
    noiseInfluence: 0.03,
};

// The smooth model has steeper sides than the folded sprays. Let snow
// reach partway down each tier while leaving the hanging tips green.
export const adventPineSnowSlopes = {
    clustered: overlaySlopeRangeForScale(
        [0.43, 0.73],
        adventPineScale[0],
        adventPineScale[1],
    ),
    classic: overlaySlopeRangeForScale(
        [0.22, 0.51],
        adventPineScale[0],
        adventPineScale[1],
    ),
};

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
}) {
    if (season === 'winter' || winterMode !== 'summer') {
        return pineAdventWinterSnow;
    }
    return undefined;
}
