import type { GardenBlockQuarterTurns } from '../gardenBlocks';

// Automatic placement searches the unturned footprint. Keep defaults that
// preserve it. Player-selected rotations are validated at their chosen cell.
export type DefaultGardenBlockRotation = Extract<
    GardenBlockQuarterTurns,
    0 | 2
>;

// Initial placement only. The default camera looks from (-X, +Y, -Z).
// Half turns expose the front without swapping width and depth.
const defaultPlacementRotations = new Map<string, DefaultGardenBlockRotation>([
    ['WateringCan', 2],
    ['LemonadeStand', 2],
    ['IceCreamCart', 2],
    ['SummerHat', 2],
    ['BeachChair', 2],
    ['SandcastleSmallA', 2],
    ['EnamelGardenLamp', 2],
    ['MoonRainBarrel', 2],
    ['Sunflower', 2],
    ['Rabbit', 2],
    ['WinterSled', 2],
    ['WinterSnowHare', 2],
    ['WinterSnowFort', 2],
    ['WinterSkis', 2],
    ['WinterColdFrame', 2],
    ['WinterIceLantern', 2],
    ['WinterIceSwan', 2],
    ['WinterFir', 2],
    ['WinterWheat', 2],
    ['WinterGate', 2],
    ['WinterLogReindeer', 2],
    ['WinterFrituleStall', 2],
    ['WinterPostbox', 2],
    ['WinterHollowTree', 2],
    ['WinterFox', 2],
    ['WinterRobin', 2],
    ['WinterOwl', 2],
    ['WinterRoeDeer', 2],
    ['WinterStoat', 2],
    ['WinterWoodpecker', 2],
    ['WinterReindeer', 2],
    ['WinterPenguin', 2],
    ['FireworkBoxPeony', 2],
    ['FireworkBoxWillow', 2],
    ['FireworkBoxRing', 2],
    ['FireworkBoxCrackle', 2],
    ['FireworkBoxGarden', 2],
    ['FireworkBoxFountain', 2],
    ['FireworkBoxFinale', 2],
    ['ArrowSignWhiteLeft', 2],
    ['ArrowSignRedLeft', 2],
    ['ArrowSignBlueLeft', 2],
    ['ArrowSignGreenLeft', 2],
    ['ArrowSignWoodLeft', 2],
    ['ArrowSignWhiteRight', 2],
    ['ArrowSignRedRight', 2],
    ['ArrowSignBlueRight', 2],
    ['ArrowSignGreenRight', 2],
    ['ArrowSignWoodRight', 2],
    ['ArrowSignWhiteUp', 2],
    ['ArrowSignRedUp', 2],
    ['ArrowSignBlueUp', 2],
    ['ArrowSignGreenUp', 2],
    ['ArrowSignWoodUp', 2],
    ['ArrowSignWhiteDown', 2],
    ['ArrowSignRedDown', 2],
    ['ArrowSignBlueDown', 2],
    ['ArrowSignGreenDown', 2],
    ['ArrowSignWoodDown', 2],
    ['LiquidPreparationBottlePestControl', 2],
    ['LiquidPreparationBottleAphidControl', 2],
    ['LiquidPreparationBottleSlugControl', 2],
    ['LiquidPreparationBottleTomatoEggplantResistance', 2],
    ['LiquidPreparationBottleFertilizer', 2],
    ['LiquidPreparationBottleDiseaseControl', 2],
    ['LiquidPreparationBottleWeevilControl', 2],
    ['LiquidPreparationBottleVoleControl', 2],
    ['LiquidPreparationBottleBeetleControl', 2],
]);

export function getDefaultGardenBlockRotation(
    blockName: string,
): DefaultGardenBlockRotation {
    return defaultPlacementRotations.get(blockName) ?? 0;
}
