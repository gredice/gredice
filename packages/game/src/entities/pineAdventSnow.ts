import type { Season } from '../scene/seasonState';
import type { WinterMode } from '../useGameState';

/** The winter amount stays fixed even when the weather changes. */
export const pineAdventWinterSnow = 0.7;

// The model is authored wide and drawn narrowed.
export const adventPineScale = [0.09, 1, 0.09] as const;

/** Trees carry a little less than the snow that lies on the ground. */
const adventPineSnowCover = 0.8;

/**
 * The snow caps' material (`pineAdventSnowCaps.ts`). Every face of a cap
 * is covered, its rolled lip included, so the cover range lies below any
 * normal. `winterAmount` is the snow amount of the fixed winter cover.
 */
export const adventPineSnow = {
    coverageMultiplier: adventPineSnowCover,
    winterAmount: pineAdventWinterSnow * adventPineSnowCover,
    slopeExponent: 1,
    slopeRange: [-3, -2],
    noiseScale: 9,
    noiseAmplitude: 0.12,
    noiseInfluence: 0.03,
} as const;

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
