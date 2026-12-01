import assert from 'node:assert/strict';
import test from 'node:test';
import {
    getWinterAdventContrastInk,
    getWinterAdventLighting,
} from './winterAdventLighting';

function relativeLuminance(color: readonly number[]) {
    const linear = color.map((value) => {
        const normalized = value / 255;
        return normalized <= 0.04045
            ? normalized / 12.92
            : ((normalized + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

const foregroundColors = {
    '#173d32': [23, 61, 50],
    '#fff': [255, 255, 255],
    '#000': [0, 0, 0],
};

const paletteEndpoints = [
    [
        [23, 47, 60],
        [246, 251, 246],
    ],
    [
        [21, 47, 64],
        [225, 239, 240],
    ],
    [
        [25, 52, 63],
        [231, 241, 236],
    ],
    [
        [24, 59, 73],
        [255, 242, 211],
    ],
    [
        [52, 78, 89],
        [227, 235, 229],
    ],
] as const;

test('winter scene phases follow the visual game clock', () => {
    assert.equal(getWinterAdventLighting(0.1).phase, 'night');
    assert.equal(getWinterAdventLighting(0.2).phase, 'dawn');
    assert.equal(getWinterAdventLighting(0.5).phase, 'day');
    assert.equal(getWinterAdventLighting(0.83).phase, 'dusk');
    assert.equal(getWinterAdventLighting(0.95).phase, 'night');
});

test('winter calendar text stays at WCAG AA contrast through dawn and dusk', () => {
    let minimumContrast = Number.POSITIVE_INFINITY;
    for (let step = 0; step <= 1000; step++) {
        const { daylight } = getWinterAdventLighting(step / 1000);
        for (const [dark, light] of paletteEndpoints) {
            const background = [
                Math.round(dark[0] + (light[0] - dark[0]) * daylight),
                Math.round(dark[1] + (light[1] - dark[1]) * daylight),
                Math.round(dark[2] + (light[2] - dark[2]) * daylight),
            ] as const;
            const ink =
                foregroundColors[getWinterAdventContrastInk(background)];
            const luminances = [
                relativeLuminance(background),
                relativeLuminance(ink),
            ];
            minimumContrast = Math.min(
                minimumContrast,
                (Math.max(...luminances) + 0.05) /
                    (Math.min(...luminances) + 0.05),
            );
        }
    }
    assert.ok(minimumContrast >= 4.5, `Minimum contrast ${minimumContrast}`);
});
