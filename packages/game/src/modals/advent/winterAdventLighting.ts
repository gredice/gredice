import {
    getVisualDaylightAmount,
    getVisualNightAmount,
} from '../../scene/visualDayNight';

type Rgb = readonly [number, number, number];

function luminance(color: Rgb) {
    const linear = (channel: number) => {
        const normalized = channel / 255;
        return normalized <= 0.04045
            ? normalized / 12.92
            : ((normalized + 0.055) / 1.055) ** 2.4;
    };
    return (
        0.2126 * linear(color[0]) +
        0.7152 * linear(color[1]) +
        0.0722 * linear(color[2])
    );
}

const themedInk = '#173d32';
const themedLuminance = luminance([23, 61, 50]);

export function getWinterAdventContrastInk(background: Rgb) {
    const light = luminance(background);
    const contrast =
        (Math.max(light, themedLuminance) + 0.05) /
        (Math.min(light, themedLuminance) + 0.05);
    if (contrast >= 4.6) return themedInk;
    return 1.05 / (light + 0.05) >= (light + 0.05) / 0.05 ? '#fff' : '#000';
}

// Match CSS's sRGB color-mix and make the ink choice only against the opaque
// surface beneath it. Stars and all other scenery stay behind the labels.
const colors = {
    bar: [
        [23, 47, 60],
        [246, 251, 246],
    ],
    sky: [
        [21, 47, 64],
        [225, 239, 240],
    ],
    panel: [
        [25, 52, 63],
        [231, 241, 236],
    ],
    window: [
        [24, 59, 73],
        [255, 242, 211],
    ],
    missed: [
        [52, 78, 89],
        [227, 235, 229],
    ],
} satisfies Record<string, [Rgb, Rgb]>;

export function getWinterAdventLighting(timeOfDay: number) {
    const daylight = getVisualDaylightAmount(timeOfDay);
    const night = getVisualNightAmount(timeOfDay);
    const phase: 'day' | 'night' | 'dawn' | 'dusk' =
        daylight > 0.98
            ? 'day'
            : daylight < 0.02
              ? 'night'
              : timeOfDay < 0.5
                ? 'dawn'
                : 'dusk';
    function ink([dark, light]: [Rgb, Rgb]) {
        return getWinterAdventContrastInk([
            dark[0] + (light[0] - dark[0]) * daylight,
            dark[1] + (light[1] - dark[1]) * daylight,
            dark[2] + (light[2] - dark[2]) * daylight,
        ]);
    }

    return {
        daylight,
        night,
        phase,
        style: {
            '--winter-daylight': `${daylight * 100}%`,
            '--winter-sun': daylight,
            '--winter-night': night,
            '--winter-bar-ink': ink(colors.bar),
            '--winter-sky-ink': ink(colors.sky),
            '--winter-panel-ink': ink(colors.panel),
            '--winter-window-ink': ink(colors.window),
            '--winter-missed-ink': ink(colors.missed),
        },
    };
}
