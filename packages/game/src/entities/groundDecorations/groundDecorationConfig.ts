import {
    type SeasonState,
    seasonPhaseThresholds,
} from '../../scene/seasonState';
import { swampGroundDecorationColor } from '../swampGroundPalette';

export type GroundDecorationSurface = 'grass' | 'sand' | 'swamp';

type GroundFlowerOptions = {
    clusterChance: number;
    maxCount: number;
    minDistance: number;
    scaleRange: [number, number];
    spread: number;
    spawnChance: number;
    variants: readonly {
        color: string;
        spriteName: string;
    }[];
};

type GroundDecorationOptions = {
    angleLiftPerUnit: number;
    baseY: number;
    clusterChance: number;
    flowers?: GroundFlowerOptions;
    heightRange: [number, number];
    maxCount: number;
    minDistance: number;
    opacityRange: [number, number];
    positionRange: number;
    spawnChance: number;
};

const spriteNumbers = Array.from({ length: 8 }, (_, index) =>
    String(index + 1).padStart(2, '0'),
);

export const groundDecorationAtlasBasePath =
    '/assets/sprites/decorations/ground-cover-v2.atlas';
export const swampGroundDecorationTint = swampGroundDecorationColor;

export function getGrassFlowerDensity({ progress, season }: SeasonState) {
    if (season === 'winter') {
        return 0;
    }
    if (season !== 'autumn') {
        return 1;
    }

    // Keep the density stable between percentage steps as the scene clock ticks.
    const remaining = Math.max(0, 1 - progress / seasonPhaseThresholds.mid);
    return Math.ceil(remaining * 100) / 100;
}

export const groundDecorationOptions: Record<
    GroundDecorationSurface,
    GroundDecorationOptions
> = {
    grass: {
        angleLiftPerUnit: 0.4,
        baseY: 0.16,
        clusterChance: 0.42,
        flowers: {
            clusterChance: 0.46,
            variants: [
                { color: '#f7f1d0', spriteName: 'flower__cream' },
                { color: '#ffd35a', spriteName: 'flower__yellow' },
                { color: '#f58ab7', spriteName: 'flower__pink' },
                { color: '#9f8cff', spriteName: 'flower__violet' },
                { color: '#73c7ff', spriteName: 'flower__blue' },
                { color: '#ff9f6e', spriteName: 'flower__orange' },
            ],
            maxCount: 2,
            minDistance: 0.055,
            scaleRange: [0.12, 0.3],
            spread: 0.085,
            spawnChance: 0.7,
        },
        heightRange: [0.09, 0.14],
        maxCount: 5,
        minDistance: 0.17,
        opacityRange: [0.8, 0.9],
        positionRange: 0.25,
        spawnChance: 1,
    },
    sand: {
        angleLiftPerUnit: 0.4,
        baseY: 0.2,
        clusterChance: 0.1,
        heightRange: [0.09, 0.25],
        maxCount: 2,
        minDistance: 0.2,
        opacityRange: [0.8, 0.9],
        positionRange: 0.26,
        spawnChance: 1,
    },
    swamp: {
        angleLiftPerUnit: 0.4,
        baseY: 0.2,
        clusterChance: 0.34,
        heightRange: [0.15, 0.28],
        maxCount: 4,
        minDistance: 0.16,
        opacityRange: [0.82, 0.94],
        positionRange: 0.27,
        spawnChance: 1,
    },
};

const groundDecorationSprites = {
    grass: spriteNumbers.map((value) => `grass__${value}`),
    sand: spriteNumbers.map((value) => `desert__${value}`),
    // The desert atlas sprites are naturally straw-gold/light brown, which
    // gives swamp soil sparse dry reeds without introducing another atlas.
    swamp: spriteNumbers.map((value) => `desert__${value}`),
} satisfies Record<GroundDecorationSurface, string[]>;

export function getGroundDecorationSprites(surface: GroundDecorationSurface) {
    return groundDecorationSprites[surface];
}

export function resolveGroundDecorationSurface(
    blockName: string,
): GroundDecorationSurface | null {
    switch (blockName) {
        case 'Block_Grass':
        case 'Block_Grass_Angle':
        case 'Block_Grass_Corner':
        case 'Block_Grass_Reverse_Corner':
            return 'grass';
        case 'Block_Sand':
        case 'Block_Sand_Angle':
        case 'Block_Sand_Corner':
        case 'Block_Sand_Reverse_Corner':
            return 'sand';
        case 'Block_Swamp_Ground':
        case 'Block_Swamp_Ground_Angle':
            return 'swamp';
        default:
            return null;
    }
}
