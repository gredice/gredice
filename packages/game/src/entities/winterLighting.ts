import { getNightGardenGlowAmount } from './helpers/nightGardenLight';

// The wreath's four flames share one soft pool of light. Its halo reaches
// the four tips at a radius of 0.25, with a fainter centre than the lantern.
export const winterCandleLights = {
    WinterAdventWreath: {
        position: [0, 0.445, 0],
        halo: { opacity: 0.3, size: 0.94 },
        distance: 1.65,
        lightIntensity: 0.32,
        emissivePeakIntensity: 4.8,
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

// The band in magic ice glows through its own colours at night. Its light
// breathes slowly while brighter patches drift along the band; `drift` is
// how far they have travelled, in band lengths. Low quality and reduced
// motion keep the glow and hold it still.
export function getWinterShimmer(
    night: number,
    seconds: number,
    still: boolean,
) {
    if (still) return { glow: night * 1.25, drift: 0 };
    return {
        glow: night * (1.25 + 0.35 * Math.sin(seconds * 0.6)),
        drift: (seconds * 0.06) % 1,
    };
}
