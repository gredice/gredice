import { getNightGardenGlowAmount } from './helpers/nightGardenLight';

// The wreath's four flames share one soft pool of light. Its halo reaches
// the four tips at a radius of 0.25, with a much fainter centre than the lantern.
export const winterCandleLights = {
    WinterAdventWreath: {
        position: [0, 0.445, 0],
        halo: { opacity: 0.16, size: 0.94 },
        distance: 1.65,
        lightIntensity: 0.29,
        emissivePeakIntensity: 4.1,
    },
    WinterIceLantern: {
        position: [0, 0.355, 0],
        halo: { opacity: 0.4, size: 0.56 },
        distance: 1.8,
        lightIntensity: 0.36,
        emissivePeakIntensity: 4.6,
    },
} as const;

// A pond can contain many tiles. Only update their materials on visible
// changes during twilight. The shared clock handles dawn and dusk.
export function getWinterAuroraGlow(timeOfDay: number, preview: boolean) {
    if (preview) return 0;
    return Math.round(getNightGardenGlowAmount(timeOfDay) * 64) / 64;
}

export function getWinterShimmer(
    night: number,
    seconds: number,
    still: boolean,
) {
    const wave = still ? 0 : Math.sin(seconds * 0.85);
    return night * (0.25 + 0.035 * wave);
}
