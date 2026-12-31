import { autumnAsterPotNames, getAutumnAsterPot } from '../autumnAsterPots';
import { autumnBlanketBench } from '../autumnBlanketBench';
import { autumnEntranceNames, getAutumnEntrance } from '../autumnEntrances';
import { autumnGrassNames, getAutumnGrass } from '../autumnGrasses';
import { autumnLeafPileNames, getAutumnLeafPile } from '../autumnLeafPiles';
import { autumnShrub } from '../autumnShrub';
import { birdFeeder } from '../birdFeeder';
import { chestnutRoastingCart } from '../chestnutRoastingCart';
import { fallenLog } from '../fallenLog';
import { fireworkBoxNames, getFireworkBoxItem } from '../fireworkBoxes';
import { gardenBrazier } from '../gardenBrazier';
import { gardenScarecrow } from '../gardenScarecrow';
import { gardenTeaTable } from '../gardenTeaTable';
import { getHalloweenAccent, halloweenAccentNames } from '../halloweenAccents';
import { getHarvestCrate, harvestCrateNames } from '../harvestCrates';
import { getHarvestPumpkin, harvestPumpkinNames } from '../harvestPumpkins';
import { harvestWheelbarrow } from '../harvestWheelbarrow';
import { getHedgehogShelter, hedgehogShelterNames } from '../hedgehogShelter';
import { leafRake } from '../leafRake';
import { getPumpkinLantern, pumpkinLanternNames } from '../pumpkinLanterns';
import { seasonalMaple } from '../seasonalMaple';
import { seedDryingRack } from '../seedDryingRack';
import { stackedFirewood } from '../stackedFirewood';
import { getWinterItem, winterCollectionNames } from '../winterCollection';
import {
    getWoodlandArrangement,
    woodlandArrangementNames,
} from '../woodlandArrangements';
import { woodlandMushrooms } from '../woodlandMushrooms';
export const arrowSignNames = [
    'ArrowSignWhiteLeft',
    'ArrowSignRedLeft',
    'ArrowSignBlueLeft',
    'ArrowSignGreenLeft',
    'ArrowSignWoodLeft',
    'ArrowSignWhiteRight',
    'ArrowSignRedRight',
    'ArrowSignBlueRight',
    'ArrowSignGreenRight',
    'ArrowSignWoodRight',
    'ArrowSignWhiteUp',
    'ArrowSignRedUp',
    'ArrowSignBlueUp',
    'ArrowSignGreenUp',
    'ArrowSignWoodUp',
    'ArrowSignWhiteDown',
    'ArrowSignRedDown',
    'ArrowSignBlueDown',
    'ArrowSignGreenDown',
    'ArrowSignWoodDown',
] as const;

export const localSandboxBlockNames = [
    'Raised_Bed',
    'Bucket',
    'WateringCan',
    'PaintRoller',
    'Composter',
    'GardenBox',
    'ShovelSmall',
    'PotLowBowl',
    'PotRoundedBowl',
    'PotBulbousNeck',
    'PotTallTapered',
    'PotHourglass',
    'PotStraightShortTub',
    'PotNarrowFootBowl',
    'PotSquatRidged',
    'PotTallSlenderCone',
    'PotWideLippedCup',
    'StoneSmall',
    'StoneMedium',
    'StoneLarge',
    'DesertStoneSmall',
    'DesertStoneMedium',
    'DesertStoneLarge',
    'MulchWood',
    'MulchCoconut',
    'MulchHey',
    'GiftBox_RedWhite',
    'GiftBox_GreenGold',
    'GiftBox_BlueWhite',
    'GiftBox_PurpleSilver',
    'GiftBox_GoldRed',
    'GiftBox_WhiteGreen',
    'Snowman',
    'Shade',
    'BeachUmbrella',
    'Stool',
    'WoodenBench',
    ...arrowSignNames,
    'WoodenSign',
    'OutletDisplayTable',
    'Fence',
    'WhiteFence',
    'StoneFence',
    'PolishedStoneFence',
    'FenceGate',
    'WhiteFenceGate',
    'StoneFenceGate',
    'PolishedStoneFenceGate',
    'SmallWoodenBridge',
    'WoodenWalkway',
    'StoneWalkway',
    'FishingBoat',
    'WaterWell',
    'LemonadeStand',
    'IceCreamCart',
    'SummerHat',
    ...harvestPumpkinNames,
    ...autumnAsterPotNames,
    gardenScarecrow.name,
    ...harvestCrateNames,
    harvestWheelbarrow.name,
    autumnShrub.name,
    seasonalMaple.name,
    woodlandMushrooms.name,
    leafRake.name,
    stackedFirewood.name,
    seedDryingRack.name,
    birdFeeder.name,
    ...hedgehogShelterNames,
    gardenBrazier.name,
    gardenTeaTable.name,
    fallenLog.name,
    autumnBlanketBench.name,
    chestnutRoastingCart.name,
    ...autumnLeafPileNames,
    ...autumnGrassNames,
    ...woodlandArrangementNames,
    ...pumpkinLanternNames,
    ...halloweenAccentNames,
    ...autumnEntranceNames,
    'BeachTowelStriped',
    'InflatablePoolSmall',
    'BeachChair',
    'PalmTree',
    'BeachBall',
    'SandcastleSmallA',
    'BirdHouse',
    'FireflyJar',
    'EnamelGardenLamp',
    'DoubleGardenLightPole',
    'HazelLightArch',
    'RoofTileLantern',
    'WickerGardenLantern',
    'WoodenHandLantern',
    'MoonRainBarrel',
    'CatPillow',
    'ChickenCoop',
    'DogHouse',
    'RabbitHutch',
    'HorseStable',
    'CowShelter',
    'GoatShelter',
    'SheepFold',
    // Compatibility aliases for local gardens created before distinct homes.
    'Goat',
    'PigletPen',
    'Cow',
    'Rabbit',
    'Horse',
    'Sheep',
    'Bush',
    'Tree',
    'Pine',
    'PineAdvent',
    'DeadTreeTall',
    'DeadTreeStump',
    'Tulip',
    'Sunflower',
    'Rose',
    'CactusBarrel',
    'CactusColumnCluster',
    'CactusPricklyPear',
    'Block_Grass',
    'Block_Ground',
    'Block_Dry_Ground',
    'Block_Swamp_Ground',
    'Block_Stone',
    'Block_Polished_Stone',
    'Block_Gravel',
    'Block_Sand',
    'Block_Snow',
    'Block_Snow_Falling',
    'Block_Water',
    'Block_Swamp_Water',
    'Block_Grass_Angle',
    'Block_Ground_Angle',
    'Block_Dry_Ground_Angle',
    'Block_Dry_Ground_Corner',
    'Block_Dry_Ground_Reverse_Corner',
    'Block_Swamp_Ground_Angle',
    'Block_Stone_Angle',
    'Block_Polished_Stone_Angle',
    'Block_Gravel_Angle',
    'Block_Sand_Angle',
    'Block_Snow_Angle',
    'Block_Stone_Stairs',
    'Block_Stone_Stairs_Corner',
    'Block_Polished_Stone_Stairs',
    'Block_Polished_Stone_Stairs_Corner',
    // Kept so gardens authored with the previous offer name still render.
    'Block_Stone_Stairs_Half',
    'Block_Grass_Corner',
    'Block_Ground_Corner',
    'Block_Sand_Corner',
    'Block_Snow_Corner',
    'Block_Grass_Reverse_Corner',
    'Block_Ground_Reverse_Corner',
    'Block_Sand_Reverse_Corner',
    'Block_Snow_Reverse_Corner',
    ...winterCollectionNames,
    ...fireworkBoxNames,
] as const;

export type LocalSandboxBlockName = (typeof localSandboxBlockNames)[number];

type LocalSandboxPlacementAttributes = Partial<
    Record<
        LocalSandboxBlockName,
        { placeableOnWater?: boolean; spanDepth?: number; spanWidth?: number }
    >
>;

const localSandboxPlacementAttributes: LocalSandboxPlacementAttributes = {
    Block_Swamp_Water: { placeableOnWater: true },
    SmallWoodenBridge: { placeableOnWater: true },
    WoodenWalkway: { placeableOnWater: true },
    StoneWalkway: {
        placeableOnWater: true,
        spanDepth: 1,
        spanWidth: 1,
    },
    FishingBoat: {
        placeableOnWater: true,
        spanDepth: 2,
        spanWidth: 1,
    },
    EnamelGardenLamp: {
        placeableOnWater: false,
        spanDepth: 1,
        spanWidth: 1,
    },
    DoubleGardenLightPole: {
        placeableOnWater: false,
        spanDepth: 1,
        spanWidth: 1,
    },
    HazelLightArch: {
        placeableOnWater: false,
        spanDepth: 1,
        spanWidth: 1,
    },
    RoofTileLantern: {
        placeableOnWater: false,
        spanDepth: 1,
        spanWidth: 1,
    },
    WickerGardenLantern: {
        placeableOnWater: false,
        spanDepth: 1,
        spanWidth: 1,
    },
    WoodenHandLantern: {
        placeableOnWater: false,
        spanDepth: 1,
        spanWidth: 1,
    },
    MoonRainBarrel: {
        placeableOnWater: false,
        spanDepth: 1,
        spanWidth: 1,
    },
    ChickenCoop: {
        placeableOnWater: false,
        spanDepth: 1,
        spanWidth: 1,
    },
    PigletPen: {
        placeableOnWater: false,
        spanDepth: 1,
        spanWidth: 1,
    },
    RabbitHutch: {
        placeableOnWater: false,
        spanDepth: 1,
        spanWidth: 1,
    },
    HorseStable: {
        placeableOnWater: false,
        spanDepth: 2,
        spanWidth: 2,
    },
    CowShelter: {
        placeableOnWater: false,
        spanDepth: 2,
        spanWidth: 2,
    },
    GoatShelter: {
        placeableOnWater: false,
        spanDepth: 1,
        spanWidth: 1,
    },
    SheepFold: {
        placeableOnWater: false,
        spanDepth: 2,
        spanWidth: 2,
    },
    Cow: {
        placeableOnWater: false,
        spanDepth: 2,
        spanWidth: 1,
    },
    Goat: {
        placeableOnWater: false,
        spanDepth: 1,
        spanWidth: 1,
    },
    Rabbit: {
        placeableOnWater: false,
        spanDepth: 1,
        spanWidth: 1,
    },
    Horse: {
        placeableOnWater: false,
        spanDepth: 2,
        spanWidth: 1,
    },
    Sheep: {
        placeableOnWater: false,
        spanDepth: 1,
        spanWidth: 1,
    },
};

export function getSandboxDecoration(name: LocalSandboxBlockName) {
    return (
        getWinterItem(name) ??
        getFireworkBoxItem(name) ??
        getAutumnEntrance(name) ??
        getHedgehogShelter(name) ??
        getHalloweenAccent(name) ??
        getPumpkinLantern(name) ??
        getWoodlandArrangement(name) ??
        getAutumnGrass(name) ??
        getAutumnLeafPile(name) ??
        (name === gardenBrazier.name
            ? gardenBrazier
            : name === birdFeeder.name
              ? birdFeeder
              : name === seedDryingRack.name
                ? seedDryingRack
                : name === stackedFirewood.name
                  ? stackedFirewood
                  : name === chestnutRoastingCart.name
                    ? chestnutRoastingCart
                    : name === gardenTeaTable.name
                      ? gardenTeaTable
                      : name === autumnBlanketBench.name
                        ? autumnBlanketBench
                        : name === leafRake.name
                          ? leafRake
                          : name === fallenLog.name
                            ? fallenLog
                            : name === woodlandMushrooms.name
                              ? woodlandMushrooms
                              : name === seasonalMaple.name
                                ? seasonalMaple
                                : name === autumnShrub.name
                                  ? autumnShrub
                                  : name === gardenScarecrow.name
                                    ? gardenScarecrow
                                    : name === harvestWheelbarrow.name
                                      ? harvestWheelbarrow
                                      : (getAutumnAsterPot(name) ??
                                        getHarvestCrate(name) ??
                                        getHarvestPumpkin(name)))
    );
}

export function getSandboxPlacementAttributes(
    name: LocalSandboxBlockName,
    decoration = getSandboxDecoration(name),
) {
    return {
        ...localSandboxPlacementAttributes[name],
        ...decoration?.attributes,
        ...(['LemonadeStand', 'IceCreamCart'].includes(name)
            ? { spanDepth: 2, spanWidth: 3 }
            : {}),
    };
}
